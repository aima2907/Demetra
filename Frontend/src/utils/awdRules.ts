import { AWD_THRESHOLDS, SYSTEM_LIMITS } from '../config';
import type { ThresholdSettings } from '../types/awd';

export interface AwdConfig {
  levelLowThreshold: number;
  levelTargetThreshold: number;
  levelDrainThreshold: number;
  levelDrainStopThreshold: number;
  soilDryThreshold: number;
  rainAdcThresholdPct: number;
  weatherForecastHours: number;
  weatherStaleMinutes: number;
  manualTimeoutSeconds: number;
  maxRuntimeSeconds: number;
  ultrasonicMinValidCm: number;
  ultrasonicMaxValidCm: number;
}

export const DEFAULT_AWD_CONFIG: AwdConfig = {
  levelLowThreshold: AWD_THRESHOLDS.FILL_ON_CM,
  levelTargetThreshold: AWD_THRESHOLDS.FILL_OFF_CM,
  levelDrainThreshold: AWD_THRESHOLDS.DRAIN_ON_CM,
  levelDrainStopThreshold: AWD_THRESHOLDS.DRAIN_OFF_CM,
  soilDryThreshold: AWD_THRESHOLDS.SOIL_DRY_PCT,
  rainAdcThresholdPct: AWD_THRESHOLDS.RAIN_AO_THRESHOLD_PCT,
  weatherForecastHours: AWD_THRESHOLDS.FORECAST_WINDOW_HOURS,
  weatherStaleMinutes: SYSTEM_LIMITS.FORECAST_STALE_MINUTES,
  manualTimeoutSeconds: SYSTEM_LIMITS.MANUAL_TIMEOUT_SECONDS,
  maxRuntimeSeconds: SYSTEM_LIMITS.MAX_RUNTIME_SECONDS,
  ultrasonicMinValidCm: SYSTEM_LIMITS.ULTRASONIC_VALID_MIN_CM,
  ultrasonicMaxValidCm: SYSTEM_LIMITS.ULTRASONIC_VALID_MAX_CM,
};

export function thresholdsToAwdConfig(t: ThresholdSettings): AwdConfig {
  return {
    ...DEFAULT_AWD_CONFIG,
    levelLowThreshold: t.fill_on_cm,
    levelTargetThreshold: t.fill_off_cm,
    levelDrainThreshold: t.drain_on_cm,
    levelDrainStopThreshold: t.drain_off_cm,
    soilDryThreshold: t.soil_dry_pct,
    manualTimeoutSeconds: t.manual_timeout_seconds,
    maxRuntimeSeconds: t.max_runtime_minutes * 60,
  };
}
