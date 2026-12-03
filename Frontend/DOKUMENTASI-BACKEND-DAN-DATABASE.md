# PANDUAN LENGKAP PENGEMBANGAN BACKEND & DATABASE
## Sistem Smart Irrigation Sawah AWD (Miniatur)

Dokumen ini merupakan panduan teknis implementasi backend dan basis data untuk mendampingi frontend React.js yang telah dibangun. Seluruh arsitektur, skema tabel, endpoint REST API, WebSocket, dan protokol MQTT diselaraskan dengan dokumen spesifikasi utama: `SPESIFIKASI-AWD-LENGKAP.md`.

---

## 1. Ringkasan Arsitektur Backend

Backend berfungsi sebagai **jembatan komunikasi, orkestrator data, dan penyimpan riwayat** antara mikrokontroler ESP8266, API Cuaca eksternal (BMKG & Open-Meteo), serta Frontend React.js.

```
┌────────────────────────────────────────────────────────┐
│               ESP8266 NodeMCU (Firmware)               │
│ HC-SR04 · Capacitive Soil · Raindrop LM393 · DHT11     │
│ Relay CH1 (Pompa Inflow) · Relay CH2 (Pompa Outflow)   │
└───────────────────────────▲────────────────────────────┘
                            │ MQTT (QoS 0/1, JSON)
                            ▼
┌────────────────────────────────────────────────────────┐
│                   MQTT Broker                          │
│ Topik: telemetry · cmd · forecast · status             │
└───────────────────────────▲────────────────────────────┘
                            │ Paho-MQTT
                            ▼
┌────────────────────────────────────────────────────────┐
│             BACKEND FASTAPI (Python 3.10+)             │
│ • MQTT Client Service (Sub & Pub)                      │
│ • Weather Fetcher & Fusion Engine (BMKG + Open-Meteo)  │
│ • REST API Endpoints                                   │
│ • WebSocket Manager (Broadcast Real-time)              │
│ • Background Scheduler (APScheduler / asyncio tasks)   │
└───────────────────────────▲────────────────────────────┘
                            │ SQLite (SQLAlchemy / aiosqlite)
                            ▼
┌────────────────────────────────────────────────────────┐
│               SQLite Database (awd.db)                 │
│ telemetry · events · weather_forecast · config         │
└───────────────────────────▲────────────────────────────┘
                            │ HTTP REST / WebSocket (/ws)
                            ▼
┌────────────────────────────────────────────────────────┐
│             FRONTEND REACT.JS DASHBOARD                │
│ Overview · Monitoring · Kontrol · Cuaca · Histori · Log│
└────────────────────────────────────────────────────────┘
```

---

## 2. Teknologi yang Harus Digunakan di Backend

1. **Bahasa Pemrograman:** Python 3.10+
2. **Framework Web:** **FastAPI** (asynchronous, performa tinggi, dokumentasi Swagger otomatis di `/docs`)
3. **Server ASGI:** **Uvicorn**
4. **Basis Data:** **SQLite 3** (file-based, ringan, tanpa instalasi server database terpisah)
5. **ORM / Query Builder:** **SQLAlchemy 2.0** atau **SQLModel** (opsional: raw SQLite via `aiosqlite`)
6. **Protokol IoT:** **Paho-MQTT** (Python client untuk subscribe & publish ke MQTT broker)
7. **HTTP Client:** **HTTPX** (asynchronous HTTP client untuk fetch API BMKG dan Open-Meteo)
8. **Penjadwal Tugas (Scheduler):** **APScheduler** atau `asyncio` background task (untuk fetch cuaca tiap 30 menit)
9. **Validasi Data:** **Pydantic v2**

---

## 3. Struktur Basis Data (SQLite)

Basis data disimpan dalam satu file lokal: `awd_telemetry.db` atau `awd.db`. Terdapat **5 tabel utama**:

### A. Tabel `telemetry` (Riwayat Pembacaan Sensor & Status Pompa)
Menyimpan snapshot data sensor yang dikirim oleh ESP8266 setiap 5 detik (atau interval yang ditentukan).

