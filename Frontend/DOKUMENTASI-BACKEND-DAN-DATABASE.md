# PANDUAN LENGKAP PENGEMBANGAN BACKEND & DATABASE
## Sistem Smart Irrigation Sawah AWD (Demetra — Miniatur)

Dokumen ini merupakan panduan teknis implementasi backend dan basis data untuk mendampingi frontend React/Vite (**Demetra**) yang telah dibangun. Seluruh arsitektur, skema tabel, autentikasi, endpoint REST API, WebSocket, dan protokol MQTT diselaraskan dengan:
- [SPESIFIKASI-AWD-LENGKAP.md](./SPESIFIKASI-AWD-LENGKAP.md)
- [docs/KONTRAK-API.md](./docs/KONTRAK-API.md)
- Implementasi client frontend (`src/api/realClient.ts`, `src/types/awd.ts`, `src/config.ts`, `src/hooks/useWebSocket.ts`)

> **Zona Waktu Standar:** Seluruh `timestamp` pada REST API, WebSocket, dan penyimpanan disarankan menggunakan format **ISO-8601 WIB (`+07:00`, `Asia/Jakarta`)**.

---

## 1. Ringkasan Arsitektur Backend

Backend berfungsi sebagai **jembatan komunikasi, orkestrator data, validator keamanan, dan penyimpan riwayat** antara mikrokontroler ESP8266, API Cuaca eksternal (BMKG & Open-Meteo), serta Frontend React/Vite.

```text
┌────────────────────────────────────────────────────────────────┐
│                  ESP8266 NodeMCU (Firmware)                    │
│ HC-SR04 · Capacitive Soil · Raindrop LM393 · DHT11             │
│ Relay CH1 (Pompa Inflow) · Relay CH2 (Pompa Outflow)           │
└───────────────────────────────▲────────────────────────────────┘
                                │ MQTT (QoS 0/1, JSON)
                                ▼
┌────────────────────────────────────────────────────────────────┐
│                         MQTT Broker                            │
│ Topik: sawah/<id>/telemetry · cmd · forecast · status (LWT)    │
└───────────────────────────────▲────────────────────────────────┘
                                │ Paho-MQTT
                                ▼
┌────────────────────────────────────────────────────────────────┐
│                 BACKEND FASTAPI (Python 3.10+)                 │
│ • Auth Service (Bearer Token untuk Kontrol & Settings)         │
│ • MQTT Client Service (Sub telemetry/status, Pub cmd/forecast) │
│ • Weather Engine & Fusion (BMKG + Open-Meteo + Evaluasi)       │
│ • Planting Advice Engine (Analisis tren sensor 14 hari)        │
│ • Rule Safety & Interlock Validator                            │
│ • WebSocket Broadcast Manager (/ws)                            │
│ • Background Scheduler (APScheduler / asyncio tasks)           │
└───────────────────────────────▲────────────────────────────────┘
                                │ SQLite (SQLAlchemy / aiosqlite)
                                ▼
┌────────────────────────────────────────────────────────────────┐
│                   SQLite Database (awd.db)                     │
│ telemetry · events · weather_forecast · weather_state          │
│ system_config                                                  │
└───────────────────────────────▲────────────────────────────────┘
                                │ HTTP REST (/api/*) & WebSocket (/ws)
                                ▼
┌────────────────────────────────────────────────────────────────┐
│              FRONTEND REACT/VITE DASHBOARD (Demetra)           │
│ Overview · Monitoring · Kontrol · Cuaca · Evaluasi ·           │
│ Histori · Log · Pengaturan                                     │
└────────────────────────────────────────────────────────────────┘
```

---

## 2. Teknologi yang Digunakan di Backend

1. **Bahasa Pemrograman:** Python 3.10+
2. **Framework Web:** **FastAPI** (asynchronous, dokumentasi Swagger otomatis di `/docs`)
3. **Server ASGI:** **Uvicorn**
4. **Basis Data:** **SQLite 3** (file-based, ringan, tanpa server database terpisah)
5. **ORM / Query Builder:** **SQLAlchemy 2.0** + **aiosqlite**
6. **Autentikasi:** **PyJWT** (atau token Bearer berbasis HMAC/JWT untuk `POST /api/auth/login`)
7. **Protokol IoT:** **Paho-MQTT** (subscribe & publish ke MQTT broker)
8. **HTTP Client:** **HTTPX** (asynchronous HTTP client untuk fetch API BMKG dan Open-Meteo dengan timeout 5 detik)
9. **Penjadwal Tugas (Scheduler):** **APScheduler** atau `asyncio` background task (fetch cuaca tiap 30 menit)
10. **Validasi Data:** **Pydantic v2**

---

## 3. Struktur Basis Data (SQLite)

Basis data disimpan dalam satu file lokal: `awd.db`. Terdapat **5 tabel utama**:

