"""Bridge MQTT ke ESP8266 (paho-mqtt). Gagal broker tidak boleh menjatuhkan backend (NFR-5)."""
import asyncio
import json
import ssl
import threading

import paho.mqtt.client as mqtt

from . import config, db
from .state import now_wib, state
from .ws import manager

BASE = f"sawah/{config.DEVICE_ID}"
TOPIC_TELEMETRY = f"{BASE}/telemetry"
TOPIC_STATUS = f"{BASE}/status"
TOPIC_CMD = f"{BASE}/cmd"
TOPIC_FORECAST = f"{BASE}/forecast"

_client: mqtt.Client | None = None
_loop: asyncio.AbstractEventLoop | None = None
_connected = asyncio.Event()
_connected_lock = threading.Lock()
_is_connected = False
_last_connect_error: str | None = None


def topic(kind: str) -> str:
    return f"{BASE}/{kind}"


async def publish(kind: str, payload: dict, retain: bool = False) -> bool:
    if _client is None:
        return False
    info = _client.publish(topic(kind), json.dumps(payload), qos=1, retain=retain)
    return info.rc == mqtt.MQTT_ERR_SUCCESS


def is_connected() -> bool:
    with _connected_lock:
        return _client is not None and _is_connected


def connection_error() -> str | None:
    with _connected_lock:
        return _last_connect_error


def _set_connected(value: bool, error: str | None = None) -> None:
    global _is_connected, _last_connect_error
    with _connected_lock:
        _is_connected = value
        _last_connect_error = error


def _on_connect(client, userdata, flags, rc, properties=None):
    if rc != mqtt.MQTT_ERR_SUCCESS:
        _set_connected(False, f"CONNACK rc={rc}")
        return
    _set_connected(True)
    client.subscribe([(TOPIC_TELEMETRY, 0), (TOPIC_STATUS, 0)])
    if _loop is not None:
        _loop.call_soon_threadsafe(_connected.set)


def _on_disconnect(client, userdata, flags, rc, properties=None):
    _set_connected(False, f"disconnect rc={rc}" if rc else None)


def _apply_telemetry(payload: dict) -> dict:
    """Lengkapi payload firmware lama menjadi TelemetryPayload kontrak FE."""
    ts = now_wib()
    t = state.telemetry
    level = payload.get("level_cm")
    soil = payload.get("soil_pct")
    offset = state.calibration["offset_dasar"]
    rain_ao = payload.get("rain_ao_pct", t.get("rain_ao_pct", 0))

    t.update(
        {
            "level_cm": level,
            "soil_pct": soil,
            "rain": bool(payload.get("rain", False)),
            "forecast_rain": bool(payload.get("forecast_rain", False)),
            "temp_c": payload.get("temp_c"),
            "rh_pct": payload.get("rh_pct"),
            "pump_in": bool(payload.get("pump_in", False)),
            "pump_out": bool(payload.get("pump_out", False)),
            "mode": payload.get("mode", "AUTO"),
            "state": payload.get("state") or payload.get("mode") or "IDLE",
            "fault": payload.get("fault"),
            "reason": payload.get("reason")
            or ("Perangkat tersambung kembali." if t["device_status"] == "OFFLINE" else t["reason"]),
            "timestamp": payload.get("timestamp") or ts,
            "rssi": payload.get("rssi", t.get("rssi", 0)),
            "device_status": payload.get("device_status", "ONLINE"),
            "last_online_at": ts,
            "rain_ao_pct": rain_ao,
            "manual_remaining_s": payload.get("manual_remaining_s", 0),
            "pump_runtime_s": payload.get("pump_runtime_s", 0),
            "sensor_timestamps": payload.get(
                "sensor_timestamps",
                {k: ts for k in ("hc_sr04", "soil_moisture", "raindrop", "dht11")},
            ),
            "raw": payload.get(
                "raw",
                {
                    "soil_adc": payload.get("soil_adc"),
                    "rain_ao_pct": rain_ao,
                    "ultrasonic_distance_cm": (
                        round(offset - level, 1) if isinstance(level, (int, float)) else None
                    ),
                    "flow_lpm": state.calibration["flow_lpm"],
                },
            ),
            "device_id": config.DEVICE_ID,
            "deployment_context": state.season["deployment_context"],
            "stop_go_confirmed": state.season["stop_go_confirmed"],
            "season_version": state.season["season_version"],
            "firmware_supports_ack": bool(payload.get("firmware_supports_ack", False)),
        }
    )
    if t["state"] not in ("IDLE", "FILLING", "DRAINING", "MANUAL", "FAULT"):
        t["state"] = "IDLE"
    return t


def _on_message(client, userdata, msg):
    raw = msg.payload.decode(errors="replace")
    if msg.topic == TOPIC_STATUS:
        online = raw.strip().lower() == "online"
        state.telemetry["device_status"] = "ONLINE" if online else "OFFLINE"
        state.telemetry["timestamp"] = now_wib()
        if _loop is not None:
            asyncio.run_coroutine_threadsafe(_after_change("device_status", raw), _loop)
        return
    try:
        payload = json.loads(raw)
    except json.JSONDecodeError:
        return
    if _loop is None:
        return
    asyncio.run_coroutine_threadsafe(_on_telemetry(payload), _loop)


async def _on_telemetry(payload: dict) -> None:
    t = _apply_telemetry(payload)
    await db.insert_telemetry({**t, "ts": t["timestamp"]})
    await manager.broadcast(t)
    if t["rain"]:
        await db.insert_event("RAIN_DETECTED", "Sensor hujan LM393 mendeteksi hujan", "ESP8266")
    if t["pump_in"] or t["pump_out"]:
        await db.insert_event(
            "PUMP_AUTO",
            f"Pompa {'isi' if t['pump_in'] else 'buang'} ON otomatis",
            "ESP8266",
        )
    if t["fault"]:
        await db.insert_event("FAULT", str(t["fault"]), "ESP8266")


async def _after_change(kind: str, message: str) -> None:
    await db.insert_event("device_status", f"Status perangkat: {message}", "MQTT")
    await manager.broadcast(state.snapshot())


def start() -> None:
    """Start background subscriber. Aman dipanggil tanpa broker (mode demo)."""
    global _client, _loop
    if not config.MQTT_ENABLED:
        return
    _loop = asyncio.get_event_loop()
    _client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=config.MQTT_CLIENT_ID)
    _client.on_connect = _on_connect
    _client.on_disconnect = _on_disconnect
    _client.on_message = _on_message
    if config.MQTT_USERNAME or config.MQTT_PASSWORD:
        _client.username_pw_set(config.MQTT_USERNAME, config.MQTT_PASSWORD)
    if config.MQTT_USE_TLS:
        _client.tls_set_context(ssl.create_default_context())
    try:
        _client.connect_async(config.MQTT_BROKER, config.MQTT_PORT, 60)
        _client.loop_start()
    except Exception as exc:
        print(f"[MQTT] gagal start: {exc}")
        _client = None


def stop() -> None:
    global _client
    if _client is not None:
        _client.loop_stop()
        _client = None