| Kolom | Tipe Data | Keterangan |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | ID unik baris data |
| `timestamp` | `DATETIME NOT NULL` | Waktu data diterima (ISO-8601, format lokal WIB) |
| `level_cm` | `REAL NOT NULL` | Ketinggian genangan air dari dasar bak (cm) |
| `soil_pct` | `REAL NOT NULL` | Kelembapan tanah (% VWC) |
| `rain` | `BOOLEAN NOT NULL` | Status sensor tetesan hujan fisik (`true` = hujan) |
| `rain_adc` | `INTEGER` | Nilai mentah ADC sensor hujan dari ADS1115 A2 |
| `temp_c` | `REAL` | Suhu udara sekitar dari sensor DHT11 (°C) |
| `rh_pct` | `REAL` | Kelembapan relatif udara dari DHT11 (%) |
| `pump_in` | `BOOLEAN NOT NULL` | Status Pompa Inflow (`true` = ON, `false` = OFF) |
| `pump_out` | `BOOLEAN NOT NULL` | Status Pompa Outflow (`true` = ON, `false` = OFF) |
| `mode` | `TEXT NOT NULL` | Mode operasi saat itu (`AUTO`, `MANUAL`, `FAULT`) |
| `fault` | `TEXT` | Keterangan galat jika terjadi fail-safe (bisa `NULL`) |

```sql
CREATE TABLE IF NOT EXISTS telemetry (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    level_cm REAL NOT NULL,
    soil_pct REAL NOT NULL,
    rain BOOLEAN NOT NULL,
    rain_adc INTEGER,
    temp_c REAL,
    rh_pct REAL,
    pump_in BOOLEAN NOT NULL DEFAULT 0,
    pump_out BOOLEAN NOT NULL DEFAULT 0,
    mode TEXT NOT NULL DEFAULT 'AUTO',
    fault TEXT
);
CREATE INDEX IF NOT EXISTS idx_telemetry_ts ON telemetry(timestamp);
```

---

### B. Tabel `events` (Log Aktivitas & Audit Kejadian Sistem)
Mencatat setiap aksi penting sistem untuk ditampilkan pada halaman **Logs** di frontend.

| Kolom | Tipe Data | Keterangan |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | ID log |
| `timestamp` | `DATETIME NOT NULL` | Waktu kejadian dicatat |
| `category` | `TEXT NOT NULL` | `INFO`, `SUCCESS`, `WARNING`, `DANGER` |
| `title` | `TEXT NOT NULL` | Judul singkat kejadian (misal: "Pompa Inflow ON") |
| `detail` | `TEXT NOT NULL` | Penjelasan penyebab kejadian |
| `source` | `TEXT NOT NULL` | Sumber pencetus (`FIRMWARE`, `DECISION_ENGINE`, `USER_INTERFACE`, `BACKEND`, `ESP8266`) |

```sql
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT NOT NULL,
    source TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(timestamp);
```

---

### C. Tabel `weather_forecast` (Cache Prakiraan Cuaca)
Menyimpan slot data prakiraan cuaca 24-72 jam ke depan dari BMKG dan Open-Meteo.

| Kolom | Tipe Data | Keterangan |
|---|---|---|
| `provider` | `TEXT NOT NULL` | `bmkg` atau `open-meteo` |
| `slot_time` | `TEXT NOT NULL` | Waktu slot prakiraan (ISO-8601, waktu lokal) |
| `temp_c` | `REAL` | Estimasi suhu (°C) |
| `tp_mm` | `REAL` | Estimasi curah hujan per 3 jam (mm) dari BMKG |
| `prob_pct` | `REAL` | Probabilitas hujan (%) dari Open-Meteo |
| `desc_id` | `TEXT` | Deskripsi cuaca (misal: "Hujan Ringan", "Cerah Berawan") |
| `fetched_at` | `DATETIME NOT NULL` | Waktu saat data ini di-fetch dari API eksternal |
| `PRIMARY KEY` | `(provider, slot_time)` | Kunci primer komposit |

