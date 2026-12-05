"""SQLite WAL store (sqlite3 + asyncio.to_thread, tanpa ORM)."""
import asyncio
import json
import sqlite3
import threading
from datetime import datetime, timedelta, timezone

from . import config

WIB = timezone(timedelta(hours=7))
_lock = threading.Lock()
_conn: sqlite3.Connection | None = None

SCHEMA = """
CREATE TABLE IF NOT EXISTS telemetry (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  level_cm REAL,
  soil_pct REAL,
  rain INTEGER,
  rain_ao_pct REAL DEFAULT 0,
  forecast_rain INTEGER NOT NULL DEFAULT 0,
  temp_c REAL,
  rh_pct REAL,
  pump_in INTEGER NOT NULL DEFAULT 0,
  pump_out INTEGER NOT NULL DEFAULT 0,
  mode TEXT NOT NULL DEFAULT 'AUTO',
  state TEXT NOT NULL DEFAULT 'IDLE',
  reason TEXT,
  fault TEXT,
  rssi INTEGER,
  device_status TEXT NOT NULL DEFAULT 'ONLINE',
  soil_adc INTEGER,
  ultrasonic_distance_cm REAL,
  flow_lpm REAL,
  raw_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_telemetry_ts ON telemetry(ts);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  source TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
CREATE INDEX IF NOT EXISTS idx_events_type ON events(type);

CREATE TABLE IF NOT EXISTS weather_forecast (
  provider TEXT NOT NULL,
  slot_time TEXT NOT NULL,
  temp_c REAL,
  tp_mm REAL,
  prob_pct REAL,
  desc_id TEXT,
  icon TEXT DEFAULT 'partly-cloudy',
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (provider, slot_time)
);

CREATE TABLE IF NOT EXISTS weather_state (
  provider TEXT PRIMARY KEY,
  last_ok TEXT,
  last_error TEXT,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS system_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plots (
  id TEXT PRIMARY KEY,
  profile_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS seasons (
  plot_id TEXT PRIMARY KEY,
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
"""


def now_wib() -> str:
    return datetime.now(WIB).isoformat(timespec="seconds")


def connect() -> sqlite3.Connection:
    global _conn
    with _lock:
        if _conn is None:
            _conn = sqlite3.connect(config.DB_PATH, check_same_thread=False)
            _conn.row_factory = sqlite3.Row
            _conn.execute("PRAGMA journal_mode=WAL")
            _conn.executescript(SCHEMA)
            _conn.commit()
        return _conn


def _write(sql: str, params: tuple = ()) -> None:
    conn = connect()
    with _lock:
        conn.execute(sql, params)
        conn.commit()


def _read(sql: str, params: tuple = ()) -> list[sqlite3.Row]:
    conn = connect()
    with _lock:
        return conn.execute(sql, params).fetchall()


async def insert_telemetry(row: dict) -> int:
    raw = row.get("raw")
    keys = (
        "ts level_cm soil_pct rain rain_ao_pct forecast_rain temp_c rh_pct pump_in pump_out"
        " mode state reason fault rssi device_status soil_adc ultrasonic_distance_cm flow_lpm"
        " raw_json"
    ).split()
    values = [row.get(k) for k in keys]
    values[-1] = json.dumps(raw) if raw else None
    sql = f"INSERT INTO telemetry ({','.join(keys)}) VALUES ({','.join('?' * len(keys))})"
    def _do() -> int:
        conn = connect()
        with _lock:
            cur = conn.execute(sql, tuple(values))
            conn.commit()
            return int(cur.lastrowid)

    return await asyncio.to_thread(_do)


async def insert_event(type_: str, message: str, source: str) -> None:
    await asyncio.to_thread(
        _write,
        "INSERT INTO events (ts, type, message, source) VALUES (?,?,?,?)",
        (now_wib(), type_, message, source),
    )


async def telemetry_since(ts_iso: str) -> list[dict]:
    rows = await asyncio.to_thread(
        _read, "SELECT * FROM telemetry WHERE ts >= ? ORDER BY ts ASC", (ts_iso,)
    )
    return [dict(r) for r in rows]