### A. Tabel `telemetry` (Riwayat Pembacaan Sensor, State Mesin & Status Pompa)
Menyimpan snapshot data sensor yang dikirim oleh ESP8266 setiap 5 detik (atau saat terjadi perubahan status).

| Kolom | Tipe Data | Keterangan |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | ID unik baris data |
| `timestamp` | `TEXT NOT NULL` | Waktu data diterima (ISO-8601 WIB, contoh `2026-12-03T14:30:05+07:00`) |
| `level_cm` | `REAL` | Ketinggian air dari permukaan tanah (cm). **Boleh bernilai negatif** (hingga `-5.0`) untuk level air di dalam tabung ukur AWD; `NULL` jika perangkat offline/sensor invalid |
| `soil_pct` | `REAL` | Kelembapan tanah (% VWC), `NULL` jika offline |
| `rain` | `BOOLEAN` | Status hujan fisik sensor LM393 (`true` = hujan) |
| `rain_ao_pct` | `REAL DEFAULT 0` | Skala persentase Analog Output (AO) sensor hujan LM393 (ambang hujan `> 40%`) |
| `forecast_rain` | `BOOLEAN NOT NULL DEFAULT 0` | Status prakiraan hujan 3 jam ke depan saat snapshot diambil |
| `temp_c` | `REAL` | Suhu udara sekitar dari sensor DHT11 (°C) |
| `rh_pct` | `REAL` | Kelembapan relatif udara dari DHT11 (%) |
| `pump_in` | `BOOLEAN NOT NULL DEFAULT 0` | Status Pompa Inflow (`true` = ON, `false` = OFF) |
| `pump_out` | `BOOLEAN NOT NULL DEFAULT 0` | Status Pompa Outflow (`true` = ON, `false` = OFF) |
| `mode` | `TEXT NOT NULL DEFAULT 'AUTO'` | Mode kontrol: `AUTO` atau `MANUAL` |
| `state` | `TEXT NOT NULL DEFAULT 'IDLE'` | State mesin: `IDLE`, `FILLING`, `DRAINING`, `MANUAL`, `FAULT` |
| `reason` | `TEXT` | Alasan keputusan terakhir (mis. `"ditunda: prakiraan hujan 78%"`) |
| `fault` | `TEXT` | Keterangan galat jika terjadi fail-safe (`NULL` jika normal) |
| `rssi` | `INTEGER` | Kekuatan sinyal WiFi ESP8266 (dBm) |
| `device_status` | `TEXT NOT NULL DEFAULT 'ONLINE'` | Status LWT perangkat: `ONLINE` atau `OFFLINE` |
| `soil_adc` | `INTEGER` | Nilai mentah ADC sensor tanah (ADS1115) untuk fitur kalibrasi |
| `ultrasonic_distance_cm` | `REAL` | Jarak mentah sensor ultrasonik ke permukaan air (cm) untuk kalibrasi |
| `flow_lpm` | `REAL` | Estimasi debit pompa aktual (L/menit) |

```sql
CREATE TABLE IF NOT EXISTS telemetry (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL,
    level_cm REAL,
    soil_pct REAL,
    rain BOOLEAN,
    rain_ao_pct REAL DEFAULT 0,
    forecast_rain BOOLEAN NOT NULL DEFAULT 0,
    temp_c REAL,
    rh_pct REAL,
    pump_in BOOLEAN NOT NULL DEFAULT 0,
    pump_out BOOLEAN NOT NULL DEFAULT 0,
    mode TEXT NOT NULL DEFAULT 'AUTO',
    state TEXT NOT NULL DEFAULT 'IDLE',
    reason TEXT,
    fault TEXT,
    rssi INTEGER,
    device_status TEXT NOT NULL DEFAULT 'ONLINE',
    soil_adc INTEGER,
    ultrasonic_distance_cm REAL,
    flow_lpm REAL
);
CREATE INDEX IF NOT EXISTS idx_telemetry_ts ON telemetry(timestamp);
```

---

### B. Tabel `events` (Log Aktivitas & Audit Kejadian Sistem)
Mencatat setiap kejadian penting untuk ditampilkan pada halaman **Log** (`/logs`) di frontend.

| Kolom | Tipe Data | Keterangan |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | ID log (di API diformat string, misal `"evt-1"`) |
| `timestamp` | `TEXT NOT NULL` | Waktu kejadian dicatat (ISO-8601 WIB) |
| `type` | `TEXT NOT NULL` | Salah satu dari: `RAIN_DETECTED`, `PUMP_DEFERRED`, `AUTO_CUT`, `FAULT`, `SENSOR_ERROR`, `MANUAL_CMD`, `PUMP_AUTO` |
| `message` | `TEXT NOT NULL` | Pesan ringkas kejadian (misal: `"Pompa ditunda — prakiraan hujan 78% pukul 15:00 WIB"`) |
| `source` | `TEXT NOT NULL` | Sumber pencetus (`FIRMWARE`, `DECISION_ENGINE`, `USER_INTERFACE`, `BACKEND`, `ESP8266`) |