```sql
CREATE TABLE IF NOT EXISTS weather_forecast (
    provider TEXT NOT NULL,
    slot_time TEXT NOT NULL,
    temp_c REAL,
    tp_mm REAL DEFAULT 0.0,
    prob_pct REAL DEFAULT 0.0,
    desc_id TEXT,
    fetched_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (provider, slot_time)
);
```

---

### D. Tabel `weather_state` (Status Kesehatan Sinkronisasi Cuaca)
Menyimpan status terakhir panggilan API cuaca untuk memantau apakah data sudah kedaluwarsa (&gt; 2 jam).

| Kolom | Tipe Data | Keterangan |
|---|---|---|
| `provider` | `TEXT PRIMARY KEY` | `bmkg` atau `open-meteo` |
| `last_ok` | `DATETIME` | Waktu terakhir fetch sukses (HTTP 200) |
| `last_error` | `TEXT` | Pesan error terakhir jika fetch gagal |
| `is_active` | `BOOLEAN NOT NULL DEFAULT 1` | Status penyedia aktif |

```sql
CREATE TABLE IF NOT EXISTS weather_state (
    provider TEXT PRIMARY KEY,
    last_ok DATETIME,
    last_error TEXT,
    is_active BOOLEAN DEFAULT 1
);
```

---

### E. Tabel `system_config` (Parameter Ambang Batas AWD)
Menyimpan batas kontrol agar dapat diatur dari halaman **Pengaturan** dan tidak *hardcoded*.

| `key` (TEXT PK) | `value` (REAL/TEXT) | Deskripsi Standar |
|---|---|---|
| `level_low_threshold` | `3.0` | Batas bawah air untuk mulai pengisian inflow (cm) |
| `level_target_threshold` | `5.0` | Target genangan air AWD untuk mematikan inflow (cm) |
| `level_drain_threshold` | `8.0` | Batas atas luapan air untuk menyalakan pompa outflow (cm) |
| `level_drain_stop_threshold`| `3.0` | Batas pembuangan berhenti (cm) |
| `soil_dry_threshold` | `35.0` | Ambang tanah kering (%) |
| `manual_timeout_seconds` | `30` | Batas waktu auto-cutoff pengoperasian manual (detik) |
| `max_runtime_seconds` | `900` | Batas maksimal pompa berjalan tanpa henti (15 menit) |

```sql
CREATE TABLE IF NOT EXISTS system_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## 4. Modul dan Komponen Utama Backend

Backend harus memiliki 6 modul fungsional:

### 1. MQTT Client Bridge Service
- **Tujuan:** Menghubungkan FastAPI dengan MQTT broker (misal: Mosquitto lokal atau EMQX).
- **Subscribes:**
  - `sawah/<id>/telemetry`: Menerima data sensor dari ESP8266.
    - Begitu payload masuk:
      1. Parse JSON payload.
      2. Simpan baris baru ke tabel `telemetry`.
      3. Simpan snapshot data terkini ke *in-memory cache* backend.
      4. Siarkan (*broadcast*) langsung ke seluruh client WebSocket yang terhubung.
  - `sawah/<id>/status`: Memantau pesan LWT (Last Will and Testament) ESP8266. Jika payload berisi `"offline"`, catat log `DANGER` di tabel `events` bahwa koneksi ESP8266 terputus.
- **Publishes:**
  - `sawah/<id>/cmd`: Mengirim instruksi ke ESP8266 saat ada tombol ditekan di Web Dashboard (`{"action": "pump_in", "value": true}`).
  - `sawah/<id>/forecast`: Mengirim retained message hasil fusi cuaca ke ESP8266 (`{"rain_3h": true, "prob": 75, "tp_mm": 2.4, "valid_until": "..."}`).

### 2. Weather Engine & Data Fusion (BMKG + Open-Meteo)
- **Mengapa di Backend?** ESP8266 hanya memiliki memori RAM bebas $\pm 40\text{ KB}$ dan tidak sanggup memproses HTTPS TLS handshake serta dokumen JSON BMKG sebesar 8-10 KB. Backend yang melakukan penarikan data via HTTPX.
- **Jadwal Eksekusi:** Setiap 30 menit (menggunakan background task/APScheduler).
- **Sumber Data:**
  1. **BMKG (Utama):** `https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=35.24.10.2001` (Kabupaten Lamongan, Jawa Timur).
  2. **Open-Meteo (Cadangan):** `https://api.open-meteo.com/v1/forecast?latitude=-7.0854&longitude=112.3582&hourly=precipitation_probability,precipitation&timezone=Asia/Jakarta`.
