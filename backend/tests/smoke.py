"""Self-check endpoint backend: jalankan `python -m tests.smoke` dari folder backend.

Menguji seluruh endpoint yang dipakai Frontend (realClient.ts) lewat ASGI in-process.
"""
import asyncio
import json
import os

os.environ.setdefault("MQTT_ENABLED", "false")
os.environ.setdefault("DB_PATH", "smoke.db")
os.environ.setdefault("CONTROL_PASSWORD", "demetra")

import httpx  # noqa: E402

from app.main import app  # noqa: E402
from app import config  # noqa: E402
from app.state import state  # noqa: E402

TELEMETRY = {
    "level_cm": 2.4,
    "soil_pct": 31.0,
    "rain": False,
    "forecast_rain": False,
    "temp_c": 29.4,
    "rh_pct": 71,
    "pump_in": False,
    "pump_out": False,
    "mode": "AUTO",
    "state": "IDLE",
    "fault": None,
}


async def _done() -> None:
    return None


async def main() -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        async with app.router.lifespan_context(app):
            from app import mqtt

            await mqtt._on_telemetry(TELEMETRY)

            r = await c.get("/api/latest")
            assert r.status_code == 200, r.text
            latest = r.json()
            for key in ("state", "reason", "timestamp", "rssi", "device_status", "raw", "sensor_timestamps"):
                assert key in latest, f"/api/latest kurang {key}"
            assert latest["level_cm"] == 2.4

            r = await c.get("/api/history?range=6h")
            assert r.status_code == 200 and r.json()["points"], r.text
            assert "from" in r.json()

            r = await c.get("/api/events?limit=10")
            assert r.status_code == 200 and isinstance(r.json(), list), r.text

            r = await c.post("/api/auth/login", json={"password": "salah"})
            assert r.status_code == 401, r.text
            r = await c.post("/api/auth/login", json={"password": "demetra"})
            assert r.status_code == 200, r.text
            token = r.json()["token"]

            # mulai musim padi agar pompa isi diizinkan kebijakan tanaman
            season = await c.get("/api/plots/petak-1/season")
            season_version = season.json()["season_version"]
            started = await c.post(
                "/api/plots/petak-1/season",
                json={"action": "start_season", "crop_id": "padi", "previous_version": season_version},
            )
            assert started.status_code == 200, started.text
            season_version = started.json()["season_version"]

            r = await c.post("/api/command", json={"action": "pump_in", "value": True})
            assert r.status_code == 401, "command tanpa token harus 401"

            r = await c.post(
                "/api/command",
                json={"action": "pump_in", "value": True},
                headers={"Authorization": f"Bearer {token}"},
            )
            assert r.status_code == 200, r.text
            body = r.json()
            assert body["accepted"] is True and body["state"] == "MANUAL", body

            # interlock: buang saat isi ON -> 409
            r = await c.post(
                "/api/command",
                json={"action": "pump_out", "value": True},
                headers={"Authorization": f"Bearer {token}"},
            )
            assert r.status_code == 409, f"interlock gagal: {r.status_code} {r.text}"

            # STOP saat offline tetap diterima
            state.telemetry["device_status"] = "OFFLINE"
            r = await c.post(
                "/api/command",
                json={"action": "stop", "value": True},
                headers={"Authorization": f"Bearer {token}"},
            )
            assert r.json()["ack_status"] == "unconfirmed_offline", r.text
            state.telemetry["device_status"] = "ONLINE"

            r = await c.get("/api/settings")
            assert r.status_code == 200 and "thresholds" in r.json(), r.text
            settings = r.json()
            r = await c.put("/api/settings", json=settings)
            assert r.status_code == 200 and r.json()["calibration"]["pending_device_sync"] is True
            bad = json.loads(json.dumps(settings))
            bad["thresholds"]["fill_on_cm"] = 9.0
            r = await c.put("/api/settings", json=bad)
            assert r.status_code == 400, "validasi ambang gagal"

            r = await c.get("/api/advice?phase=PASCA_PANEN")
            assert r.status_code == 200 and r.json()["palawija_rotation"], r.text

            r = await c.get("/api/weather/evaluation?range=24h")
            assert r.status_code == 200 and "precision" in r.json(), r.text

            r = await c.get("/api/plots/petak-1")
            assert r.status_code == 200, r.text
            profile = r.json()
            r = await c.post("/api/plots/petak-1/recommendations", json=profile)
            assert r.status_code == 200 and len(r.json()["items"]) == 4, r.text
            assert all(i["verdict"] for i in r.json()["items"])

            r = await c.get("/api/plots/petak-1/season")
            version = r.json()["season_version"]
            r = await c.post(
                "/api/plots/petak-1/season",
                json={"action": "start_season", "crop_id": "padi", "previous_version": version},
            )
            assert r.status_code == 200 and r.json()["season_version"] == version + 1, r.text
            r = await c.post(
                "/api/plots/petak-1/season",
                json={"action": "end_season", "previous_version": version},
            )
            assert r.status_code == 409, "versi musim bentrok harus 409"

            # WebSocket menerima snapshot
            from app.ws import manager

            sent = []
            ws = type("WS", (), {"accept": lambda self: _done(), "send_text": lambda self, t: sent.append(t)})()
            await manager.connect(ws)
            await manager.broadcast(state.snapshot())
            await manager.disconnect(ws)
            assert sent and json.loads(sent[-1])["device_id"], "broadcast WS gagal"

            r = await c.get("/api/weather/status")
            assert r.status_code == 200, r.text
            r = await c.get("/api/health")
            assert r.status_code == 200 and r.json()["status"] == "ok", r.text

            # WS di root /ws (dipakai useWebSocket.ts) harus menerima snapshot
            from starlette.testclient import TestClient

            with TestClient(app) as tc:
                with tc.websocket_connect("/ws") as sock:
                    frame = sock.receive_json()
                    assert frame["device_id"] == config.DEVICE_ID, frame
                    assert "sensor_timestamps" in frame, frame

    print("SMOKE OK: semua endpoint sesuai kontrak Frontend")


if __name__ == "__main__":
    for path in ("smoke.db", "smoke.db-wal", "smoke.db-shm"):
        if os.path.exists(path):
            os.remove(path)
    asyncio.run(main())
    for path in ("smoke.db", "smoke.db-wal", "smoke.db-shm"):
        if os.path.exists(path):
            os.remove(path)