```sql
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    source TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(timestamp);
CREATE INDEX IF NOT EXISTS idx_events_type ON events(type);
```

---

### C. Tabel `weather_forecast` (Cache Prakiraan Cuaca)
Menyimpan slot data prakiraan cuaca 6–72 jam ke depan dari BMKG dan Open-Meteo. Tabel ini juga digunakan oleh endpoint `/api/weather/evaluation` untuk membandingkan prediksi terhadap sensor hujan aktual di tabel `telemetry`.

| Kolom | Tipe Data | Keterangan |
|---|---|---|
| `provider` | `TEXT NOT NULL` | `'bmkg'` atau `'open-meteo'` |
| `slot_time` | `TEXT NOT NULL` | Waktu slot prakiraan (ISO-8601 WIB) |
| `temp_c` | `REAL` | Estimasi suhu (°C) |
| `tp_mm` | `REAL` | Estimasi curah hujan (mm) — `NULL` jika tidak tersedia |
| `prob_pct` | `REAL` | Probabilitas hujan (%) — `NULL` jika tidak tersedia dari BMKG |
| `desc_id` | `TEXT` | Deskripsi cuaca bahasa Indonesia (misal: `"Hujan Sedang"`, `"Cerah Berawan"`) |
| `icon` | `TEXT` | Kode ikon untuk UI: `'sun'`, `'partly-cloudy'`, `'cloud'`, `'rain'`, `'storm'`, `'moon'` |
| `fetched_at` | `TEXT NOT NULL` | Waktu saat data di-fetch (ISO-8601 WIB) |
| `PRIMARY KEY` | `(provider, slot_time)` | Kunci primer komposit |

```sql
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
```

---

### D. Tabel `weather_state` (Status Kesehatan Sinkronisasi Cuaca)
Menyimpan status terakhir panggilan API cuaca untuk memantau apakah data kedaluwarsa (`> 120 menit`) atau masuk ke `sensor_mode`.

| Kolom | Tipe Data | Keterangan |
|---|---|---|
| `provider` | `TEXT PRIMARY KEY` | `'bmkg'` atau `'open-meteo'` |
| `last_ok` | `TEXT` | Waktu terakhir fetch sukses (ISO-8601 WIB) |
| `last_error` | `TEXT` | Pesan error terakhir jika fetch gagal |
| `is_active` | `BOOLEAN NOT NULL DEFAULT 1` | Status penyedia aktif |

```sql
CREATE TABLE IF NOT EXISTS weather_state (
    provider TEXT PRIMARY KEY,
    last_ok TEXT,
    last_error TEXT,
    is_active BOOLEAN NOT NULL DEFAULT 1
);
```

---

### E. Tabel `system_config` (Ambang Batas AWD & Kalibrasi Sensor)
Menyimpan konfigurasi untuk halaman **Pengaturan** (`/settings`), terdiri dari grup `thresholds` dan `calibration` sesuai `SystemSettings`.

| `key` (TEXT PK) | Nilai Default | Grup | Deskripsi |
|---|---|---|---|
| `fill_on_cm` | `3.0` | `thresholds` | Batas bawah air untuk mulai pengisian inflow (cm) |
| `fill_off_cm` | `5.0` | `thresholds` | Target genangan air AWD untuk mematikan inflow (cm) |
| `drain_on_cm` | `8.0` | `thresholds` | Batas atas luapan air untuk menyalakan pompa outflow (cm) |
| `drain_off_cm` | `3.0` | `thresholds` | Batas pembuangan berhenti (cm) |
| `soil_dry_pct` | `35` | `thresholds` | Ambang batas tanah kering (%) |
| `max_runtime_minutes` | `15` | `thresholds` | Batas maksimal pompa berjalan tanpa henti (menit) |
| `manual_timeout_seconds` | `30` | `thresholds` | Batas waktu auto-cutoff pengoperasian manual (detik) |
| `soil_dry` | `24000` | `calibration` | Nilai ADC sensor tanah pada kondisi udara kering |
| `soil_wet` | `11000` | `calibration` | Nilai ADC sensor tanah pada kondisi jenuh air |
| `offset_dasar` | `20.0` | `calibration` | Jarak sensor HC-SR04 ke dasar bak/tabung (cm) |
| `rain_threshold` | `40` | `calibration` | Ambang skala % AO sensor hujan LM393 |
| `flow_lpm` | `1.2` | `calibration` | Debit pompa 12V 3W (L/menit) |

```sql
CREATE TABLE IF NOT EXISTS system_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
```

---

## 4. Modul dan Komponen Utama Backend

Backend memiliki **7 modul fungsional**:

