/**
 * Definisi tipe data TypeScript untuk sistem Demetra (Smart Irrigation AWD).
 * Mengacu pada §12 (Firmware/MQTT) dan §13 / §13.1 (Website & Weather API).
 */

export type ControlMode = 'AUTO' | 'MANUAL';

// USULAN: perlu ditambah di backend (pemisahan state mesin dari mode kontrol & fault)
export type MachineState = 'IDLE' | 'FILLING' | 'DRAINING' | 'MANUAL' | 'FAULT';

// USULAN: perlu ditambah di backend (status LWT dari topik sawah/<id>/status)
export type DeviceOnlineStatus = 'ONLINE' | 'OFFLINE';

export type WsConnectionStatus = 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED';

export interface SensorReadTimestamps {
  hc_sr04: string;
  soil_moisture: string;
  raindrop: string;
  dht11: string;
}

export interface RawSensorSnapshot {
  soil_adc: number;
  rain_ao_pct: number;
  ultrasonic_distance_cm: number;
  flow_lpm: number;
}

/**
 * Payload telemetri realtime (§12 + field usulan untuk UI & evaluasi).
 */
export interface TelemetryPayload {
  level_cm: number | null;
  soil_pct: number | null;
  rain: boolean;
  forecast_rain: boolean;
  temp_c: number | null;
  rh_pct: number | null;
  pump_in: boolean;
  pump_out: boolean;
  mode: ControlMode;
  fault: string | null;

  // USULAN: perlu ditambah di backend
  state: MachineState;
  // USULAN: perlu ditambah di backend
  reason: string;
  // USULAN: perlu ditambah di backend
  timestamp: string;
  // USULAN: perlu ditambah di backend
  rssi: number;

  // Tambahan pendukung tampilan & kalibrasi (§11 & LWT §12)
  device_status: DeviceOnlineStatus;
  last_online_at: string;
  rain_ao_pct: number;
  manual_remaining_s: number;
  pump_runtime_s: number;
  sensor_timestamps: SensorReadTimestamps;
  raw?: RawSensorSnapshot;
}

export type HistoryRangeId = '1h' | '6h' | '24h' | '7d';

export interface HistoryPoint {
  id: string;
  timestamp: string;
  level_cm: number | null;
  soil_pct: number | null;
  rain: boolean | null;
  temp_c: number | null;
  rh_pct: number | null;
  pump_in: boolean;
  pump_out: boolean;
  offline?: boolean;
  // USULAN: perlu ditambah di backend
  state?: MachineState;
  // USULAN: perlu ditambah di backend
  reason?: string;
}

export interface HistoryResponse {
  range: HistoryRangeId;
  from: string;
  to: string;
  points: HistoryPoint[];
}

export type EventType =
  | 'RAIN_DETECTED'
  | 'PUMP_DEFERRED'
  | 'AUTO_CUT'
  | 'FAULT'
  | 'SENSOR_ERROR'
  | 'MANUAL_CMD'
  | 'PUMP_AUTO';

export interface EventLogItem {
  id: string;
  // USULAN: perlu ditambah di backend (waktu kejadian ISO-8601 WIB)
  timestamp: string;
  type: EventType;
  message: string;
  source?: string;
}

export interface WeatherSlot {
  slot_time: string;
  hour_label: string;
  temp_c: number;
  tp_mm: number | null;
  prob_pct: number | null;
  desc_id: string;
  icon: 'sun' | 'partly-cloudy' | 'cloud' | 'rain' | 'storm' | 'moon';
}

export type WeatherProviderName = 'BMKG' | 'Open-Meteo' | 'NONE';

export interface WeatherForecast {
  provider: WeatherProviderName;
  rain_3h: boolean;
  prob: number | null;
  tp_mm: number | null;
  age_min: number;
  is_stale: boolean;
  sensor_mode: boolean;
  fetched_at: string;
  location_label: string;
  adm4: string;
  slots_6h: WeatherSlot[];
  slots_24h: WeatherSlot[];
  error_message?: string | null;
}

export interface ThresholdSettings {
  fill_on_cm: number;
  fill_off_cm: number;
  drain_on_cm: number;
  drain_off_cm: number;
  soil_dry_pct: number;
  max_runtime_minutes: number;
  manual_timeout_seconds: number;
}

export interface CalibrationSettings {
  soil_dry: number;
  soil_wet: number;
  offset_dasar: number;
  rain_threshold: number;
  flow_lpm: number;
}

export interface SystemSettings {
  thresholds: ThresholdSettings;
  calibration: CalibrationSettings;
}

export type CommandAction =
  | 'pump_in'
  | 'pump_out'
  | 'mode_auto'
  | 'mode_manual'
  | 'emergency_stop'
  | 'reset_fault';

export interface CommandRequest {
  action: CommandAction;
  value: boolean;
  // USULAN: perlu ditambah di backend
  timestamp?: string;
}

export interface CommandResponse {
  accepted: boolean;
  status: 'acknowledged' | 'rejected';
  message: string;
  action: CommandAction;
  value: boolean;
  // USULAN: perlu ditambah di backend
  state?: MachineState;
}

export interface ForecastEvaluationRow {
  id: string;
  slot_time: string;
  provider: WeatherProviderName;
  forecast_rain: boolean;
  prob_pct: number | null;
  tp_mm: number | null;
  sensor_rain: boolean;
  outcome: 'TP' | 'FP' | 'TN' | 'FN';
}

export interface ForecastEvaluation {
  window_label: string;
  from: string;
  to: string;
  total_samples: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number | null;
  recall: number | null;
  note: string;
  rows: ForecastEvaluationRow[];
}

export type RiceGrowthPhase = 'PERSIAPAN_LAHAN' | 'VEGETATIF' | 'GENERATIF' | 'PASCA_PANEN';

export interface PlantingAdvice {
  label: string;
  crop: 'PADI';
  phase: RiceGrowthPhase;
  phase_label: string;
  planting_time_advice: string;
  water_strategy: string;
  palawija_rotation: string | null;
  short_reason: string;
  data_source: string;
  trend_days: number;
  avg_soil_pct: number;
  avg_level_cm: number;
  rain_days: number;
  disclaimer: string;
}

export interface AuthLoginResponse {
  token: string;
  expires_in_seconds: number;
}