- **Aturan Fusi Hujan 3 Jam ke Depan:**
  - Hitung slot 3 jam dari waktu saat ini.
  - Jika BMKG aktif: cek apakah ada slot dengan curah hujan `tp >= 1.0 mm`.
  - Jika Open-Meteo aktif: cek apakah ada slot dengan `precipitation_probability >= 60%`.
  - Jika terpenuhi $\rightarrow$ `rain_3h = true`.
  - Terbitkan ke topik MQTT retained `sawah/<id>/forecast`.
- **Kebijakan Kedaluwarsa:**
  - Jika fetch gagal dan cache data cuaca berusia lebih dari 2 jam (120 menit) $\rightarrow$ anggap `rain_3h = false` dan tandai status `"prakiraan kedaluwarsa"`.

### 3. Rule Safety & Interlock Validator
Backend memvalidasi setiap perintah sebelum diteruskan ke MQTT broker:
- **Interlock:** Pompa Inflow dan Pompa Outflow **TIDAK BOLEH** aktif bersamaan. Jika perintah menyalakan Inflow masuk saat Outflow ON, matikan Outflow terlebih dahulu.
- **Lockout saat FAULT:** Jika sistem dalam status `FAULT`, tolak semua perintah penyalaan pompa dari web.
- **Auto-Cutoff Timer:** Menyimpan catatan waktu aktivasi manual. Jika dalam 30 detik tidak ada perintah pematian dari web/firmware, backend mengirim perintah paksa OFF ke MQTT.

### 4. WebSocket Broadcast Manager
- Mengelola koneksi aktif pada rute `/ws`.
- Menangani *heartbeat / ping-pong* agar koneksi tidak terputus oleh firewall/proxy.
- Mengirimkan update telemetri baru secara *push* ke web tanpa perlu polling berulang.

### 5. REST API Controller
Menyediakan endpoint HTTP JSON yang dipanggil oleh frontend React.js.

### 6. CSV Exporter Service
Menyediakan endpoint untuk men-generate file CSV dari tabel riwayat secara efisien menggunakan streaming response.

---

## 5. Rincian Endpoint REST API & WebSocket

Semua endpoint diawali dengan prefix `/api`.

### 1. `GET /api/latest`
Mengambil data sensor, status pompa, dan status kesehatan perangkat terbaru.
- **Respon Sukses (200 OK):**
```json
{
  "timestamp": "2026-11-19T13:30:00+07:00",
  "level_cm": 4.2,
  "soil_pct": 38.5,
  "rain": false,
  "rain_adc": 780,
  "temp_c": 29.4,
  "rh_pct": 71.0,
  "pump_in": false,
  "pump_out": false,
  "mode": "AUTO",
  "fault": null,
  "hardware": {
    "esp8266": { "status": "ONLINE", "ip": "192.168.1.108", "rssi": -64 },
    "mqtt": { "status": "CONNECTED", "broker": "localhost:1883" },
    "backend": { "status": "CONNECTED" }
  }
}
```

---

### 2. `GET /api/history`
Mengambil riwayat data sensor untuk ditampilkan pada grafik dan tabel riwayat.
- **Query Parameter:**
  - `from` *(opsional)*: Waktu mulai (ISO-8601)
  - `to` *(opsional)*: Waktu selesai (ISO-8601)
  - `limit` *(opsional, default: 50)*: Maksimal jumlah data
