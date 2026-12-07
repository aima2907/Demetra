"""Konfigurasi backend Demetra (env + default sesuai PRD §5 & KONTRAK-API.md)."""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEVICE_ID = os.getenv("DEVICE_ID", "sawah01")
MQTT_BROKER = os.getenv("MQTT_BROKER", "localhost")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
MQTT_ENABLED = os.getenv("MQTT_ENABLED", "true").lower() != "false"
MQTT_USE_TLS = os.getenv("MQTT_USE_TLS", "false").lower() not in ("0", "false", "no", "off")
MQTT_USERNAME = os.getenv("MQTT_USERNAME") or None
MQTT_PASSWORD = os.getenv("MQTT_PASSWORD") or None
MQTT_CLIENT_ID = os.getenv("MQTT_CLIENT_ID", "demetra-backend")

DB_PATH = os.getenv("DB_PATH", str(BASE_DIR / "awd.db"))

CONTROL_PASSWORD = os.getenv("CONTROL_PASSWORD", "demetra")
JWT_SECRET = os.getenv("JWT_SECRET", "demetra-dev-secret-ganti-di-produksi-32b")
TOKEN_TTL_SECONDS = int(os.getenv("TOKEN_TTL_SECONDS", "3600"))

ADM4 = os.getenv("ADM4", "35.24.17.2007")
LATITUDE = float(os.getenv("LATITUDE", "-7.0949704442"))
LONGITUDE = float(os.getenv("LONGITUDE", "112.3256856785"))
LOCATION_LABEL = os.getenv(
    "LOCATION_LABEL", "Desa Sukodadi, Kecamatan Sukodadi, Kabupaten Lamongan"
)
WEATHER_TIMEOUT_SECONDS = float(os.getenv("WEATHER_TIMEOUT_SECONDS", "5"))
WEATHER_REFRESH_MINUTES = int(os.getenv("WEATHER_REFRESH_MINUTES", "30"))

# Ambang default (PRD §5, §9). Nilai runtime firmware belum mendukung set_config.
DEFAULT_THRESHOLDS = {
    "target_cm": 5.0,
    "fill_on_cm": 3.0,
    "fill_off_cm": 5.0,
    "drain_on_cm": 8.0,
    "drain_off_cm": 3.0,
    "soil_dry_pct": 35.0,
    "max_runtime_minutes": 15,
    "manual_timeout_seconds": 30,
    "min_on_ms": 10000,
    "min_off_ms": 30000,
    "max_runtime_ms": 900000,
}
DEFAULT_CALIBRATION = {
    "soil_dry": 24000,
    "soil_wet": 11000,
    "offset_dasar": 20.0,
    "rain_threshold": 40,
    "flow_lpm": 1.2,
}

MAX_SAFE_LEVEL_CM = 10.0
MIN_SAFE_LEVEL_CM = -5.0
TELEMETRY_STALE_SECONDS = 30
FORECAST_STALE_MINUTES = 120