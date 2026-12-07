"""State mesin in-memory: snapshot telemetry, status perangkat, musim, dan config."""
import copy
import json
from datetime import datetime, timedelta, timezone

from . import config, db

WIB = timezone(timedelta(hours=7))


def now_wib() -> str:
    return datetime.now(WIB).isoformat(timespec="seconds")


def _default_telemetry() -> dict:
    ts = now_wib()
    return {
        "level_cm": None,
        "soil_pct": None,
        "rain": False,
        "forecast_rain": False,
        "temp_c": None,
        "rh_pct": None,
        "pump_in": False,
        "pump_out": False,
        "mode": "AUTO",
        "fault": None,
        "state": "IDLE",
        "reason": "Menunggu telemetri pertama dari perangkat.",
        "timestamp": ts,
        "rssi": 0,
        "device_status": "OFFLINE",
        "last_online_at": ts,
        "rain_ao_pct": 0,
        "manual_remaining_s": 0,
        "pump_runtime_s": 0,
        "sensor_timestamps": {
            "hc_sr04": ts,
            "soil_moisture": ts,
            "raindrop": ts,
            "dht11": ts,
        },
        "raw": {
            "soil_adc": 0,
            "rain_ao_pct": 0,
            "ultrasonic_distance_cm": 0.0,
            "flow_lpm": config.DEFAULT_CALIBRATION["flow_lpm"],
        },
        "device_id": config.DEVICE_ID,
        "deployment_context": "MINIATUR",
        "stop_go_confirmed": "GO",
        "season_version": 1,
        "firmware_supports_ack": False,
    }


class State:
    def __init__(self) -> None:
        self.telemetry: dict = _default_telemetry()
        self.thresholds: dict = dict(config.DEFAULT_THRESHOLDS)
        self.calibration: dict = dict(config.DEFAULT_CALIBRATION)
        self.calibration_pending: bool = False
        self.weather: dict | None = None
        self.plot_id: str = "petak-1"
        self.season: dict = {
            "plot_id": self.plot_id,
            "active_crop": "padi",
            "active_crop_label": "Padi",
            "season_version": 1,
            "started_at": None,
            "ended_at": None,
            "stop_go_requested": "GO",
            "stop_go_confirmed": "GO",
            "confirmed_crop_policy": "padi",
            "device_id": config.DEVICE_ID,
            "deployment_context": "MINIATUR",
            "pending_confirmation": False,
        }

    def snapshot(self) -> dict:
        return copy.deepcopy(self.telemetry)

    async def load_config(self) -> None:
        stored = await db.config_all()
        for group, defaults in (
            ("thresholds", self.thresholds),
            ("calibration", self.calibration),
        ):
            for key, fallback in defaults.items():
                raw = stored.get(f"{group}.{key}")
                if raw is None:
                    continue
                try:
                    setattr(self, group, {**getattr(self, group), key: json.loads(raw["value"])})
                except (ValueError, TypeError):
                    continue
        pending = stored.get("calibration.pending_device_sync")
        self.calibration_pending = bool(pending and pending["value"] == "true")

    async def save_settings(self, thresholds: dict, calibration: dict) -> None:
        self.thresholds = {**self.thresholds, **thresholds}
        self.calibration = {**self.calibration, **calibration}
        self.calibration_pending = True  # firmware belum punya handler set_config (PRD §16)
        for key, value in self.thresholds.items():
            await db.config_save(f"thresholds.{key}", json.dumps(value))
        for key, value in self.calibration.items():
            await db.config_save(f"calibration.{key}", json.dumps(value))
        await db.config_save("calibration.pending_device_sync", "true")


state = State()