- **Respon Sukses (200 OK):**
```json
[
  {
    "id": 105,
    "timestamp": "2026-11-19T13:25:00+07:00",
    "level_cm": 3.8,
    "soil_pct": 36.2,
    "rain": false,
    "temp_c": 29.5,
    "rh_pct": 70,
    "pump_in": false,
    "pump_out": false,
    "mode": "AUTO"
  }
]
```

---

### 3. `POST /api/command`
Mengirimkan perintah pengoperasian pompa atau perubahan mode dari frontend ke mikrokontroler melalui MQTT.
- **Request Body (JSON):**
```json
{
  "action": "pump_in", 
  "value": true
}
```
*Pilihan `action`:*
- `pump_in`: Mengatur status Pompa Inflow (`true` = ON, `false` = OFF)
- `pump_out`: Mengatur status Pompa Outflow (`true` = ON, `false` = OFF)
- `mode_auto`: Mengubah mode ke AUTO (`value: true`)
- `mode_manual`: Mengubah mode ke MANUAL (`value: true`)
- `emergency_stop`: Matikan paksa kedua pompa (`value: true`)
- `reset_fault`: Bersihkan galat fail-safe (`value: true`)

- **Respon Sukses (200 OK):**
```json
{
  "status": "success",
  "message": "Perintah pump_in berhasil diteruskan ke MQTT sawah/cihea/cmd",
  "timestamp": "2026-11-19T13:31:00+07:00"
}
```

---

### 4. `GET /api/events`
Mengambil riwayat log kejadian sistem.
- **Query Parameter:**
  - `limit` *(default: 50)*
  - `category` *(opsional: `ALL`, `SUCCESS`, `WARNING`, `DANGER`, `INFO`)*
- **Respon Sukses (200 OK):**
```json
[
  {
    "id": 1,
    "timestamp": "2026-11-19T13:10:00+07:00",
    "category": "SUCCESS",
    "title": "Pompa Inflow OFF Otomatis",
    "detail": "Ketinggian air mencapai target 5.0 cm sesuai aturan AWD.",
    "source": "FIRMWARE"
  }
]
```

---

### 5. `GET /api/weather`
Mengambil data kondisi cuaca aktual, estimasi 3 jam ke depan, dan prakiraan 24 jam.
- **Respon Sukses (200 OK):**
```json
{
  "provider": "BMKG",
  "location": {
    "province": "Jawa Timur",
    "regency": "Kabupaten Lamongan",
    "district": "Kecamatan Maduran",
    "village": "Desa Duriwetan",
    "adm4": "35.24.10.2001"
  },
  "last_fetched": "2026-11-19T13:00:00+07:00",
  "is_stale": false,
  "age_minutes": 30,
  "current": {
    "weather_desc": "Cerah Berawan",
    "temp_c": 30.2,
    "humidity_pct": 65
  },
  "next_3h": {
    "will_rain": false,
    "precipitation_amount_mm": 0.0,
    "precipitation_probability_pct": 10,
    "summary": "Cerah Berawan 3 jam ke depan. Pengairan diizinkan."
  },
  "slots": [
    { "time": "15:00", "temp": 31.0, "tp": 0.0, "prob": 10, "desc": "Cerah Berawan" },
    { "time": "18:00", "temp": 28.5, "tp": 1.5, "prob": 70, "desc": "Hujan Ringan" }
  ]
}
```

---

### 6. `POST /api/weather/refresh`
Memaksa backend melakukan *fetch* ulang cuaca ke server BMKG saat ini juga (misal saat demonstrasi di depan penguji).
- **Respon Sukses (200 OK):**
```json
{
  "status": "success",
  "refreshed_at": "2026-11-19T13:35:00+07:00",
  "rain_3h": false
}
```

---

