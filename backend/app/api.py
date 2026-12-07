"""Endpoint REST + WebSocket sesuai docs/KONTRAK-API.md."""
import json
from datetime import datetime, timedelta

from fastapi import APIRouter, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

from . import auth, config, db, mqtt, rules, weather
from .schemas import (
    CommandRequest,
    CommandResponse,
    EventLogItem,
    ForecastEvaluation,
    HistoryPoint,
    HistoryResponse,
    LoginRequest,
    LoginResponse,
    PlotProfile,
    PlotRecommendationResponse,
    PlantingAdvice,
    SeasonMutation,
    SeasonState,
    SystemSettings,
    TelemetryPayload,
    WeatherForecast,
)
from .state import WIB, now_wib, state
from .ws import manager

router = APIRouter(prefix="/api")


def _require_token(authorization: str | None) -> None:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Token autentikasi diperlukan.")
    if not auth.decode_token(authorization.split(" ", 1)[1]):
        raise HTTPException(status_code=401, detail="Token tidak valid atau kedaluwarsa.")


@router.post("/auth/login", response_model=LoginResponse)
async def login(body: LoginRequest) -> LoginResponse:
    if not auth.verify_password(body.password):
        raise HTTPException(status_code=401, detail="Password kontrol salah.")
    token, ttl = auth.issue_token()
    return LoginResponse(token=token, expires_in_seconds=ttl)


@router.get("/latest", response_model=TelemetryPayload)
async def latest() -> TelemetryPayload:
    return TelemetryPayload(**state.snapshot())


@router.get("/health")
async def health() -> dict:
    t = state.snapshot()
    age = int((datetime.now(WIB) - datetime.fromisoformat(t["timestamp"])).total_seconds())
    return {
        "status": "ok",
        "broker": config.MQTT_BROKER,
        "broker_port": config.MQTT_PORT,
        "broker_tls": config.MQTT_USE_TLS,
        "device_id": config.DEVICE_ID,
        "device_status": t["device_status"],
        "snapshot_age_seconds": max(0, age),
        "mqtt_enabled": config.MQTT_ENABLED,
        "mqtt_connected": mqtt.is_connected(),
        "mqtt_connection_error": mqtt.connection_error(),
    }


RANGE_HOURS = {"1h": 1, "6h": 6, "24h": 24, "7d": 24 * 7}


@router.get("/history", response_model=HistoryResponse)
async def history(range: str = Query("24h")) -> JSONResponse:
    hours = RANGE_HOURS.get(range, 24)
    since = (datetime.now(WIB) - timedelta(hours=hours)).isoformat(timespec="seconds")
    rows = await db.telemetry_since(since)
    points = []
    for row in rows:
        offline = row["device_status"] == "OFFLINE"
        points.append(
            HistoryPoint(
                id=f"hist-{row['id']}",
                timestamp=row["ts"],
                level_cm=None if offline else row["level_cm"],
                soil_pct=None if offline else row["soil_pct"],
                rain=None if offline else bool(row["rain"]),
                temp_c=None if offline else row["temp_c"],
                rh_pct=None if offline else row["rh_pct"],
                pump_in=bool(row["pump_in"]),
                pump_out=bool(row["pump_out"]),
                offline=offline,
                state=row["state"],
                reason=row["reason"] or ("Perangkat offline" if offline else None),
            )
        )
    payload = HistoryResponse(
        range=range if range in RANGE_HOURS else "24h",
        **{"from": since},
        to=now_wib(),
        points=points,
    )
    return JSONResponse(payload.model_dump(by_alias=True))


@router.get("/events", response_model=list[EventLogItem])
async def events(
    kind: str | None = Query(None, alias="type"),
    limit: int = Query(100, ge=1, le=1000),
) -> list[EventLogItem]:
    rows = await db.events_query(kind, limit)
    return [
        EventLogItem(
            id=f"evt-{r['id']}",
            timestamp=r["ts"],
            type=r["type"],
            message=r["message"],
            source=r["source"],
        )
        for r in rows
    ]


