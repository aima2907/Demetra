"""Fusi prakiraan cuaca BMKG (utama) + Open-Meteo (cadangan), timeout 5 detik.

Sumber, waktu slot, dan dasar keputusan disimpan; nilai yang hilang tetap None (PRD §7).
"""
import asyncio
from datetime import datetime, timedelta

import httpx

from . import config, db
from .state import WIB, now_wib

BMKG_URL = f"https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4={config.ADM4}"
OPEN_METEO_URL = (
    "https://api.open-meteo.com/v1/forecast"
    f"?latitude={config.LATITUDE}&longitude={config.LONGITUDE}"
    "&hourly=precipitation_probability,precipitation&timezone=Asia/Jakarta"
)

RAIN_DESC_KEYWORDS = ("hujan", "petir", "thunderstorm")


def icon_for(desc: str | None, tp_mm: float | None) -> str:
    text = (desc or "").lower()
    if "petir" in text or "thunderstorm" in text:
        return "storm"
    if any(k in text for k in RAIN_DESC_KEYWORDS) or (tp_mm or 0) >= 1.0:
        return "rain"
    if "berawan" in text:
        return "cloud"
    if "cerah berawan" in text:
        return "partly-cloudy"
    if "cerah" in text:
        hour = datetime.now(WIB).hour
        return "sun" if 6 <= hour < 18 else "moon"
    return "partly-cloudy"


def slot_label(slot_time: str) -> str:
    return datetime.fromisoformat(slot_time).astimezone(WIB).strftime("%H:%M")


async def _fetch_bmkg(client: httpx.AsyncClient) -> tuple[list[dict], bool, float | None, float | None]:
    res = await client.get(BMKG_URL)
    res.raise_for_status()
    payload = res.json()
    entries = payload.get("data") or []
    if not entries:
        raise ValueError("BMKG: respons tanpa data")
    slots_raw = (entries[0].get("cuaca") or [[]])[0]
    if not slots_raw:
        raise ValueError("BMKG: respons tanpa slot cuaca")

    fetched_at = now_wib()
    slots: list[dict] = []
    for item in slots_raw:
        slot_time = item.get("local_datetime") or fetched_at
        slot_time = datetime.fromisoformat(slot_time).astimezone(WIB).isoformat(timespec="seconds")
        tp = item.get("tp")
        desc = item.get("weather_desc")
        slots.append(
            {
                "slot_time": slot_time,
                "temp_c": item.get("t"),
                "tp_mm": tp,
                "prob_pct": None,  # BMKG tidak menyediakan probabilitas
                "desc_id": desc,
                "icon": icon_for(desc, tp),
                "fetched_at": fetched_at,
            }
        )

    now = datetime.now(WIB)
    window_end = now + timedelta(hours=3)
    upcoming = [
        s for s in slots if now <= datetime.fromisoformat(s["slot_time"]) <= window_end
    ] or slots[:1]
    tp_total = sum(s["tp_mm"] or 0.0 for s in upcoming)
    rain_3h = tp_total >= 1.0 or any(
        any(k in (s["desc_id"] or "").lower() for k in RAIN_DESC_KEYWORDS) for s in upcoming
    )
    basis = max((s["tp_mm"] or 0.0 for s in upcoming), default=None)
    return slots, rain_3h, None, basis


async def _fetch_open_meteo(
    client: httpx.AsyncClient,
) -> tuple[list[dict], bool, float | None, float | None]:
    res = await client.get(OPEN_METEO_URL)
    res.raise_for_status()
    hourly = res.json().get("hourly") or {}
    times = hourly.get("time") or []
    probs = hourly.get("precipitation_probability") or []
    precips = hourly.get("precipitation") or []
    if not times:
        raise ValueError("Open-Meteo: respons tanpa time")

    fetched_at = now_wib()
    slots: list[dict] = []
    for idx, raw_time in enumerate(times):
        slot_time = datetime.fromisoformat(raw_time).replace(tzinfo=WIB).isoformat(timespec="seconds")
        prob = probs[idx] if idx < len(probs) else None
        tp = precips[idx] if idx < len(precips) else None
        desc = "Hujan" if (prob is not None and prob >= 60) or (tp or 0) >= 1.0 else "Cerah Berawan"
        slots.append(
            {
                "slot_time": slot_time,
                "temp_c": None,
                "tp_mm": tp,
                "prob_pct": prob,
                "desc_id": desc,
                "icon": icon_for(desc, tp),
                "fetched_at": fetched_at,
            }
        )

    now = datetime.now(WIB)
    window_end = now + timedelta(hours=3)
    upcoming = [
        s for s in slots if now <= datetime.fromisoformat(s["slot_time"]) <= window_end
    ] or slots[:3]
    max_prob = max((s["prob_pct"] for s in upcoming if s["prob_pct"] is not None), default=None)
    acc = sum(s["tp_mm"] or 0.0 for s in upcoming)
    rain_3h = (max_prob is not None and max_prob >= 60) or acc >= 1.0
    return slots, rain_3h, max_prob, acc or None