### 7. `GET /api/config` & `POST /api/config`
Mengambil dan memperbarui parameter ambang batas AWD (`levelLowThreshold`, `levelTargetThreshold`, `soilDryThreshold`, dll.).

---

### 8. `WebSocket /ws`
Koneksi WebSocket real-time full-duplex. Setiap kali ada pesan MQTT masuk dari ESP8266, backend langsung mengirim payload JSON ke client web yang terhubung.

---

## 6. Contoh Struktur Folder Project Backend

Disarankan membuat folder `backend/` sejajar dengan folder `Frontend/`:

```text
SIS/
├── Frontend/                 <-- Project React.js yang sudah ada
└── Backend/                  <-- Project FastAPI baru
    ├── app/
    │   ├── __init__.py
    │   ├── main.py           <-- Entry point FastAPI, CORS, lifespans
    │   ├── config.py         <-- Settings (port, MQTT broker, secret)
    │   ├── database.py       <-- Koneksi engine SQLite & SessionLocal
    │   ├── models.py         <-- Definisi Tabel SQLAlchemy (telemetry, events, dll)
    │   ├── schemas.py        <-- Schema Pydantic untuk request & response
    │   ├── services/
    │   │   ├── mqtt_client.py   <-- Paho-MQTT subscriber & publisher
    │   │   ├── weather_sync.py  <-- Fetcher API BMKG & Open-Meteo
    │   │   └── websocket_mgr.py <-- Pengelola koneksi WebSocket
    │   └── routers/
    │       ├── telemetry.py  <-- Endpoint /api/latest & /api/history
    │       ├── command.py    <-- Endpoint /api/command
    │       ├── events.py     <-- Endpoint /api/events
    │       ├── weather.py    <-- Endpoint /api/weather
    │       └── config.py     <-- Endpoint /api/config
    ├── awd.db                <-- File basis data SQLite (dibuat otomatis)
    ├── requirements.txt      <-- Daftar pustaka python
    └── run.py                <-- Script runner (uvicorn app.main:app)
```

---

## 7. Referensi Contoh Kode Inti Backend

### A. `requirements.txt`
```text
fastapi>=0.110.0
uvicorn[standard]>=0.28.0
sqlalchemy>=2.0.28
aiosqlite>=0.20.0
paho-mqtt>=2.0.0
httpx>=0.27.0
apscheduler>=3.10.4
pydantic>=2.6.4
python-dotenv>=1.0.1
```

### B. `app/services/weather_sync.py` (Fetcher BMKG & Open-Meteo)
```python
import httpx
from datetime import datetime, timedelta

BMKG_URL = "https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=35.24.10.2001"
OPEN_METEO_URL = (
    "https://api.open-meteo.com/v1/forecast"
    "?latitude=-7.0854&longitude=112.3582"
    "&hourly=precipitation_probability,precipitation"
    "&timezone=Asia/Jakarta"
)

async def fetch_weather_fusion():
    """
    Mengambil data BMKG (utama) dan Open-Meteo (cadangan),
    menghitung hujan 3 jam ke depan, dan mengembalikan hasil fusi.
    """
    async with httpx.AsyncClient(timeout=6.0) as client:
        # 1. Coba BMKG
        try:
            res = await client.get(BMKG_URL)
            if res.status_code == 200:
                data = res.json()
                # Parse slot cuaca BMKG dan cek curah hujan tp >= 1.0 mm
                cuaca_slots = data.get("data", [{}])[0].get("cuaca", [[]])[0]
                will_rain = False
                tp_total = 0.0
                
                # Cek 1-2 slot pertama (rentang 3-6 jam)
                for slot in cuaca_slots[:2]:
                    tp = float(slot.get("tp", 0.0))
                    tp_total += tp
                    if tp >= 1.0:
                        will_rain = True
                
                return {
                    "provider": "BMKG",
                    "rain_3h": will_rain,
                    "tp_mm": round(tp_total, 1),
                    "prob": 80 if will_rain else 15,
                    "is_stale": False,
                    "fetched_at": datetime.now().isoformat()
                }
        except Exception as e:
            print(f"[Weather] Gagal fetch BMKG: {e}. Beralih ke Open-Meteo...")

        # 2. Fallback ke Open-Meteo
        try:
            res = await client.get(OPEN_METEO_URL)
            if res.status_code == 200:
                data = res.json()
                probs = data.get("hourly", {}).get("precipitation_probability", [])[:3]
                max_prob = max(probs) if probs else 0
                will_rain = max_prob >= 60

                return {
                    "provider": "Open-Meteo",
                    "rain_3h": will_rain,
                    "tp_mm": 0.0,
                    "prob": max_prob,
                    "is_stale": False,
                    "fetched_at": datetime.now().isoformat()
                }
        except Exception as e:
            print(f"[Weather] Gagal fetch Open-Meteo: {e}")

    # 3. Bila keduanya gagal, kembalikan status mode sensor lokal saja
    return {
        "provider": "NONE",
        "rain_3h": False,
        "is_stale": True,
        "fetched_at": datetime.now().isoformat()
    }
```