async def events_query(type_: str | None, limit: int) -> list[dict]:
    if type_ and type_ != "ALL":
        rows = await asyncio.to_thread(
            _read,
            "SELECT * FROM events WHERE type = ? ORDER BY ts DESC LIMIT ?",
            (type_, limit),
        )
    else:
        rows = await asyncio.to_thread(
            _read, "SELECT * FROM events ORDER BY ts DESC LIMIT ?", (limit,)
        )
    return [dict(r) for r in rows]


async def config_all() -> dict:
    rows = await asyncio.to_thread(_read, "SELECT key, value, updated_at FROM system_config")
    return {r["key"]: {"value": r["value"], "updated_at": r["updated_at"]} for r in rows}


async def config_save(key: str, value: str) -> None:
    await asyncio.to_thread(
        _write,
        "INSERT INTO system_config (key, value, updated_at) VALUES (?,?,?) "
        "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
        (key, value, now_wib()),
    )


async def weather_slots(provider: str) -> list[dict]:
    rows = await asyncio.to_thread(
        _read, "SELECT * FROM weather_forecast WHERE provider = ? ORDER BY slot_time ASC", (provider,)
    )
    return [dict(r) for r in rows]


async def weather_save(provider: str, slots: list[dict]) -> None:
    def _do():
        conn = connect()
        with _lock:
            conn.executemany(
                "INSERT OR REPLACE INTO weather_forecast"
                " (provider, slot_time, temp_c, tp_mm, prob_pct, desc_id, icon, fetched_at)"
                " VALUES (?,?,?,?,?,?,?,?)",
                [
                    (
                        provider,
                        s["slot_time"],
                        s.get("temp_c"),
                        s.get("tp_mm"),
                        s.get("prob_pct"),
                        s.get("desc_id"),
                        s.get("icon", "partly-cloudy"),
                        s["fetched_at"],
                    )
                    for s in slots
                ],
            )
            conn.commit()

    await asyncio.to_thread(_do)


async def weather_state(provider: str) -> dict:
    rows = await asyncio.to_thread(
        _read, "SELECT * FROM weather_state WHERE provider = ?", (provider,)
    )
    return dict(rows[0]) if rows else {}


async def weather_state_save(provider: str, last_ok: str | None, last_error: str | None) -> None:
    await asyncio.to_thread(
        _write,
        "INSERT INTO weather_state (provider, last_ok, last_error, is_active) VALUES (?,?,?,1) "
        "ON CONFLICT(provider) DO UPDATE SET last_ok=excluded.last_ok,"
        " last_error=excluded.last_error",
        (provider, last_ok, last_error),
    )


async def plot_get(plot_id: str) -> dict | None:
    rows = await asyncio.to_thread(_read, "SELECT * FROM plots WHERE id = ?", (plot_id,))
    return dict(rows[0]) if rows else None


async def plot_save(plot_id: str, profile: dict) -> None:
    await asyncio.to_thread(
        _write,
        "INSERT INTO plots (id, profile_json, updated_at) VALUES (?,?,?) "
        "ON CONFLICT(id) DO UPDATE SET profile_json=excluded.profile_json,"
        " updated_at=excluded.updated_at",
        (plot_id, json.dumps(profile), now_wib()),
    )


async def season_get(plot_id: str) -> dict | None:
    rows = await asyncio.to_thread(_read, "SELECT * FROM seasons WHERE plot_id = ?", (plot_id,))
    return dict(rows[0]) if rows else None


async def season_save(plot_id: str, state: dict) -> None:
    await asyncio.to_thread(
        _write,
        "INSERT INTO seasons (plot_id, state_json, updated_at) VALUES (?,?,?) "
        "ON CONFLICT(plot_id) DO UPDATE SET state_json=excluded.state_json,"
        " updated_at=excluded.updated_at",
        (plot_id, json.dumps(state), now_wib()),
    )