@router.post("/command", response_model=CommandResponse)
async def command(
    body: CommandRequest, authorization: str | None = Header(None)
) -> JSONResponse:
    if authorization:
        _require_token(authorization)
    command_id = body.command_id or f"cmd-{int(datetime.now().timestamp() * 1000)}"

    def reply(accepted: bool, status: str, message: str, ack: str, code: int = 200):
        payload = CommandResponse(
            accepted=accepted,
            status=status,
            ack_status=ack,
            command_id=command_id,
            message=message,
            action=body.action,
            value=body.value,
            state=state.telemetry["state"],
            timestamp=now_wib(),
        )
        return JSONResponse(payload.model_dump(), status_code=code)

    if body.season_version and body.season_version != state.season["season_version"]:
        return reply(False, "rejected", "ditolak: versi musim sudah berubah", "rejected", 409)
    t = state.snapshot()

    try:
        rules.validate_command(body.action, body.value)
    except rules.Rejected as exc:
        await db.insert_event("MANUAL_CMD", f"{command_id}: {exc}", "BACKEND")
        return reply(False, "rejected", str(exc), "rejected", 409)

    if body.action in ("stop", "emergency_stop"):
        state.season["stop_go_requested"] = "STOP"
        if t["device_status"] == "OFFLINE":
            state.season["pending_confirmation"] = True
            await db.insert_event(
                "MANUAL_CMD", f"STOP diminta saat offline ({command_id})", "USER_INTERFACE"
            )
            return reply(True, "acknowledged", "STOP belum terkonfirmasi perangkat", "unconfirmed_offline")
        state.telemetry.update({"pump_in": False, "pump_out": False, "manual_remaining_s": 0})
        state.season["stop_go_confirmed"] = "STOP"
        state.season["pending_confirmation"] = False
        state.telemetry["stop_go_confirmed"] = "STOP"
        await db.insert_event("pump_off", f"STOP diterima ({command_id})", "USER_INTERFACE")
    elif body.action == "go":
        if t["state"] == "FAULT":
            return reply(False, "rejected", "ditolak: FAULT aktif, reset dahulu", "rejected", 409)
        state.season.update({"stop_go_requested": "GO", "stop_go_confirmed": "GO", "pending_confirmation": False})
        state.telemetry["stop_go_confirmed"] = "GO"
        await db.insert_event("MANUAL_CMD", f"GO diterapkan ({command_id})", "USER_INTERFACE")
    elif body.action in ("reset", "reset_fault"):
        state.telemetry.update({"fault": None, "pump_in": False, "pump_out": False, "pump_runtime_s": 0})
        state.telemetry["state"] = "IDLE"
        await db.insert_event("fault", f"Reset fault ({command_id})", "USER_INTERFACE")
    elif body.action == "mode_auto":
        state.telemetry.update({"mode": "AUTO", "pump_in": False, "pump_out": False, "manual_remaining_s": 0})
        await db.insert_event("config", f"Mode AUTO ({command_id})", "USER_INTERFACE")
    elif body.action == "mode_manual":
        state.telemetry["mode"] = "MANUAL"
        await db.insert_event("config", f"Mode MANUAL ({command_id})", "USER_INTERFACE")
    else:
        key = "pump_in" if body.action == "pump_in" else "pump_out"
        state.telemetry[key] = body.value
        state.telemetry["mode"] = "MANUAL"
        state.telemetry["state"] = "MANUAL"
        state.telemetry["manual_remaining_s"] = state.thresholds["manual_timeout_seconds"]
        await db.insert_event(
            "MANUAL_CMD", f"{body.action} {body.value} ({command_id})", "USER_INTERFACE"
        )

    published = await mqtt.publish("cmd", {"action": body.action, "value": body.value})
    await db.season_save(state.plot_id, state.season)
    await manager.broadcast(state.snapshot())
    ack = "applied" if published else "pending"
    return reply(
        True,
        "acknowledged",
        f"diterima: {body.action} {body.value}" + ("" if published else " (Menunggu broker MQTT)"),
        ack,
    )


@router.get("/weather", response_model=WeatherForecast)
async def weather_get() -> WeatherForecast:
    if state.weather is None:
        state.weather = await weather.refresh()
    return WeatherForecast(**state.weather)


@router.post("/weather/refresh", response_model=WeatherForecast)
async def weather_refresh() -> WeatherForecast:
    state.weather = await weather.refresh(force=True)
    await db.insert_event("config", "Prakiraan cuaca diperbarui manual", "BACKEND")
    return WeatherForecast(**state.weather)


@router.get("/weather/status")
async def weather_status() -> dict:
    w = state.weather or {}
    return {
        "provider": w.get("provider", "NONE"),
        "last_ok": w.get("fetched_at"),
        "age_min": w.get("age_min"),
        "is_stale": w.get("is_stale", True),
        "sensor_mode": w.get("sensor_mode", True),
        "error_message": w.get("error_message"),
    }


@router.get("/weather/evaluation", response_model=ForecastEvaluation)
async def weather_evaluation(range: str = Query("7d")) -> JSONResponse:
    data = await rules.forecast_evaluation(range)
    payload = ForecastEvaluation(**data)
    return JSONResponse(payload.model_dump(by_alias=True))


@router.get("/advice", response_model=PlantingAdvice)
async def advice(phase: str | None = Query(None)) -> PlantingAdvice:
    return PlantingAdvice(**await rules.planting_advice(phase))


@router.get("/settings", response_model=SystemSettings)
async def settings_get() -> SystemSettings:
    return SystemSettings(
        thresholds=state.thresholds,
        calibration={**state.calibration, "pending_device_sync": state.calibration_pending},
    )