### C. `app/services/mqtt_client.py` (Koneksi MQTT ke ESP8266)
```python
import json
import paho.mqtt.client as mqtt

MQTT_BROKER = "localhost" # atau broker.emqx.io
MQTT_PORT = 1883
TOPIC_TELEMETRY = "sawah/cihea/telemetry"
TOPIC_CMD = "sawah/cihea/cmd"
TOPIC_FORECAST = "sawah/cihea/forecast"

class MQTTService:
    def __init__(self, on_telemetry_received):
        self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
        self.on_telemetry_received = on_telemetry_received

    def start(self):
        self.client.on_connect = self._on_connect
        self.client.on_message = self._on_message
        self.client.connect_async(MQTT_BROKER, MQTT_PORT, 60)
        self.client.loop_start()

    def _on_connect(self, client, userdata, flags, rc, properties=None):
        print(f"[MQTT] Terhubung ke broker dengan kode {rc}")
        client.subscribe(TOPIC_TELEMETRY)

    def _on_message(self, client, userdata, msg):
        try:
            payload = json.loads(msg.payload.decode())
            # Callback ke fungsi penyimpan DB & broadcast WebSocket
            self.on_telemetry_received(payload)
        except Exception as e:
            print(f"[MQTT] Gagal parse payload: {e}")

    def send_command(self, action: str, value: bool):
        payload = json.dumps({"action": action, "value": value})
        self.client.publish(TOPIC_CMD, payload, qos=1)

    def send_weather_forecast(self, forecast_data: dict):
        # Kirim retained message agar ESP8266 langsung tahu status saat boot
        payload = json.dumps(forecast_data)
        self.client.publish(TOPIC_FORECAST, payload, qos=1, retain=True)
```

---

## 8. Ringkasan Checklist Kebutuhan Backend

Sebelum mengintegrasikan backend dengan frontend dan ESP8266, pastikan poin berikut terpenuhi:
- [x] Database SQLite memiliki 5 tabel (`telemetry`, `events`, `weather_forecast`, `weather_state`, `system_config`).
- [x] CORS diaktifkan pada FastAPI (`allow_origins=["*"]` atau `["http://localhost:3000"]`).
- [x] MQTT Client terhubung dan subscribe ke `sawah/<id>/telemetry`.
- [x] Payload telemetri dari ESP8266 disimpan ke SQLite dan di-broadcast ke WebSocket `/ws`.
- [x] Background task berjalan tiap 30 menit untuk fetch cuaca BMKG Lamongan (`35.24.10.2001`).
- [x] Hasil fusi cuaca dikirim ke MQTT retained topic `sawah/<id>/forecast`.
- [x] Validasi safety interlock aktif: Pompa Inflow & Outflow dilarang menyala bersamaan.
- [x] Mode manual dibatasi pengaman 30 detik.
- [x] Tidak ada komponen fiktif (bebas solar panel, baterai fiktif, LoRa, atau sensor ekstra di luar spesifikasi).