### 1. Auth & Session Service
- Memverifikasi password kontrol manual pada `POST /api/auth/login` terhadap environment variable (mis. `CONTROL_PASSWORD`).
- Menerbitkan token JWT/Bearer dengan masa berlaku `3600` detik (1 jam).
- Melindungi endpoint `POST /api/command` (wajib) dan `PUT /api/settings` (opsional sesuai kebijakan deployment).

### 2. MQTT Client Bridge Service
- **Tujuan:** Menghubungkan FastAPI dengan MQTT broker (Mosquitto lokal atau broker lain).
- **Subscribes:**
  - `sawah/<id>/telemetry`: Menerima data sensor dari ESP8266 setiap 5 detik.
    1. Parse JSON payload dan lengkapi field turunan (`timestamp` WIB, `state`, `reason`, `device_status: "ONLINE"`, `last_online_at`, `sensor_timestamps`).
    2. Simpan baris baru ke tabel `telemetry`.
    3. Simpan snapshot terkini ke *in-memory cache* backend.
    4. Siarkan (*broadcast*) payload lengkap ke seluruh client WebSocket (`/ws`).
  - `sawah/<id>/status`: Memantau pesan LWT (Last Will and Testament) ESP8266. Jika payload `"offline"`, ubah `device_status` di cache menjadi `"OFFLINE"`, catat log `FAULT` / `SENSOR_ERROR` di tabel `events`, dan broadcast ke WebSocket.
- **Publishes:**
  - `sawah/<id>/cmd`: Mengirim instruksi ke ESP8266 (`{"action": "pump_in", "value": true}`).
  - `sawah/<id>/forecast`: Mengirim retained message hasil fusi cuaca ke ESP8266 (`{"rain_3h": true, "prob": 78, "tp_mm": 3.4, "valid_until": "..."}`).

### 3. Weather Engine, Data Fusion & Forecast Evaluation
- **Mengapa di Backend?** ESP8266 hanya memiliki RAM bebas ±40 KB sehingga pengambilan HTTPS JSON BMKG/Open-Meteo dilakukan oleh backend.
- **Jadwal Eksekusi:** Setiap 30 menit (background task/APScheduler), dengan **timeout HTTP 5 detik** (`API_TIMEOUT_MS = 5000`).
- **Sumber Data (Desa Duriwetan, Kec. Maduran, Kab. Lamongan):**
  1. **BMKG (Utama):** `https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=35.24.10.2001`
  2. **Open-Meteo (Cadangan):** `https://api.open-meteo.com/v1/forecast?latitude=-7.112&longitude=112.415&hourly=precipitation_probability,precipitation&timezone=Asia/Jakarta`
- **Aturan Fusi Hujan 3 Jam ke Depan:**
  - Cek slot 3 jam dari waktu saat ini.
  - BMKG: `rain_3h = true` jika `tp >= 1.0 mm`.
  - Open-Meteo: `rain_3h = true` jika `precipitation_probability >= 60%`.
  - Terbitkan ke topik MQTT retained `sawah/<id>/forecast`.
- **Kebijakan Kegagalan & Kedaluwarsa:**
  - Jika fetch gagal, gunakan cache terakhir (jangan kirim pesan gagal ke ESP8266).
  - Jika cache berusia `> 120 menit` (2 jam) → `is_stale = true`, anggap `rain_3h = false`.
  - Jika kedua penyedia gagal/tidak tersedia → `sensor_mode = true`, `provider = "NONE"`, sistem berjalan hanya mengandalkan sensor lokal.
- **Evaluasi Akurasi (`GET /api/weather/evaluation`):**
  - Mencocokkan slot prakiraan di `weather_forecast` dengan pembacaan sensor hujan aktual (`telemetry.rain`) pada rentang waktu (`1h`, `6h`, `24h`, `7d`), lalu menghitung `TP`, `FP`, `TN`, `FN`, `precision`, dan `recall`.

### 4. Planting Advice Engine (`GET /api/advice`)
- Menganalisis rata-rata `soil_pct`, `level_cm`, dan jumlah hari hujan dari tabel `telemetry` selama **14 hari terakhir** (atau mendukung parameter `?phase=` untuk simulasi fase).
- Menghasilkan rekomendasi untuk tanaman **PADI** pada 4 fase: `PERSIAPAN_LAHAN`, `VEGETATIF`, `GENERATIF`, dan `PASCA_PANEN` (khusus `PASCA_PANEN`, sertakan saran `palawija_rotation`; pada fase lain bernilai `null`).