def _trim(slots: list[dict], hours: int) -> list[dict]:
    now = datetime.now(WIB)
    end = now + timedelta(hours=hours)
    return [s for s in slots if datetime.fromisoformat(s["slot_time"]) <= end]


async def refresh(force: bool = False) -> dict:
    """Ambil prakiraan, simpan cache, lalu perbarui state. Tidak pernah raise."""
    errors: list[str] = []
    async with httpx.AsyncClient(timeout=config.WEATHER_TIMEOUT_SECONDS) as client:
        for provider, fetcher in (("bmkg", _fetch_bmkg), ("open-meteo", _fetch_open_meteo)):
            try:
                slots, rain_3h, prob, basis = await fetcher(client)
                await db.weather_save(provider, slots)
                await db.weather_state_save(provider, now_wib(), None)
                state = _build(provider, slots, rain_3h, prob, basis, None)
                from .state import state as app_state

                app_state.weather = state
                await _publish_forecast(state)
                return state
            except Exception as exc:  # provider gagal -> coba berikutnya
                errors.append(f"{provider}: {exc}")
                await db.weather_state_save(provider, None, f"{exc}"[:500])

    cached = await _from_cache(errors)
    from .state import state as app_state

    app_state.weather = cached
    return cached


def _build(provider: str, slots: list[dict], rain_3h: bool, prob, basis, error: str | None) -> dict:
    fetched_at = slots[0]["fetched_at"] if slots else now_wib()
    age_min = max(0, int((datetime.now(WIB) - datetime.fromisoformat(fetched_at)).total_seconds() // 60))
    slots_24 = _trim(slots, 24)[:8]
    return {
        "provider": "BMKG" if provider == "bmkg" else "Open-Meteo",
        "rain_3h": rain_3h,
        "prob": prob,
        "tp_mm": basis,
        "age_min": age_min,
        "is_stale": age_min > config.FORECAST_STALE_MINUTES,
        "sensor_mode": False,
        "fetched_at": fetched_at,
        "location_label": config.LOCATION_LABEL,
        "adm4": config.ADM4,
        "slots_6h": [
            {**s, "hour_label": slot_label(s["slot_time"])} for s in _trim(slots, 6)[:8]
        ],
        "slots_24h": [{**s, "hour_label": slot_label(s["slot_time"])} for s in slots_24],
        "error_message": error,
        "source_updated_at": fetched_at,
    }


async def _from_cache(errors: list[str]) -> dict:
    for provider in ("bmkg", "open-meteo"):
        slots = await db.weather_slots(provider)
        if not slots:
            continue
        rain_3h = any((s["tp_mm"] or 0) >= 1.0 for s in slots[:2])
        state = _build(provider, slots, rain_3h, None, None, "; ".join(errors)[:500])
        if state["is_stale"]:
            # cache kedaluwarsa: jangan dipakai sebagai sinyal hujan (PRD §7)
            state["rain_3h"] = False
        return state
    return {
        "provider": "NONE",
        "rain_3h": False,
        "prob": None,
        "tp_mm": None,
        "age_min": 999,
        "is_stale": True,
        "sensor_mode": True,
        "fetched_at": now_wib(),
        "location_label": config.LOCATION_LABEL,
        "adm4": config.ADM4,
        "slots_6h": [],
        "slots_24h": [],
        "error_message": "; ".join(errors)[:500] or "kedua penyedia cuaca gagal",
        "source_updated_at": None,
    }


async def _publish_forecast(state: dict) -> None:
    from .mqtt import publish

    payload = {
        "rain_3h": state["rain_3h"],
        "prob": state["prob"],
        "tp_mm": state["tp_mm"],
        "valid_until": (
            datetime.fromisoformat(state["fetched_at"]) + timedelta(hours=2)
        ).isoformat(timespec="seconds"),
    }
    await publish("forecast", payload, retain=True)


async def scheduler() -> None:
    """Refresh berkala tiap WEATHER_REFRESH_MINUTES (NFR-6: backend jalan tanpa internet)."""
    while True:
        try:
            await refresh()
        except Exception:
            pass
        await asyncio.sleep(config.WEATHER_REFRESH_MINUTES * 60)