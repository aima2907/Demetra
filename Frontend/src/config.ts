/**
 * Single Source of Truth untuk seluruh konstanta aplikasi Demetra (AWD Sawah).
 * Mengacu pada SPESIFIKASI-AWD-LENGKAP.md (§9, §10, §11, §12, §13, §13.1).
 * Tidak ada angka konstanta hard-coded di komponen UI.
 */

export const APP_META = {
  NAME: 'DEMETRA',
  SUBTITLE: 'Smart Irrigation Sawah Demetra (Miniatur)',
  DEVICE_ID: 'sawah01',
  TIMEZONE: 'Asia/Jakarta',
  TIMEZONE_LABEL: 'WIB',
} as const;

export const ENV_CONFIG = {
  USE_MOCK: String(import.meta.env.VITE_USE_MOCK ?? 'true').toLowerCase() !== 'false',
  API_BASE_URL: import.meta.env.VITE_API_URL || '',
  WS_URL: import.meta.env.VITE_WS_URL || '',
  CONTROL_PASSWORD: import.meta.env.VITE_CONTROL_PASSWORD || '',
} as const;

export const AWD_THRESHOLDS = {
  FILL_ON_CM: 3.0,            // Pompa isi ON saat level < 3 cm (§9)
  FILL_OFF_CM: 5.0,           // Pompa isi OFF / target genangan 5 cm (§9)
  DRAIN_ON_CM: 8.0,           // Pompa buang ON saat level >= 8 cm (§9)
  DRAIN_OFF_CM: 3.0,          // Pompa buang OFF saat level <= 3 cm (§9)
  SOIL_DRY_PCT: 35,           // Tanah kering jika < 35% (§9)
  SOIL_WET_HIGH_PCT: 70,      // Tanah sangat lembap (indikator tampilan)
  RAIN_AO_THRESHOLD_PCT: 40,  // Hujan jika AO > 40% skala (§9)
  FORECAST_PROB_PCT: 60,      // Prakiraan hujan jika prob >= 60% (§9 / §13.1)
  FORECAST_TP_MM: 1.0,        // Prakiraan hujan jika tp >= 1 mm (§9 / §13.1)
  FORECAST_WINDOW_HOURS: 3,   // Jendela evaluasi prakiraan 3 jam ke depan
} as const;

export const SYSTEM_LIMITS = {
  MIN_ON_SECONDS: 10,             // Minimum waktu pompa ON (§9)
  MIN_OFF_SECONDS: 30,            // Minimum waktu pompa OFF (§9)
  MIN_ON_MS: 10000,               // min_on_ms (§5)
  MIN_OFF_MS: 30000,              // min_off_ms (§5)
  MAX_RUNTIME_MINUTES: 15,        // Batas runtime pompa 15 menit (§9)
  MAX_RUNTIME_SECONDS: 15 * 60,   // 900 detik
  MAX_RUNTIME_MS: 900000,         // max_runtime_ms (§5)
  MANUAL_TIMEOUT_SECONDS: 30,     // Timeout kontrol manual 30 detik (§13)
  TELEMETRY_STALE_SECONDS: 30,    // Telemetry > 30 detik diberi badge device hilang (§7)
  FORECAST_STALE_MINUTES: 120,    // Kedaluwarsa prakiraan 2 jam / 120 menit (§9 / §13.1)
  ULTRASONIC_VALID_MIN_CM: 2.0,   // Batas pembacaan fisik sensor HC-SR04 (§9)
  ULTRASONIC_VALID_MAX_CM: 200.0, // Batas atas pembacaan fisik sensor HC-SR04 (§9)
  TUBE_VISUAL_MIN_CM: -5.0,       // Skala bawah visualisasi tabung ukur AWD (bisa negatif)
  TUBE_VISUAL_MAX_CM: 10.0,       // Skala atas visualisasi tabung ukur AWD
  HISTORY_LEVEL_MIN_CM: -6.0,     // Batas sumbu Y bawah grafik level air (mendukung negatif)
  HISTORY_LEVEL_MAX_CM: 11.0,     // Batas sumbu Y atas grafik level air
  MAX_SAFE_LEVEL_CM: 10.0,        // Batas maksimum pengisian manual di bak miniatur
  MIN_SAFE_LEVEL_CM: -5.0,        // Batas minimum pembuangan manual di tabung AWD
  VALIDATION_MIN_RUNTIME_MIN: 1,
  VALIDATION_MAX_RUNTIME_MIN: 60,
} as const;

export const TIMING_CONFIG = {
  MOCK_TELEMETRY_INTERVAL_MS: 5000, // Update realtime tiap 5 detik (§12)
  API_TIMEOUT_MS: 5000,             // Timeout request API 5 detik (§13.1)
  WS_RECONNECT_BASE_MS: 1000,       // Backoff awal WebSocket 1 detik
  WS_RECONNECT_MAX_MS: 30000,       // Backoff maksimal WebSocket 30 detik
  WS_MAX_RECONNECT_ATTEMPTS: 10,
} as const;

export const DEFAULT_CALIBRATION = {
  soil_dry: 24000,     // ADC udara kering (§11)
  soil_wet: 11000,     // ADC tanah jenuh (§11)
  offset_dasar: 20.0,  // Jarak sensor ke dasar bak/tabung (cm) (§11)
  rain_threshold: 40,  // Ambang skala % AO sensor hujan (§9 & §11)
  flow_lpm: 1.2,       // Debit pompa 12V 3W (L/menit) (§3 & §11)
} as const;