### 5. Rule Safety & Interlock Validator
Backend memvalidasi setiap perintah pada `POST /api/command` sebelum diteruskan ke MQTT:
- **Interlock:** Pompa Inflow dan Pompa Outflow **TIDAK BOLEH** aktif bersamaan. Jika perintah menyalakan Inflow masuk saat Outflow ON, matikan Outflow terlebih dahulu atau tolak sesuai aturan.
- **Lockout saat FAULT:** Jika `state == "FAULT"` (mis. sensor HC-SR04 timeout atau runtime > 15 menit), tolak perintah penyalaan pompa hingga `reset_fault` dijalankan.
- **Batas Aman Level:** Tolak penyalaan `pump_in` jika `level_cm >= 10.0` cm dan tolak `pump_out` jika `level_cm <= -5.0` cm.
- **Auto-Cutoff Timer:** Menyimpan waktu aktivasi manual; jika melebihi `manual_timeout_seconds` (default 30 detik), otomatis matikan pompa dan kembalikan mode ke `AUTO`.

### 6. WebSocket Broadcast Manager (`/ws`)
- Mengelola koneksi aktif pada rute `/ws`.
- Mengirimkan frame JSON `TelemetryPayload` secara *push* setiap 5 detik atau saat terjadi perubahan status/perintah.

### 7. REST API Controller
Menyediakan seluruh endpoint `/api/*` yang dikonsumsi `src/api/realClient.ts`.

---

## 5. Rincian Endpoint REST API & WebSocket

Semua endpoint HTTP diawali dengan prefix `/api`.

