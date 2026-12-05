/**
 * Definisi tipe data TypeScript untuk sistem DEMETRA (Smart Irrigation Sawah AWD).
 * Mengacu pada PRD-WEBSITE-DEMETRA.md v1.1 (4 Desember 2026).
 */

export type ControlMode = 'AUTO' | 'MANUAL';

// Mode/State aktual firmware (§9 & §15)
export type MachineState = 'IDLE' | 'FILLING' | 'DRAINING' | 'MANUAL' | 'FAULT';

// Fault firmware (§9)
export type FirmwareFaultCode = 'NONE' | 'ULTRASONIC_RANGE' | 'SENSOR_FAIL' | 'RUNTIME_LIMIT' | null;

export type DeviceOnlineStatus = 'ONLINE' | 'OFFLINE';

export type WsConnectionStatus = 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED';

// Kebijakan operasi STOP / GO (§9)
export type StopGoStatus = 'GO' | 'STOP';

// Konteks pemasangan alat (§3)
export type DeploymentContext = 'MINIATUR' | 'LAPANGAN';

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
  state: MachineState;
  reason: string;
  timestamp: string;
  rssi: number;
  device_status: DeviceOnlineStatus;
  last_online_at: string;
  rain_ao_pct: number;
  manual_remaining_s: number;
  pump_runtime_s: number;
  sensor_timestamps: SensorReadTimestamps;
  raw?: RawSensorSnapshot;
  // Tambahan kontrak PRD (§8 & §9)
  device_id?: string;
  deployment_context?: DeploymentContext;
  stop_go_confirmed?: StopGoStatus;
  season_version?: number;
  firmware_supports_ack?: boolean;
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
  state?: MachineState;
  reason?: string;
}

export interface HistoryResponse {
  range: HistoryRangeId;
  from: string;
  to: string;
  points: HistoryPoint[];
}

// Jenis log minimum PRD §10 + dukungan kompatibilitas lama
export type EventType =
  | 'pump_on'
  | 'pump_off'
  | 'rain'
  | 'forecast_hold'
  | 'fault'
  | 'boot'
  | 'config'
  | 'device_status'
  | 'RAIN_DETECTED'
  | 'PUMP_DEFERRED'
  | 'AUTO_CUT'
  | 'FAULT'
  | 'SENSOR_ERROR'
  | 'MANUAL_CMD'
  | 'PUMP_AUTO';

export interface EventLogItem {
  id: string;
  timestamp: string;
  type: EventType;
  message: string;
  source?: string;
  mode?: MachineState | ControlMode;
  telemetry_id?: number | string | null;
}

export interface WeatherSlot {
  slot_time: string;
  hour_label: string;
  temp_c: number | null;
  tp_mm: number | null;
  prob_pct: number | null;
  desc_id: string | null;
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
  source_updated_at?: string | null;
}

export interface ThresholdSettings {
  target_cm?: number;
  fill_on_cm: number;
  fill_off_cm: number;
  drain_on_cm: number;
  drain_off_cm: number;
  soil_dry_pct: number;
  max_runtime_minutes: number;
  manual_timeout_seconds: number;
  min_on_ms?: number;
  min_off_ms?: number;
  max_runtime_ms?: number;
}

export interface CalibrationSettings {
  soil_dry: number;
  soil_wet: number;
  offset_dasar: number;
  rain_threshold: number;
  flow_lpm: number;
  pending_device_sync?: boolean;
  updated_at?: string;
}

export interface SystemSettings {
  thresholds: ThresholdSettings;
  calibration: CalibrationSettings;
}

export type CommandAction =
  | 'pump_in'
  | 'pump_out'
  | 'reset'
  | 'reset_fault'
  | 'stop'
  | 'go'
  | 'mode_auto'
  | 'mode_manual'
  | 'emergency_stop';

export type CommandAckStatus = 'requested' | 'pending' | 'applied' | 'rejected' | 'unconfirmed_offline';

export interface CommandRequest {
  action: CommandAction;
  value: boolean;
  command_id?: string;
  season_version?: number;
  timestamp?: string;
}

export interface CommandResponse {
  accepted: boolean;
  status: 'acknowledged' | 'rejected';
  ack_status?: CommandAckStatus;
  command_id?: string;
  message: string;
  action: CommandAction;
  value: boolean;
  state?: MachineState;
  timestamp?: string;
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

// --- Entitas Petak & Tanaman (PRD §3, §5, §6, §9, §10) ---

export type CropId = 'padi' | 'jagung' | 'kacang_hijau' | 'krai_timun';
export type CropVerdict = 'layak dipertimbangkan' | 'ada syarat' | 'data belum cukup';
export type IrrigationAvailability = 'cukup' | 'terbatas' | 'tidak_ada' | 'belum_tahu';
export type DrainageCapability = 'baik' | 'sedang' | 'buruk' | 'belum_tahu';

export interface PlotProfile {
  id: string;
  name: string;
  adm4: string;
  village_name: string;
  latitude: number;
  longitude: number;
  planned_month: string; // YYYY-MM atau nama bulan
  irrigation_availability: IrrigationAvailability;
  drainage_capability: DrainageCapability;
  deployment_context: DeploymentContext;
  device_id: string | null;
  updated_at: string;
}

export interface CropComparisonItem {
  crop_id: CropId;
  crop_name: string;
  is_local_option?: boolean;
  verdict: CropVerdict;
  plot_data_used: string[];
  reason: string;
  conditions_or_questions: string[];
  reference_title: string;
  reference_detail: string;
}

export interface PlotRecommendationResponse {
  plot_id: string;
  rule_version: string;
  assessed_month: string;
  assessed_at: string;
  data_source_note: string;
  items: CropComparisonItem[];
}

export interface SeasonState {
  plot_id: string;
  active_crop: CropId | null;
  active_crop_label: string | null;
  season_version: number;
  started_at: string | null;
  ended_at: string | null;
  stop_go_requested: StopGoStatus;
  stop_go_confirmed: StopGoStatus;
  confirmed_crop_policy: CropId | null;
  device_id: string;
  deployment_context: DeploymentContext;
  pending_confirmation: boolean;
}
