# Frontend Smart Irrigation Sawah AWD (Alternate Wetting and Drying)

Aplikasi web dashboard monitoring dan pengendalian otomatisasi irigasi sawah presisi berbasis metode **Alternate Wetting and Drying (AWD)** menggunakan React.js, Vite, Tailwind CSS, Recharts, dan Lucide React.

Didesain sesuai dokumen spesifikasi utama: `SPESIFIKASI-AWD-LENGKAP (1).md`.

---

## 🌾 Gambaran Sistem & Hardware

Miniatur petak sawah AWD dengan hardware terstandarisasi:
- **Mikrokontroler:** ESP8266 NodeMCU (LoLin v3 / Amica)
- **Sensor Ketinggian Air:** HC-SR04 (Trig: D7 / GPIO13, Echo: D6 / GPIO12 via divider tegangan 1k/1.8k)
- **Sensor Kelembapan Tanah:** Capacitive Soil Moisture Sensor v1.2 (ADS1115 Channel A0)
- **Sensor Deteksi Hujan:** Raindrop Sensor LM393 (ADS1115 Channel A2 via divider 10k/15k)
- **Sensor Lingkungan:** DHT11 (Data: D5 / GPIO14 + Pull-up 10k)
- **ADC:** ADS1115 16-bit I2C (SCL: D1 / GPIO5, SDA: D2 / GPIO4)
- **Aktuator:** 2 Pompa DC 12V 3W (Pompa Inflow & Pompa Outflow)
- **Driver:** Relay Module 2-Channel Aktif LOW (IN1: D4 / GPIO2, IN2: D3 / GPIO0)
- **Regulator:** LM2596 DC-DC Buck Converter (12V &rarr; 5V)

---

## 🚀 Fitur & Halaman Dashboard

1. **Overview (`/`):**
   - Header status koneksi ESP8266, MQTT Broker, Backend FastAPI, dan waktu pembaruan.
   - 5 Kartu sensor: Ketinggian Air (cm), Kelembapan Tanah (%), Status Hujan, Suhu (°C), Kelembapan Udara (%).
   - Visualisasi tabung vertikal ketinggian air AWD dengan penanda batas 3 cm, 5 cm, dan 8 cm.
   - Status otomatisasi sistem (AUTO, MANUAL, FAULT).
   - Monitoring status dan aktivitas Pompa Inflow & Pompa Outflow.
   - Kartu keputusan sistem dinamis berdasarkan aturan logika AWD aktual.

2. **Monitoring Sensor (`/monitoring`):**
   - Rincian 4 sensor fisik (HC-SR04, Soil Moisture, Raindrop, DHT11) beserta pinout, status NORMAL/ERROR/DISCONNECTED, dan waktu pembacaan terakhir.
   - Grafik interaktif Recharts untuk fluktuasi ketinggian air dan kelembapan tanah.
   - Indikator peringatan otomatis jika sensor mengalami kesalahan atau timeout.

3. **Kontrol Pompa (`/pump-control`):**
   - Kendali manual Pompa Inflow & Pompa Outflow dengan dialog konfirmasi keselamatan.
   - Batas pengaman manual maksimal 30 detik (auto-cutoff countdown timer) sebelum kembali ke mode AUTO.
   - Software Interlock: Pompa Inflow dan Outflow tidak dapat aktif secara bersamaan.
   - Proteksi fail-safe (kedua pompa terkunci OFF saat kondisi FAULT).
   - Tombol Stop Darurat (Emergency Stop).

4. **Monitoring Cuaca (`/weather`):**
   - Integrasi prakiraan cuaca BMKG (Utama) dan Open-Meteo (Cadangan) untuk wilayah Lamongan (adm4: 35.24.10.2001).
   - Analisis jendela 3 jam ke depan (peluang & volume curah hujan) yang memengaruhi keputusan penundaan pengairan AWD.
   - Deteksi otomatis data kedaluwarsa (> 2 jam) dengan peringatan visual.
   - Jadwal prakiraan cuaca per 3 jam selama 24 jam.
   - Tombol sinkronisasi manual cuaca.

5. **History (`/history`):**
   - Grafik tren historis ketinggian air dan kelembapan tanah dengan garis referensi ambang AWD.
   - Filter rentang waktu: 1 Jam, 24 Jam, 7 Hari, dan Semua Data.
   - Tabel riwayat telemetri dengan pencarian instan dan penomoran halaman (pagination).
   - Tombol ekspor data ke file CSV.

6. **Logs (`/logs`):**
   - Pencatatan seluruh kejadian sistem: Pompa ON/OFF, hujan terdeteksi, penundaan cuaca, sensor error, watchdog timeout, pergantian mode.
   - Badge warna berbasis kategori: SUKSES, PERINGATAN, BAHAYA / FAULT, dan INFO.
   - Filter kategori dan pencarian log.

7. **Pengaturan (`/settings`):**
   - Konfigurasi parameter AWD: ambang bawah (default 3 cm), target genangan (default 5 cm), batas luap (default 8 cm), ambang tanah kering (default 35%), durasi timeout manual (default 30s).
   - Kalibrasi sensor (offset tabung HC-SR04, ADC tanah kering & basah).
   - Informasi perangkat keras ESP8266, pin mapping sesuai skematik, dan topik MQTT.
   - **Mode Simulasi Interaktif & Preset Pengujian:**
     - Preset 1: Siklus Normal AWD
     - Preset 2: Pemicu Pengisian (FILL)
     - Preset 3: Pengisian Ditunda Hujan
     - Preset 4: Luapan Air (DRAIN)
     - Preset 5: Skenario FAULT / Fail-Safe
     - Preset 6: Cuaca Kedaluwarsa

---

## 🛠️ Menjalankan Proyek

### 1. Menjalankan Server Development:
```bash
npm run dev
```
Akses di browser: `http://localhost:3000/`

### 2. Membangun Bundle Produksi:
```bash
npm run build
```

---

## 🔗 Integrasi Backend FastAPI

Endpoint yang telah dipersiapkan pada `src/services/api.js`:
- `GET /api/latest` — Snapshot telemetri terkini
- `GET /api/history?from=&to=` — Data riwayat untuk grafik dan tabel
- `POST /api/command` — Perintah kendali pompa & mode ke MQTT `sawah/<id>/cmd`
- `GET /api/events` — Log kejadian sistem
- `GET /api/weather` — Prakiraan cuaca BMKG & Open-Meteo
- `POST /api/weather/refresh` — Paksa refresh data BMKG
- `WebSocket /ws` — Pembaruan telemetri real-time