### 1. `POST /api/auth/login` *(Baru)*
Autentikasi sederhana untuk membuka kontrol manual pompa dan perubahan pengaturan.
- **Request Body:**
```json
{
  "password": "<password_kontrol>"
}
```
- **Respon Sukses (`200 OK`):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expires_in_seconds": 3600
}
```
- **Respon Gagal (`401 Unauthorized`):**
```json
{
  "detail": "Password kontrol salah."
}
```

---

### 2. `GET /api/latest` & `WebSocket /ws`
Mengambil snapshot telemetri terbaru (REST) atau stream realtime setiap 5 detik (WebSocket).
- **Respon Sukses (`200 OK`) / Frame WebSocket:**
```json
{
  "level_cm": 4.2,
  "soil_pct": 38.0,
  "rain": false,
  "forecast_rain": true,
  "temp_c": 29.4,
  "rh_pct": 71,
  "pump_in": false,
  "pump_out": false,
  "mode": "AUTO",
  "fault": null,
  "state": "IDLE",
  "reason": "ditunda: prakiraan hujan 78%",
  "timestamp": "2026-12-03T14:30:05+07:00",
  "rssi": -63,
  "device_status": "ONLINE",
  "last_online_at": "2026-12-03T14:30:05+07:00",
  "rain_ao_pct": 14,
  "manual_remaining_s": 0,
  "pump_runtime_s": 0,
  "sensor_timestamps": {
    "hc_sr04": "2026-12-03T14:30:05+07:00",
    "soil_moisture": "2026-12-03T14:30:05+07:00",
    "raindrop": "2026-12-03T14:30:05+07:00",
    "dht11": "2026-12-03T14:30:05+07:00"
  },
  "raw": {
    "soil_adc": 18150,
    "rain_ao_pct": 14,
    "ultrasonic_distance_cm": 15.8,
    "flow_lpm": 1.2
  }
}
```
> **Catatan:** `level_cm` dapat bernilai negatif (misal `-2.4`) ketika muka air berada di bawah permukaan tanah. Saat `device_status == "OFFLINE"`, `last_online_at` menampilkan waktu data terakhir.

---

### 3. `GET /api/history`
Mengambil riwayat data sensor untuk halaman **Histori** (`/history`).
- **Query Parameter:**
  - `range`: `"1h" | "6h" | "24h" | "7d"` (default: `"24h"`)
- **Respon Sukses (`200 OK`):**
```json
{
  "range": "24h",
  "from": "2026-12-02T14:30:00+07:00",
  "to": "2026-12-03T14:30:00+07:00",
  "points": [
    {
      "id": "hist-1",
      "timestamp": "2026-12-03T10:00:00+07:00",
      "level_cm": -1.4,
      "soil_pct": 33.2,
      "rain": false,
      "temp_c": 30.1,
      "rh_pct": 66,
      "pump_in": true,
      "pump_out": false,
      "offline": false,
      "state": "FILLING",
      "reason": "Pengisian otomatis AWD"
    },
    {
      "id": "hist-2",
      "timestamp": "2026-12-03T10:30:00+07:00",
      "level_cm": null,
      "soil_pct": null,
      "rain": null,
      "temp_c": null,
      "rh_pct": null,
      "pump_in": false,
      "pump_out": false,
      "offline": true,
      "state": "IDLE",
      "reason": "Perangkat offline"
    }
  ]
}
```
> Titik dengan `offline: true` menggunakan nilai `null` agar grafik Recharts di frontend tidak menyambung garis palsu.

---

### 4. `POST /api/command`
Mengirimkan perintah pengoperasian pompa atau perubahan mode ke mikrokontroler melalui MQTT.
- **Header Wajib:** `Authorization: Bearer <token>`
- **Request Body (JSON):**
```json
{
  "action": "pump_in",
  "value": true,
  "timestamp": "2026-12-03T14:31:00+07:00"
}
```
*Pilihan `action`:* `"pump_in" | "pump_out" | "mode_auto" | "mode_manual" | "emergency_stop" | "reset_fault"`
- **Respon Diterima (`200 OK`):**
```json
{
  "accepted": true,
  "status": "acknowledged",
  "message": "diterima: pompa isi dinyalakan (timeout 30 detik)",
  "action": "pump_in",
  "value": true,
  "state": "MANUAL"
}
```
- **Respon Ditolak (`200 OK` / `409 Conflict` / `400 Bad Request`):**
```json
{
  "accepted": false,
  "status": "rejected",
  "message": "ditolak: level sudah maksimum",
  "action": "pump_in",
  "value": true,
  "state": "IDLE"
}
```

---

### 5. `GET /api/events`
Mengambil riwayat log kejadian sistem untuk halaman **Log** (`/logs`).
- **Query Parameter:**
  - `type` *(opsional)*: `"RAIN_DETECTED" | "PUMP_DEFERRED" | "AUTO_CUT" | "FAULT" | "SENSOR_ERROR" | "MANUAL_CMD" | "PUMP_AUTO"`
  - `limit` *(opsional, default: 50)*
- **Respon Sukses (`200 OK`):**
```json
[
  {
    "id": "evt-1",
    "timestamp": "2026-12-03T14:25:00+07:00",
    "type": "PUMP_DEFERRED",
    "message": "Pompa ditunda — prakiraan hujan 78% pukul 15:00 WIB",
    "source": "DECISION_ENGINE"
  }
]
```

---

### 6. `GET /api/weather` & `POST /api/weather/refresh`
Mengambil data prakiraan cuaca 6 jam & 24 jam serta memaksa fetch ulang ke BMKG/Open-Meteo (timeout 5 detik).
- **Respon Sukses (`200 OK`):**
```json
{
  "provider": "BMKG",
  "rain_3h": true,
  "prob": 78,
  "tp_mm": 3.4,
  "age_min": 12,
  "is_stale": false,
  "sensor_mode": false,
  "fetched_at": "2026-12-03T14:18:00+07:00",
  "location_label": "Desa Duriwetan, Kecamatan Maduran, Kabupaten Lamongan",
  "adm4": "35.24.10.2001",
  "slots_6h": [
    {
      "slot_time": "2026-12-03T15:00:00+07:00",
      "hour_label": "15:00",
      "temp_c": 30.2,
      "tp_mm": 3.4,
      "prob_pct": 78,
      "desc_id": "Hujan Sedang",
      "icon": "rain"
    }
  ],
  "slots_24h": [],
  "error_message": null
}
```
*Nilai `icon` yang valid:* `"sun" | "partly-cloudy" | "cloud" | "rain" | "storm" | "moon"`.

---

### 7. `GET /api/weather/evaluation` *(Baru)*
Mengambil evaluasi akurasi prakiraan cuaca terhadap sensor hujan lokal untuk halaman **Evaluasi Cuaca** (`/evaluation`).
- **Query Parameter:** `range` (`"1h" | "6h" | "24h" | "7d"`, default `"7d"`)
- **Respon Sukses (`200 OK`):**
```json
{
  "window_label": "7 hari terakhir",
  "from": "2026-11-26T14:30:00+07:00",
  "to": "2026-12-03T14:30:00+07:00",
  "total_samples": 24,
  "tp": 8,
  "fp": 4,
  "tn": 8,
  "fn": 4,
  "precision": 66.7,
  "recall": 66.7,
  "note": "Sampel kecil, bukan klaim akurasi statistik jangka panjang.",
  "rows": [
    {
      "id": "eval-0",
      "slot_time": "2026-12-03T12:00:00+07:00",
      "provider": "BMKG",
      "forecast_rain": true,
      "prob_pct": 82,
      "tp_mm": 3.2,
      "sensor_rain": true,
      "outcome": "TP"
    }
  ]
}
```

---

### 8. `GET /api/advice` *(Baru)*
Mengambil saran tanam PADI 14 hari berdasarkan riwayat sensor & tren cuaca.
- **Query Parameter:** `phase` *(opsional)*: `"PERSIAPAN_LAHAN" | "VEGETATIF" | "GENERATIF" | "PASCA_PANEN"`
- **Respon Sukses (`200 OK`):**
```json
{
  "label": "Saran",
  "crop": "PADI",
  "phase": "PASCA_PANEN",
  "phase_label": "Pasca Panen",
  "planting_time_advice": "Lahan memasuki masa jeda pasca panen...",
  "water_strategy": "Hentikan penggenangan aktif sementara...",
  "palawija_rotation": "Rotasi palawija (jagung atau kacang hijau) dapat dipertimbangkan pada fase pasca panen ini...",
  "short_reason": "Rata-rata level air 14 hari 1.8 cm dengan kelembapan tanah 36% dan 3 hari hujan ringan.",
  "data_source": "Riwayat sensor 14 hari (SQLite) & tren BMKG",
  "trend_days": 14,
  "avg_soil_pct": 36.2,
  "avg_level_cm": 1.8,
  "rain_days": 3,
  "disclaimer": "Saran umum, bukan pengganti penyuluh pertanian."
}
```
> Field `palawija_rotation` bernilai `null` pada seluruh fase selain `"PASCA_PANEN"`.

---

### 9. `GET /api/settings` & `PUT /api/settings`
Mengambil dan memperbarui ambang batas AWD serta kalibrasi sensor (menggantikan `/api/config`). `PUT` mendukung header opsional `Authorization: Bearer <token>`.
- **Request / Response (`200 OK`):**
```json
{
  "thresholds": {
    "fill_on_cm": 3.0,
    "fill_off_cm": 5.0,
    "drain_on_cm": 8.0,
    "drain_off_cm": 3.0,
    "soil_dry_pct": 35,
    "max_runtime_minutes": 15,
    "manual_timeout_seconds": 30
  },
  "calibration": {
    "soil_dry": 24000,
    "soil_wet": 11000,
    "offset_dasar": 20.0,
    "rain_threshold": 40,
    "flow_lpm": 1.2
  }
}
```

---

## 6. Struktur Folder Project Backend

Folder `backend/` berada sejajar dengan folder `Frontend/` di root repository (`d:\Demetra\`):

```text
Demetra/
├── Frontend/                   <-- Project React + Vite (sudah ada)
└── backend/                    <-- Project FastAPI
    ├── app/
    │   ├── __init__.py
    │   ├── main.py             <-- Entry point FastAPI, CORS, lifespan
    │   ├── config.py           <-- Settings (.env: port, MQTT, CONTROL_PASSWORD, JWT_SECRET)
    │   ├── database.py         <-- Engine SQLite & AsyncSessionLocal
    │   ├── models.py           <-- Tabel SQLAlchemy (telemetry, events, weather_*, system_config)
    │   ├── schemas.py          <-- Schema Pydantic v2 sesuai KONTRAK-API.md
    │   ├── services/
    │   │   ├── auth_service.py    <-- Verifikasi password & pembuatan token Bearer
    │   │   ├── mqtt_client.py     <-- Paho-MQTT subscriber & publisher
    │   │   ├── weather_sync.py    <-- Fetcher BMKG & Open-Meteo + evaluasi akurasi
    │   │   ├── advice_engine.py   <-- Analisis tren 14 hari & saran tanam PADI
    │   │   ├── safety_validator.py<-- Validasi interlock, batas level, timeout manual
    │   │   └── websocket_mgr.py   <-- Pengelola koneksi WebSocket /ws
    │   └── routers/
    │       ├── auth.py         <-- POST /api/auth/login
    │       ├── telemetry.py    <-- GET /api/latest, GET /api/history, WS /ws
    │       ├── command.py      <-- POST /api/command
    │       ├── events.py       <-- GET /api/events
    │       ├── weather.py      <-- GET /api/weather, POST /api/weather/refresh, GET /api/weather/evaluation
    │       ├── advice.py       <-- GET /api/advice
    │       └── settings.py     <-- GET /api/settings, PUT /api/settings
    ├── awd.db                  <-- File basis data SQLite (dibuat otomatis)
    ├── requirements.txt        <-- Daftar pustaka Python
    └── run.py                  <-- Script runner (uvicorn app.main:app)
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
pyjwt>=2.8.0
```

### B. `app/services/weather_sync.py` (Fetcher BMKG & Open-Meteo)
```python
import httpx
from datetime import datetime, timezone, timedelta