@router.put("/settings", response_model=SystemSettings)
async def settings_put(
    body: SystemSettings, authorization: str | None = Header(None)
) -> SystemSettings:
    if authorization:  # opsional sesuai kontrak
        _require_token(authorization)
    thresholds = body.thresholds.model_dump(exclude_none=True)
    if thresholds["fill_on_cm"] >= thresholds["fill_off_cm"]:
        raise HTTPException(status_code=400, detail="fill_on_cm harus < fill_off_cm.")
    if thresholds["drain_off_cm"] >= thresholds["drain_on_cm"]:
        raise HTTPException(status_code=400, detail="drain_off_cm harus < drain_on_cm.")
    calibration = body.calibration.model_dump(
        include={"soil_dry", "soil_wet", "offset_dasar", "rain_threshold", "flow_lpm"}
    )
    if calibration["soil_dry"] <= calibration["soil_wet"]:
        raise HTTPException(status_code=400, detail="soil_dry harus > soil_wet.")
    await state.save_settings(thresholds, calibration)
    await db.insert_event(
        "config", "Konfigurasi disimpan di dashboard (belum diterapkan ke device)", "USER_INTERFACE"
    )
    return await settings_get()


# Alias kontrak lama (PRD §6 memakai /api/config)
@router.get("/config", response_model=SystemSettings)
async def config_get() -> SystemSettings:
    return await settings_get()


@router.put("/config", response_model=SystemSettings)
async def config_put(body: SystemSettings) -> SystemSettings:
    return await settings_put(body, None)


DEFAULT_PROFILE = {
    "id": "petak-1",
    "name": "Petak Demo Miniatur",
    "adm4": config.ADM4,
    "village_name": config.LOCATION_LABEL,
    "latitude": config.LATITUDE,
    "longitude": config.LONGITUDE,
    "planned_month": datetime.now(WIB).strftime("%Y-%m"),
    "irrigation_availability": "cukup",
    "drainage_capability": "baik",
    "deployment_context": "MINIATUR",
    "device_id": config.DEVICE_ID,
    "updated_at": now_wib(),
}


@router.get("/plots/{plot_id}", response_model=PlotProfile)
async def plot_get(plot_id: str) -> PlotProfile:
    row = await db.plot_get(plot_id)
    return PlotProfile(**json.loads(row["profile_json"]) if row else DEFAULT_PROFILE)


@router.put("/plots/{plot_id}", response_model=PlotProfile)
async def plot_put(plot_id: str, body: PlotProfile) -> PlotProfile:
    profile = {**body.model_dump(), "id": plot_id, "updated_at": now_wib()}
    await db.plot_save(plot_id, profile)
    await db.insert_event("config", f"Profil petak {plot_id} diperbarui", "USER_INTERFACE")
    return PlotProfile(**profile)


@router.post("/plots/{plot_id}/recommendations", response_model=PlotRecommendationResponse)
async def plot_recommendations(plot_id: str, body: dict | None = None) -> PlotRecommendationResponse:
    """Bebas efek pada musim dan pompa (PRD §6)."""
    row = await db.plot_get(plot_id)
    profile = body or (json.loads(row["profile_json"]) if row else DEFAULT_PROFILE)
    return PlotRecommendationResponse(**rules.build_recommendations(plot_id, profile))


@router.get("/plots/{plot_id}/season", response_model=SeasonState)
async def season_get(plot_id: str) -> SeasonState:
    row = await db.season_get(plot_id)
    data = json.loads(row["state_json"]) if row else state.season
    return SeasonState(**data)


@router.post("/plots/{plot_id}/season", response_model=SeasonState)
async def season_post(plot_id: str, body: SeasonMutation) -> JSONResponse:
    current = state.season
    if body.previous_version != current["season_version"]:
        raise HTTPException(status_code=409, detail="Versi musim bentrok, muat ulang data.")

    t = state.telemetry
    if body.action == "end_season":
        t.update({"pump_in": False, "pump_out": False, "mode": "AUTO"})
        current.update(
            {
                "active_crop": None,
                "active_crop_label": None,
                "confirmed_crop_policy": None,
                "season_version": current["season_version"] + 1,
                "ended_at": now_wib(),
            }
        )
        await db.insert_event("pump_off", "Musim diakhiri: kedua pompa OFF", "USER_INTERFACE")
    elif body.action == "start_season" and body.crop_id:
        t.update({"pump_in": False, "pump_out": False})
        current.update(
            {
                "active_crop": body.crop_id,
                "active_crop_label": rules.CROP_LABELS[body.crop_id],
                "confirmed_crop_policy": body.crop_id,
                "season_version": current["season_version"] + 1,
                "started_at": now_wib(),
                "ended_at": None,
            }
        )
        await db.insert_event(
            "config", f"Mulai tanam {rules.CROP_LABELS[body.crop_id]}", "USER_INTERFACE"
        )
    elif body.action == "set_stop":
        current["stop_go_requested"] = "STOP"
    elif body.action == "set_go":
        current["stop_go_requested"] = "GO"

    t["season_version"] = current["season_version"]
    await db.season_save(plot_id, current)
    await mqtt.publish(
        "cmd",
        {"action": "set_season", "crop": current["confirmed_crop_policy"], "version": current["season_version"]},
    )
    await manager.broadcast(state.snapshot())
    return JSONResponse(SeasonState(**current).model_dump())


@router.websocket("/ws")  # -> /api/ws; frontend memakai /ws (lihat main.py)
async def ws_endpoint(ws: WebSocket) -> None:
    await manager.connect(ws)
    try:
        await ws.send_text(json.dumps(state.snapshot()))
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        await manager.disconnect(ws)