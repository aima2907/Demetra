# Kontrak API Frontend Demetra (Smart Irrigation AWD)

Dokumen ini mendefinisikan seluruh endpoint REST dan WebSocket yang dikonsumsi oleh frontend React/Vite (`src/api/realClient.ts` dan `src/hooks/useWebSocket.ts`), mengacu pada [SPESIFIKASI-AWD-LENGKAP.md](../SPESIFIKASI-AWD-LENGKAP.md) (§12, §13, §13.1).

Seluruh timestamp menggunakan ISO-8601 zona waktu WIB (`+07:00`, `Asia/Jakarta`).

---

## 1. Ringkasan Endpoint

| Method & Path | Autentikasi | Fungsi |
|---|---|---|
| `POST /api/auth/login` | Tidak | Login kontrol pompa (mengembalikan token sesi) |
| `GET /api/latest` | Tidak | Snapshot telemetri terakhir |
| `WS /ws` | Tidak | Stream telemetri realtime setiap 5 detik / perubahan status |
| `POST /api/command` | `Authorization: Bearer <token>` | Kirim perintah pompa/mode/reset fault ke MQTT `sawah/<id>/cmd` |
| `GET /api/history?range=` | Tidak | Data riwayat grafik (`1h`, `6h`, `24h`, `7d`) |
| `GET /api/events?type=&limit=` | Tidak | Log kejadian sistem |
| `GET /api/weather` | Tidak | Prakiraan cuaca 6 jam & 24 jam + status penyedia |
| `POST /api/weather/refresh` | Tidak | Paksa ambil ulang prakiraan BMKG / Open-Meteo (timeout 5 detik) |
| `GET /api/settings` | Tidak | Ambil ambang AWD & kalibrasi sensor |
| `PUT /api/settings` | Opsional `Bearer <token>` | Simpan ambang AWD & kalibrasi sensor |
| `GET /api/weather/evaluation?range=` | Tidak | Evaluasi TP/FP/TN/FN, precision, recall |
| `GET /api/advice` | Tidak | Saran tanam PADI 14 hari (+ rotasi palawija pada fase pasca panen) |

---

## 2. Daftar Field Usulan Baru (Belum Ada di §12/§13)

Field berikut **USULAN: perlu ditambah di backend** agar dashboard dapat menampilkan status mesin, alasan keputusan, kualitas sinyal, dan waktu pembacaan secara akurat:

| Lokasi | Field Usulan | Tipe | Alasan Kebutuhan di FE |
|---|---|---|---|
| `TelemetryPayload` | `state` | `'IDLE' \| 'FILLING' \| 'DRAINING' \| 'MANUAL' \| 'FAULT'` | Badge state mesin terpisah dari `mode` |
| `TelemetryPayload` | `reason` | `string` | Alasan keputusan terakhir, mis. `"ditunda: prakiraan hujan 78%"` |
| `TelemetryPayload` | `timestamp` | `string` (ISO-8601 WIB) | Waktu pembacaan terakhir tiap kartu & header |
| `TelemetryPayload` | `rssi` | `number` (dBm) | Indikator kekuatan sinyal WiFi ESP8266 |
| `TelemetryPayload` | `device_status` | `'ONLINE' \| 'OFFLINE'` | Status LWT dari topik `sawah/<id>/status` |
| `TelemetryPayload` | `last_online_at` | `string` (ISO-8601 WIB) | Ditampilkan saat perangkat `OFFLINE` |
| `TelemetryPayload` | `rain_ao_pct` | `number` | Skala % AO sensor hujan LM393 (ambang > 40%) |
| `TelemetryPayload` | `manual_remaining_s` | `number` | Sisa detik countdown kontrol manual (30 → 0) |
| `TelemetryPayload` | `pump_runtime_s` | `number` | Durasi pompa aktif untuk watchdog 15 menit |
| `TelemetryPayload` | `sensor_timestamps` | `{ hc_sr04, soil_moisture, raindrop, dht11 }` | Waktu pembacaan terakhir per kartu sensor |
| `TelemetryPayload` | `raw` | `{ soil_adc, rain_ao_pct, ultrasonic_distance_cm, flow_lpm }` | Dipakai tombol `"Ambil nilai sekarang"` di kalibrasi |
| `HistoryPoint` | `state`, `reason`, `offline` | `string / boolean` | Celah grafik offline (`null`) dan label catatan riwayat |
| `EventLogItem` | `timestamp` | `string` (ISO-8601 WIB) | Pengurutan terbaru & tampilan waktu kejadian |
| `CommandResponse` | `state` | `MachineState` | Sinkronisasi badge state langsung setelah perintah |

---

## 3. Detail Bentuk JSON & Contoh

### 3.1 `POST /api/auth/login`
**Request:**
```json
{
  "password": "<password_kontrol>"
}
```
**Response `200 OK`:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expires_in_seconds": 3600
}
```
**Response `401 Unauthorized`:**
```json
{
  "detail": "Password kontrol salah."
}
```

---

### 3.2 `GET /api/latest` dan `WS /ws`
**Response `200 OK` / Frame WebSocket:**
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

Catatan:
- `level_cm` **boleh bernilai negatif** (misal `-2.4`) ketika muka air di tabung ukur berada di bawah permukaan tanah.
- Saat `device_status` bernilai `"OFFLINE"`, sensor dianggap tidak aktif (`last_online_at` menampilkan waktu data terakhir).

---

### 3.3 `POST /api/command`
**Header Wajib:** `Authorization: Bearer <token>`

**Request:**
```json
{
  "action": "pump_in",
  "value": true,
  "timestamp": "2026-12-03T14:31:00+07:00"
}
```
Nilai `action` yang didukung: `"pump_in" | "pump_out" | "mode_auto" | "mode_manual" | "emergency_stop" | "reset_fault"`.

**Response Diterima (`200 OK`):**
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

**Response Ditolak (`200 OK` / `409 Conflict` / `400 Bad Request`):**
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

### 3.4 `GET /api/history?range=1h|6h|24h|7d`
**Response `200 OK`:**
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
Catatan: titik dengan nilai `null` (`offline: true`) sengaja dibiarkan kosong agar grafik tidak menyambung garis palsu.

---

### 3.5 `GET /api/events?type=&limit=`
Nilai `type`: `"RAIN_DETECTED" | "PUMP_DEFERRED" | "AUTO_CUT" | "FAULT" | "SENSOR_ERROR" | "MANUAL_CMD" | "PUMP_AUTO"`.

**Response `200 OK`:**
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

### 3.6 `GET /api/weather` dan `POST /api/weather/refresh`
**Response `200 OK`:**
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

---

### 3.7 `GET /api/settings` dan `PUT /api/settings`
**Request / Response `200 OK`:**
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

### 3.8 `GET /api/weather/evaluation?range=1h|6h|24h|7d`
**Response `200 OK`:**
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

### 3.9 `GET /api/advice`
**Response `200 OK`:**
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
Catatan: field `palawija_rotation` bernilai `null` pada seluruh fase selain `"PASCA_PANEN"`.