WIB = timezone(timedelta(hours=7))
BMKG_URL = "https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=35.24.10.2001"
OPEN_METEO_URL = (
    "https://api.open-meteo.com/v1/forecast"
    "?latitude=-7.112&longitude=112.415"
    "&hourly=precipitation_probability,precipitation"
    "&timezone=Asia/Jakarta"
)

async def fetch_weather_fusion():
    """
    Mengambil data BMKG (utama) dan Open-Meteo (cadangan) dengan timeout 5 detik,
    menghitung hujan 3 jam ke depan, dan mengembalikan hasil sesuai kontrak WeatherForecast.
    """
    now_iso = datetime.now(WIB).isoformat(timespec="seconds")

    async with httpx.AsyncClient(timeout=5.0) as client:
        # 1. Coba BMKG (Utama)
        try:
            res = await client.get(BMKG_URL)
            if res.status_code == 200:
                data = res.json()
                cuaca_slots = data.get("data", [{}])[0].get("cuaca", [[]])[0]
                will_rain = False
                tp_total = 0.0

                # Cek 1-2 slot pertama (rentang 3-6 jam ke depan)
                for slot in cuaca_slots[:2]:
                    tp = float(slot.get("tp", 0.0))
                    tp_total += tp
                    if tp >= 1.0:
                        will_rain = True

                return {
                    "provider": "BMKG",
                    "rain_3h": will_rain,
                    "prob": 80 if will_rain else 15,
                    "tp_mm": round(tp_total, 1),
                    "age_min": 0,
                    "is_stale": False,
                    "sensor_mode": False,
                    "fetched_at": now_iso,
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
                    "prob": max_prob,
                    "tp_mm": None,
                    "age_min": 0,
                    "is_stale": False,
                    "sensor_mode": False,
                    "fetched_at": now_iso,
                }
        except Exception as e:
            print(f"[Weather] Gagal fetch Open-Meteo: {e}")

    # 3. Bila keduanya gagal, masuk ke Mode Sensor (sensor lokal saja)
    return {
        "provider": "NONE",
        "rain_3h": False,
        "prob": None,
        "tp_mm": None,
        "age_min": 999,
        "is_stale": True,
        "sensor_mode": True,
        "fetched_at": now_iso,
    }