export const DEFAULT_SETTINGS = {
  thresholds: {
    target_cm: 5.0,
    fill_on_cm: AWD_THRESHOLDS.FILL_ON_CM,
    fill_off_cm: AWD_THRESHOLDS.FILL_OFF_CM,
    drain_on_cm: AWD_THRESHOLDS.DRAIN_ON_CM,
    drain_off_cm: AWD_THRESHOLDS.DRAIN_OFF_CM,
    soil_dry_pct: AWD_THRESHOLDS.SOIL_DRY_PCT,
    max_runtime_minutes: SYSTEM_LIMITS.MAX_RUNTIME_MINUTES,
    manual_timeout_seconds: SYSTEM_LIMITS.MANUAL_TIMEOUT_SECONDS,
    min_on_ms: SYSTEM_LIMITS.MIN_ON_MS,
    min_off_ms: SYSTEM_LIMITS.MIN_OFF_MS,
    max_runtime_ms: SYSTEM_LIMITS.MAX_RUNTIME_MS,
  },
  calibration: {
    ...DEFAULT_CALIBRATION,
    pending_device_sync: false,
  },
};

export const HISTORY_RANGES = [
  { id: '1h', label: '1 Jam', hours: 1 },
  { id: '6h', label: '6 Jam', hours: 6 },
  { id: '24h', label: '24 Jam', hours: 24 },
  { id: '7d', label: '7 Hari', hours: 24 * 7 },
] as const;

export const DEMO_SCENARIOS = [
  {
    id: 's1_auto_fill',
    number: 1,
    label: 'Skenario 1: Tanah kering & air < 3 cm',
    description: 'Level awal 2.2 cm (lalu bisa diuji negatif), tanah 30%, tidak hujan -> Pompa isi ON hingga 5 cm lalu OFF (IDLE -> FILLING -> IDLE).',
    badgeVariant: 'info',
  },
  {
    id: 's2_rain_sensor',
    number: 2,
    label: 'Skenario 2: Tanah kering + sensor hujan basah',
    description: 'Tanah 28% & level 2.0 cm, tetapi sensor hujan mendeteksi hujan -> Pompa isi OFF, alasan "ditunda: hujan".',
    badgeVariant: 'warning',
  },
  {
    id: 's3_overflow_drain',
    number: 3,
    label: 'Skenario 3: Genangan berlebih (>= 8 cm)',
    description: 'Air naik ke 8.4 cm -> Pompa buang ON otomatis hingga turun ke <= 3 cm lalu OFF (IDLE -> DRAINING -> IDLE).',
    badgeVariant: 'warning',
  },
  {
    id: 's4_ultrasonic_fault',
    number: 4,
    label: 'Skenario 4: Sensor ultrasonik ditutup (FAULT)',
    description: 'HC-SR04 timeout / di luar rentang 2–200 cm -> Semua pompa OFF, state FAULT.',
    badgeVariant: 'danger',
  },
  {
    id: 's5_device_offline',
    number: 5,
    label: 'Skenario 5: WiFi terputus (Perangkat OFFLINE)',
    description: 'LWT status menjadi OFFLINE -> Kartu sensor redup menampilkan waktu data terakhir.',
    badgeVariant: 'neutral',
  },
  {
    id: 's6_forecast_rain',
    number: 6,
    label: 'Skenario 6: Tanah kering, prakiraan hujan 3 jam',
    description: 'Sensor hujan kering, tetapi BMKG/Open-Meteo memprediksi hujan 78% -> Pompa isi OFF, alasan "ditunda: prakiraan hujan 78%".',
    badgeVariant: 'warning',
  },
  {
    id: 'below_ground',
    number: 7,
    label: 'Ekstra: Level air negatif (di bawah tanah)',
    description: 'Menampilkan pembacaan level -2.4 cm di dalam tabung ukur AWD (di bawah permukaan tanah).',
    badgeVariant: 'info',
  },
  {
    id: 'weather_stale',
    number: 8,
    label: 'Ekstra: Prakiraan kedaluwarsa (> 2 jam)',
    description: 'Usia data prakiraan 145 menit -> Badge kuning "prakiraan kedaluwarsa", diabaikan dalam logika.',
    badgeVariant: 'warning',
  },
  {
    id: 'weather_sensor_mode',
    number: 9,
    label: 'Ekstra: Dua penyedia cuaca gagal (Mode Sensor)',
    description: 'BMKG & Open-Meteo gagal -> Badge "mode sensor", hanya mengandalkan sensor lokal.',
    badgeVariant: 'neutral',
  },
  {
    id: 'runtime_fault',
    number: 10,
    label: 'Ekstra: Runtime pompa > 15 menit (FAULT)',
    description: 'Auto-cut fail-safe saat pompa berjalan melebihi 15 menit.',
    badgeVariant: 'danger',
  },
] as const;

export const WEATHER_LOCATION = {
  province: 'Jawa Timur',
  regency: 'Kabupaten Lamongan',
  district: 'Kecamatan Sukodadi',
  village: 'Desa Sukodadi',
  adm4: '35.24.17.2007',
  latitude: -7.0949704442,
  longitude: 112.3256856785,
} as const;