```

### C. `app/services/mqtt_client.py` (Koneksi MQTT ke ESP8266)
```python
import json
import paho.mqtt.client as mqtt

MQTT_BROKER = "localhost"
MQTT_PORT = 1883
TOPIC_TELEMETRY = "sawah/cihea/telemetry"
TOPIC_STATUS = "sawah/cihea/status"
TOPIC_CMD = "sawah/cihea/cmd"
TOPIC_FORECAST = "sawah/cihea/forecast"

class MQTTService:
    def __init__(self, on_telemetry_received, on_status_received):
        self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
        self.on_telemetry_received = on_telemetry_received
        self.on_status_received = on_status_received

    def start(self):
        self.client.on_connect = self._on_connect
        self.client.on_message = self._on_message
        self.client.connect_async(MQTT_BROKER, MQTT_PORT, 60)
        self.client.loop_start()

    def _on_connect(self, client, userdata, flags, rc, properties=None):
        print(f"[MQTT] Terhubung ke broker dengan kode {rc}")
        client.subscribe(TOPIC_TELEMETRY)
        client.subscribe(TOPIC_STATUS)

    def _on_message(self, client, userdata, msg):
        raw_text = msg.payload.decode()
        if msg.topic == TOPIC_STATUS:
            self.on_status_received(raw_text)
            return
        try:
            payload = json.loads(raw_text)
            self.on_telemetry_received(payload)
        except Exception as e:
            print(f"[MQTT] Gagal parse payload: {e}")

    def send_command(self, action: str, value: bool):
        payload = json.dumps({"action": action, "value": value})
        self.client.publish(TOPIC_CMD, payload, qos=1)

    def send_weather_forecast(self, forecast_data: dict):
        # Retained message agar ESP8266 langsung mengetahui status saat boot
        payload = json.dumps(forecast_data)
        self.client.publish(TOPIC_FORECAST, payload, qos=1, retain=True)
```

---

## 8. Ringkasan Checklist Kebutuhan Backend

Sebelum mengintegrasikan backend dengan frontend (`VITE_USE_MOCK=false`) dan ESP8266, pastikan poin berikut terpenuhi:
- [x] Database SQLite memiliki 5 tabel (`telemetry`, `events`, `weather_forecast`, `weather_state`, `system_config`) yang mendukung nilai `level_cm` negatif dan field `state`, `reason`, `device_status`, `raw`.
- [x] Autentikasi `POST /api/auth/login` aktif dan `POST /api/command` memvalidasi header `Authorization: Bearer <token>`.
- [x] CORS diaktifkan pada FastAPI untuk origin frontend (`http://localhost:5173`, `http://localhost:3000`, atau `["*"]` saat development).
- [x] MQTT Client terhubung dan subscribe ke `sawah/<id>/telemetry` dan `sawah/<id>/status` (LWT).
- [x] Payload telemetri dari ESP8266 disimpan ke SQLite dan di-broadcast ke WebSocket `/ws` sesuai schema `TelemetryPayload`.
- [x] Background task berjalan tiap 30 menit (timeout 5 detik) untuk fetch cuaca BMKG Lamongan (`35.24.10.2001`) dengan fallback Open-Meteo (`-7.112, 112.415`).
- [x] Hasil fusi cuaca dikirim ke MQTT retained topic `sawah/<id>/forecast`.
- [x] Endpoint baru tersedia: `GET /api/settings`, `PUT /api/settings`, `GET /api/weather/evaluation`, dan `GET /api/advice`.
- [x] Validasi safety interlock aktif: Pompa Inflow & Outflow dilarang menyala bersamaan, lockout saat `FAULT`, batas level aman `-5.0` s/d `10.0` cm, dan auto-cutoff manual 30 detik.
- [x] Tidak ada komponen fiktif di luar spesifikasi hardware.
