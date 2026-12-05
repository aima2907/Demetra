import {
  AWD_THRESHOLDS,
  DEFAULT_SETTINGS,
  ENV_CONFIG,
  HISTORY_RANGES,
  SYSTEM_LIMITS,
  TIMING_CONFIG,
  WEATHER_LOCATION,
} from '../config';
import type {
  CommandRequest,
  CommandResponse,
  CropComparisonItem,
  CropId,
  EventLogItem,
  EventType,
  ForecastEvaluation,
  ForecastEvaluationRow,
  HistoryPoint,
  HistoryRangeId,
  HistoryResponse,
  MachineState,
  PlantingAdvice,
  PlotProfile,
  PlotRecommendationResponse,
  RiceGrowthPhase,
  SeasonState,
  SystemSettings,
  TelemetryPayload,
  WeatherForecast,
  WeatherSlot,
} from '../types/awd';
import type { AwdApiClient, SeasonMutationPayload } from './types';

function clone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function formatHourWIB(date: Date): string {
  return date.toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function buildWeatherSlots(rainyIn3h: boolean): { slots6h: WeatherSlot[]; slots24h: WeatherSlot[] } {
  const now = new Date();
  const descs: Array<{
    desc: string;
    icon: WeatherSlot['icon'];
    tempOffset: number;
    tp: number;
    prob: number;
  }> = [
    { desc: 'Cerah Berawan', icon: 'partly-cloudy', tempOffset: 0.4, tp: 0.0, prob: 15 },
    {
      desc: rainyIn3h ? 'Hujan Sedang' : 'Berawan',
      icon: rainyIn3h ? 'rain' : 'cloud',
      tempOffset: rainyIn3h ? -1.2 : 1.1,
      tp: rainyIn3h ? 3.4 : 0.2,
      prob: rainyIn3h ? 78 : 25,
    },
    { desc: rainyIn3h ? 'Hujan Ringan' : 'Cerah', icon: rainyIn3h ? 'rain' : 'sun', tempOffset: 0.2, tp: rainyIn3h ? 1.4 : 0.0, prob: rainyIn3h ? 62 : 10 },
    { desc: 'Berawan', icon: 'cloud', tempOffset: -1.1, tp: 0.3, prob: 30 },
    { desc: 'Cerah Berawan', icon: 'partly-cloudy', tempOffset: -2.0, tp: 0.0, prob: 15 },
    { desc: 'Cerah', icon: 'moon', tempOffset: -3.2, tp: 0.0, prob: 10 },
    { desc: 'Cerah Berawan', icon: 'moon', tempOffset: -3.8, tp: 0.0, prob: 10 },
    { desc: 'Cerah Pagi', icon: 'sun', tempOffset: -2.4, tp: 0.0, prob: 12 },
  ];

  // 6-hour strip (per jam ke depan: +1j s.d. +6j)
  const slots6h: WeatherSlot[] = Array.from({ length: 6 }, (_, idx) => {
    const slotDate = new Date(now.getTime() + (idx + 1) * 3600 * 1000);
    const isRainWindow = rainyIn3h && idx >= 1 && idx <= 2;
    return {
      slot_time: slotDate.toISOString(),
      hour_label: formatHourWIB(slotDate),
      temp_c: +(29.4 + (idx < 3 ? 0.5 * idx : -0.6 * (idx - 2)) - (isRainWindow ? 1.5 : 0)).toFixed(1),
      tp_mm: isRainWindow ? (idx === 1 ? 3.4 : 1.6) : 0.0,
      prob_pct: isRainWindow ? (idx === 1 ? 78 : 65) : 15 + idx * 3,
      desc_id: isRainWindow ? 'Hujan Ringan-Sedang' : idx % 2 === 0 ? 'Cerah Berawan' : 'Berawan',
      icon: isRainWindow ? 'rain' : idx % 2 === 0 ? 'partly-cloudy' : 'cloud',
    };
  });

  // 24-hour 3-hour slots (BMKG style)
  const slots24h: WeatherSlot[] = descs.map((d, idx) => {
    const slotDate = new Date(now.getTime() + idx * 3 * 3600 * 1000);
    return {
      slot_time: slotDate.toISOString(),
      hour_label: formatHourWIB(slotDate),
      temp_c: +(29.5 + d.tempOffset).toFixed(1),
      tp_mm: d.tp,
      prob_pct: d.prob,
      desc_id: d.desc,
      icon: d.icon,
    };
  });

  return { slots6h, slots24h };
}

class MockAwdClient implements AwdApiClient {
  public readonly isMock = true;

  private settings: SystemSettings = clone(DEFAULT_SETTINGS);
  private currentScenario = 's1_auto_fill';
  private simulateNextRefreshError = false;
  private tickListeners = new Set<(t: TelemetryPayload) => void>();

  private telemetry: TelemetryPayload;
  private weather: WeatherForecast;
  private events: EventLogItem[];
  private plotProfile: PlotProfile;
  private seasonState: SeasonState;
  private lastTickMs = Date.now();

  constructor() {
    const nowIso = new Date().toISOString();
    const { slots6h, slots24h } = buildWeatherSlots(false);

    this.weather = {
      provider: 'BMKG',
      rain_3h: false,
      prob: 15,
      tp_mm: 0.0,
      age_min: 12,
      is_stale: false,
      sensor_mode: false,
      fetched_at: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
      location_label: `${WEATHER_LOCATION.village}, ${WEATHER_LOCATION.district}, ${WEATHER_LOCATION.regency}`,
      adm4: WEATHER_LOCATION.adm4,
      slots_6h: slots6h,
      slots_24h: slots24h,
      error_message: null,
    };

    this.plotProfile = {
      id: 'petak-1',
      name: 'Petak Demo Miniatur',
      adm4: WEATHER_LOCATION.adm4,
      village_name: `${WEATHER_LOCATION.village}, ${WEATHER_LOCATION.district}`,
      latitude: WEATHER_LOCATION.latitude,
      longitude: WEATHER_LOCATION.longitude,
      planned_month: '2026-12',
      irrigation_availability: 'cukup',
      drainage_capability: 'baik',
      deployment_context: 'MINIATUR',
      device_id: 'sawah01',
      updated_at: nowIso,
    };

    this.seasonState = {
      plot_id: 'petak-1',
      active_crop: 'padi',
      active_crop_label: 'Padi',
      season_version: 1,
      started_at: nowIso,
      ended_at: null,
      stop_go_requested: 'GO',
      stop_go_confirmed: 'GO',
      confirmed_crop_policy: 'padi',
      device_id: 'sawah01',
      deployment_context: 'MINIATUR',
      pending_confirmation: false,
    };

    this.telemetry = {
      level_cm: 4.2,
      soil_pct: 39.0,
      rain: false,
      forecast_rain: false,
      temp_c: 29.4,
      rh_pct: 71,
      pump_in: false,
      pump_out: false,
      mode: 'AUTO',
      fault: null,
      state: 'IDLE',
      reason: 'Kondisi normal Demetra — genangan 4.2 cm dalam rentang aman',
      timestamp: nowIso,
      rssi: -63,
      device_status: 'ONLINE',
      last_online_at: nowIso,
      rain_ao_pct: 14,
      manual_remaining_s: 0,
      pump_runtime_s: 0,
      sensor_timestamps: {
        hc_sr04: nowIso,
        soil_moisture: nowIso,
        raindrop: nowIso,
        dht11: nowIso,
      },
      raw: {
        soil_adc: 18150,
        rain_ao_pct: 14,
        ultrasonic_distance_cm: 15.8,
        flow_lpm: DEFAULT_SETTINGS.calibration.flow_lpm,
      },
    };

    this.events = this.createInitialEvents();
    this.startSimulationLoop();
  }

  private createInitialEvents(): EventLogItem[] {
    const minsAgo = (m: number) => new Date(Date.now() - m * 60 * 1000).toISOString();
    return [
      {
        id: 'evt-1',
        timestamp: minsAgo(4),
        type: 'PUMP_AUTO',
        message: 'Pompa isi OFF otomatis — target genangan 5.0 cm tercapai',
        source: 'FIRMWARE',
      },
      {
        id: 'evt-2',
        timestamp: minsAgo(18),
        type: 'PUMP_AUTO',
        message: 'Pompa isi ON otomatis — level 2.6 cm & tanah 31%',
        source: 'FIRMWARE',
      },
      {
        id: 'evt-3',
        timestamp: minsAgo(65),
        type: 'PUMP_DEFERRED',
        message: 'Pompa ditunda — prakiraan hujan 78% (BMKG/Open-Meteo 3 jam ke depan)',
        source: 'DECISION_ENGINE',
      },
      {
        id: 'evt-4',
        timestamp: minsAgo(110),
        type: 'RAIN_DETECTED',
        message: 'Sensor hujan LM393 mendeteksi hujan (AO: 66%) — pengisian ditahan',
        source: 'SENSOR_RAIN',
      },
      {
        id: 'evt-5',
        timestamp: minsAgo(195),
        type: 'MANUAL_CMD',
        message: 'Perintah manual pompa buang OFF — kembali ke mode AUTO setelah 30 detik',
        source: 'USER_INTERFACE',
      },
      {
        id: 'evt-6',
        timestamp: minsAgo(310),
        type: 'AUTO_CUT',
        message: 'Simulasi uji auto-cut watchdog (runtime melebihi batas aman)',
        source: 'SAFETY_INTERLOCK',
      },
      {
        id: 'evt-7',
        timestamp: minsAgo(420),
        type: 'SENSOR_ERROR',
        message: 'Pembacaan HC-SR04 sempat timeout 1× (lolos filter median 5 sampel)',
        source: 'SENSOR_HC_SR04',
      },
    ];
  }

  private pushEvent(type: EventType, message: string, source = 'SYSTEM') {
    const item: EventLogItem = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      type,
      message,
      source,
    };
    this.events = [item, ...this.events.slice(0, 149)];
  }

  private computeRawFromTelemetry() {
    const { soil_dry, soil_wet, offset_dasar, flow_lpm } = this.settings.calibration;
    const soilPct = this.telemetry.soil_pct ?? 40;
    const levelCm = this.telemetry.level_cm ?? 4;
    const soilAdc = Math.round(soil_dry - (soilPct / 100) * (soil_dry - soil_wet));
    const dist = +(offset_dasar - levelCm).toFixed(1);
    this.telemetry.raw = {
      soil_adc: soilAdc,
      rain_ao_pct: this.telemetry.rain_ao_pct,
      ultrasonic_distance_cm: dist,
      flow_lpm,
    };
  }

  private isWeatherRainEffective(): boolean {
    if (this.weather.sensor_mode) return false;
    if (this.weather.is_stale || this.weather.age_min > SYSTEM_LIMITS.FORECAST_STALE_MINUTES) return false;
    return this.weather.rain_3h;
  }

  private evaluateStep(elapsedSec: number) {
    if (this.telemetry.device_status === 'OFFLINE') {
      return;
    }

    const nowIso = new Date().toISOString();
    const { thresholds } = this.settings;
    const t = this.telemetry;

    // Update forecast age naturally
    const fetchedMs = new Date(this.weather.fetched_at).getTime();
    const ageMin = Math.max(0, Math.floor((Date.now() - fetchedMs) / 60000));
    this.weather.age_min = ageMin;
    this.weather.is_stale = ageMin > SYSTEM_LIMITS.FORECAST_STALE_MINUTES;

    const forecastRain = this.isWeatherRainEffective();
    t.forecast_rain = forecastRain;

    if (t.state === 'FAULT') {
      t.pump_in = false;
      t.pump_out = false;
      t.timestamp = nowIso;
      t.last_online_at = nowIso;
      return;
    }

    // Track continuous pump runtime
    if (t.pump_in || t.pump_out) {
      t.pump_runtime_s += elapsedSec;
    } else {
      t.pump_runtime_s = 0;
    }

    // Watchdog > max_runtime_minutes
    if (t.pump_runtime_s > thresholds.max_runtime_minutes * 60) {
      t.pump_in = false;
      t.pump_out = false;
      t.state = 'FAULT';
      t.fault = `Runtime pompa melebihi batas ${thresholds.max_runtime_minutes} menit`;
      t.reason = 'auto-cut: runtime > 15 menit';
      this.pushEvent('AUTO_CUT', `Auto-cut aktif: runtime pompa melampaui ${thresholds.max_runtime_minutes} menit`, 'SAFETY_INTERLOCK');
      this.pushEvent('FAULT', t.fault, 'SAFETY_INTERLOCK');
      t.timestamp = nowIso;
      return;
    }

    // Physics update (5s step scaled)
    let level = t.level_cm ?? 4.0;
    let soil = t.soil_pct ?? 40.0;

    if (t.pump_in) {
      level = Math.min(SYSTEM_LIMITS.MAX_SAFE_LEVEL_CM, +(level + 0.18 * elapsedSec).toFixed(2));
      soil = Math.min(88.0, +(soil + 0.6 * elapsedSec).toFixed(1));
    } else if (t.pump_out) {
      level = Math.max(SYSTEM_LIMITS.MIN_SAFE_LEVEL_CM, +(level - 0.25 * elapsedSec).toFixed(2));
      soil = Math.max(25.0, +(soil - 0.1 * elapsedSec).toFixed(1));
    } else if (t.rain) {
      level = Math.min(SYSTEM_LIMITS.MAX_SAFE_LEVEL_CM, +(level + 0.04 * elapsedSec).toFixed(2));
      soil = Math.min(88.0, +(soil + 0.2 * elapsedSec).toFixed(1));
    } else {
      level = Math.max(-4.5, +(level - 0.015 * elapsedSec).toFixed(2));
      soil = Math.max(18.0, +(soil - 0.08 * elapsedSec).toFixed(1));
    }

    t.level_cm = level;
    t.soil_pct = soil;

    // Mode MANUAL countdown
    if (t.mode === 'MANUAL') {
      t.state = 'MANUAL';
      if (t.manual_remaining_s > 0) {
        t.manual_remaining_s = Math.max(0, t.manual_remaining_s - elapsedSec);
      }
      if (t.manual_remaining_s === 0) {
        t.mode = 'AUTO';
        t.pump_in = false;
        t.pump_out = false;
        t.state = 'IDLE';
        t.reason = 'Timeout manual 30 detik selesai — kembali ke AUTO';
        this.pushEvent('MANUAL_CMD', 'Kontrol manual berakhir otomatis (30 detik) — kembali ke mode AUTO', 'FIRMWARE');
      } else {
        t.reason = t.pump_in
          ? `Kontrol manual pompa isi (${t.manual_remaining_s} dtk tersisa)`
          : t.pump_out
          ? `Kontrol manual pompa buang (${t.manual_remaining_s} dtk tersisa)`
          : `Mode manual siaga (${t.manual_remaining_s} dtk tersisa)`;
      }
    } else {
      // Mode AUTO state machine (§9)
      const effectiveRain = t.rain || forecastRain;

      // 1. Sedang DRAINING
      if (t.pump_out) {
        if (level <= thresholds.drain_off_cm) {
          t.pump_out = false;
          t.state = 'IDLE';
          t.reason = `Pembuangan selesai — level turun ke ${level.toFixed(1)} cm (<= ${thresholds.drain_off_cm} cm)`;
          this.pushEvent('PUMP_AUTO', `Pompa buang OFF otomatis pada level ${level.toFixed(1)} cm`, 'FIRMWARE');
        } else {
          t.state = 'DRAINING';
          t.reason = `Membuang air berlebih — level ${level.toFixed(1)} cm menuju <= ${thresholds.drain_off_cm} cm`;
        }
      }
      // 2. Trigger DRAINING jika >= drain_on_cm
      else if (level >= thresholds.drain_on_cm) {
        t.pump_in = false;
        t.pump_out = true;
        t.state = 'DRAINING';
        t.reason = `Luapan terdeteksi (${level.toFixed(1)} cm >= ${thresholds.drain_on_cm} cm) — pompa buang ON`;
        this.pushEvent('PUMP_AUTO', `Pompa buang ON otomatis — level ${level.toFixed(1)} cm (>= ${thresholds.drain_on_cm} cm)`, 'FIRMWARE');
      }
      // 3. Sedang FILLING
      else if (t.pump_in) {
        if (t.rain) {
          t.pump_in = false;
          t.state = 'IDLE';
          t.reason = 'ditunda: hujan';
          this.pushEvent('RAIN_DETECTED', 'Hujan terdeteksi saat pengisian — pompa isi langsung OFF', 'DECISION_ENGINE');
        } else if (level >= thresholds.fill_off_cm) {
          t.pump_in = false;
          t.state = 'IDLE';
          t.reason = `Target genangan ${thresholds.fill_off_cm} cm tercapai — pompa isi OFF`;
          this.pushEvent('PUMP_AUTO', `Pompa isi OFF otomatis — target ${thresholds.fill_off_cm} cm tercapai`, 'FIRMWARE');
        } else {
          t.state = 'FILLING';
          t.reason = `Mengisi air menuju target ${thresholds.fill_off_cm} cm (saat ini ${level.toFixed(1)} cm)`;
        }
      }
      // 4. Evaluasi mulai FILLING
      else if (level < thresholds.fill_on_cm && soil < thresholds.soil_dry_pct) {
        if (t.rain) {
          t.state = 'IDLE';
          t.reason = 'ditunda: hujan';
        } else if (forecastRain) {
          t.state = 'IDLE';
          const probTxt = this.weather.prob !== null ? `${this.weather.prob}%` : `tp ${this.weather.tp_mm} mm`;
          t.reason = `ditunda: prakiraan hujan ${probTxt}`;
        } else {
          t.pump_in = true;
          t.pump_out = false;
          t.state = 'FILLING';
          t.reason = `Air ${level.toFixed(1)} cm (< ${thresholds.fill_on_cm} cm) & tanah ${soil.toFixed(0)}% (< ${thresholds.soil_dry_pct}%) — pompa isi ON`;
          this.pushEvent('PUMP_AUTO', `Pompa isi ON otomatis — level ${level.toFixed(1)} cm, tanah ${soil.toFixed(0)}%`, 'FIRMWARE');
        }
      } else {
        t.state = 'IDLE';
        if (level < 0) {
          t.reason = `Air di bawah permukaan tanah (${level.toFixed(1)} cm), tanah masih lembap (${soil.toFixed(0)}%)`;
        } else if (effectiveRain && level < thresholds.fill_on_cm) {
          t.reason = t.rain ? 'ditunda: hujan' : `ditunda: prakiraan hujan ${this.weather.prob ?? 78}%`;
        } else {
          t.reason = `Kondisi normal Demetra — level ${level.toFixed(1)} cm, tanah ${soil.toFixed(0)}%`;
        }
      }
    }

    t.timestamp = nowIso;
    t.last_online_at = nowIso;
    t.sensor_timestamps = {
      hc_sr04: nowIso,
      soil_moisture: nowIso,
      raindrop: nowIso,
      dht11: nowIso,
    };
    this.computeRawFromTelemetry();
  }

  private startSimulationLoop() {
    // 1-second timer for manual countdown smoothness, and 5-second telemetry emission
    setInterval(() => {
      const now = Date.now();
      const elapsedSec = Math.max(1, Math.round((now - this.lastTickMs) / 1000));

      // Handle manual countdown per second when active
      if (this.telemetry.mode === 'MANUAL' && this.telemetry.device_status === 'ONLINE') {
        if (elapsedSec >= 1) {
          this.evaluateStep(1);
          this.lastTickMs = now;
          this.notifyTick();
        }
        return;
      }

      if (now - this.lastTickMs >= TIMING_CONFIG.MOCK_TELEMETRY_INTERVAL_MS) {
        this.evaluateStep(5);
        this.lastTickMs = now;
        this.notifyTick();
      }
    }, 1000);
  }

  private notifyTick() {
    const snap = clone(this.telemetry);
    this.tickListeners.forEach((cb) => cb(snap));
  }

  public subscribeMockTick(listener: (telemetry: TelemetryPayload) => void): () => void {
    this.tickListeners.add(listener);
    return () => this.tickListeners.delete(listener);
  }

  public getCurrentScenario(): string {
    return this.currentScenario;
  }

  public applyScenario(scenarioId: string): void {
    this.currentScenario = scenarioId;
    const nowIso = new Date().toISOString();
    const { slots6h, slots24h } = buildWeatherSlots(scenarioId === 's6_forecast_rain');

    // Reset baseline healthy flags first
    this.telemetry.device_status = 'ONLINE';
    this.telemetry.mode = 'AUTO';
    this.telemetry.fault = null;
    this.telemetry.manual_remaining_s = 0;
    this.telemetry.pump_runtime_s = 0;
    this.telemetry.rssi = -62;
    this.weather.sensor_mode = false;
    this.weather.provider = 'BMKG';
    this.weather.is_stale = false;
    this.weather.age_min = 12;
    this.weather.fetched_at = new Date(Date.now() - 12 * 60 * 1000).toISOString();
    this.weather.rain_3h = false;
    this.weather.prob = 15;
    this.weather.tp_mm = 0.0;
    this.weather.slots_6h = slots6h;
    this.weather.slots_24h = slots24h;
    this.weather.error_message = null;

    switch (scenarioId) {
      case 's1_auto_fill': {
        this.telemetry.level_cm = 2.2;
        this.telemetry.soil_pct = 30.0;
        this.telemetry.rain = false;
        this.telemetry.rain_ao_pct = 12;
        this.telemetry.pump_in = true;
        this.telemetry.pump_out = false;
        this.telemetry.state = 'FILLING';
        this.telemetry.reason = `Air 2.2 cm (< ${this.settings.thresholds.fill_on_cm} cm) & tanah 30% (< ${this.settings.thresholds.soil_dry_pct}%) — pompa isi ON`;
        this.pushEvent('PUMP_AUTO', 'Skenario 1: Pompa isi ON (level 2.2 cm, tanah 30%)', 'SIMULATION');
        break;
      }
      case 's2_rain_sensor': {
        this.telemetry.level_cm = 2.0;
        this.telemetry.soil_pct = 28.0;
        this.telemetry.rain = true;
        this.telemetry.rain_ao_pct = 72;
        this.telemetry.pump_in = false;
        this.telemetry.pump_out = false;
        this.telemetry.state = 'IDLE';
        this.telemetry.reason = 'ditunda: hujan';
        this.pushEvent('RAIN_DETECTED', 'Skenario 2: Sensor hujan basah (AO: 72%)', 'SIMULATION');
        this.pushEvent('PUMP_DEFERRED', 'Pompa ditunda — ditunda: hujan (sensor lokal aktif)', 'DECISION_ENGINE');
        break;
      }
      case 's3_overflow_drain': {
        this.telemetry.level_cm = 8.4;
        this.telemetry.soil_pct = 79.0;
        this.telemetry.rain = false;
        this.telemetry.rain_ao_pct = 15;
        this.telemetry.pump_in = false;
        this.telemetry.pump_out = true;
        this.telemetry.state = 'DRAINING';
        this.telemetry.reason = `Luapan terdeteksi (8.4 cm >= ${this.settings.thresholds.drain_on_cm} cm) — pompa buang ON`;
        this.pushEvent('PUMP_AUTO', 'Skenario 3: Pompa buang ON otomatis (level 8.4 cm)', 'SIMULATION');
        break;
      }
      case 's4_ultrasonic_fault': {
        this.telemetry.level_cm = null;
        this.telemetry.soil_pct = 42.0;
        this.telemetry.rain = false;
        this.telemetry.rain_ao_pct = 14;
        this.telemetry.pump_in = false;
        this.telemetry.pump_out = false;
        this.telemetry.state = 'FAULT';
        this.telemetry.fault = 'Sensor ultrasonik HC-SR04 timeout / di luar rentang valid 2–200 cm';
        this.telemetry.reason = 'ultrasonik timeout — semua pompa dimatikan paksa';
        this.pushEvent('SENSOR_ERROR', 'Skenario 4: HC-SR04 gagal terbaca 3× berturut', 'SENSOR_HC_SR04');
        this.pushEvent('FAULT', this.telemetry.fault, 'SAFETY_INTERLOCK');
        break;
      }
      case 's5_device_offline': {
        const lastOk = new Date(Date.now() - 8 * 60 * 1000).toISOString();
        this.telemetry.device_status = 'OFFLINE';
        this.telemetry.pump_in = false;
        this.telemetry.pump_out = false;
        this.telemetry.rssi = -99;
        this.telemetry.last_online_at = lastOk;
        this.telemetry.timestamp = lastOk;
        this.telemetry.sensor_timestamps = {
          hc_sr04: lastOk,
          soil_moisture: lastOk,
          raindrop: lastOk,
          dht11: lastOk,
        };
        this.telemetry.reason = 'Perangkat terputus dari broker MQTT (LWT: offline)';
        this.pushEvent('SENSOR_ERROR', 'Skenario 5: ESP8266 OFFLINE (LWT sawah/cihea/status = offline)', 'MQTT');
        break;
      }
      case 's6_forecast_rain': {
        this.telemetry.level_cm = 2.1;
        this.telemetry.soil_pct = 29.0;
        this.telemetry.rain = false;
        this.telemetry.rain_ao_pct = 14;
        this.telemetry.pump_in = false;
        this.telemetry.pump_out = false;
        this.telemetry.forecast_rain = true;
        this.weather.rain_3h = true;
        this.weather.prob = 78;
        this.weather.tp_mm = 3.4;
        this.telemetry.state = 'IDLE';
        this.telemetry.reason = 'ditunda: prakiraan hujan 78%';
        this.pushEvent('PUMP_DEFERRED', 'Skenario 6: Pompa ditunda — prakiraan hujan 78% (tp 3.4 mm)', 'DECISION_ENGINE');
        break;
      }
      case 'below_ground': {
        this.telemetry.level_cm = -2.4;
        this.telemetry.soil_pct = 41.0;
        this.telemetry.rain = false;
        this.telemetry.rain_ao_pct = 12;
        this.telemetry.pump_in = false;
        this.telemetry.pump_out = false;
        this.telemetry.state = 'IDLE';
        this.telemetry.reason = 'Air di bawah permukaan tanah (-2.4 cm), kelembapan tanah masih cukup (41%)';
        this.pushEvent('PUMP_AUTO', 'Pembacaan level air di bawah permukaan tanah (-2.4 cm)', 'SENSOR_HC_SR04');
        break;
      }
      case 'weather_stale': {
        this.telemetry.level_cm = 4.1;
        this.telemetry.soil_pct = 38.0;
        this.telemetry.rain = false;
        this.telemetry.pump_in = false;
        this.telemetry.pump_out = false;
        this.weather.age_min = 145;
        this.weather.is_stale = true;
        this.weather.rain_3h = true;
        this.weather.fetched_at = new Date(Date.now() - 145 * 60 * 1000).toISOString();
        this.telemetry.forecast_rain = false;
        this.telemetry.state = 'IDLE';
        this.telemetry.reason = 'Prakiraan cuaca kedaluwarsa (> 2 jam) — dianggap tidak hujan';
        this.pushEvent('PUMP_DEFERRED', 'Data prakiraan cuaca kedaluwarsa (145 menit), diabaikan dalam keputusan', 'BACKEND');
        break;
      }
      case 'weather_sensor_mode': {
        this.telemetry.level_cm = 4.0;
        this.telemetry.soil_pct = 37.0;
        this.telemetry.rain = false;
        this.telemetry.pump_in = false;
        this.telemetry.pump_out = false;
        this.weather.provider = 'NONE';
        this.weather.sensor_mode = true;
        this.weather.rain_3h = false;
        this.weather.prob = null;
        this.weather.tp_mm = null;
        this.weather.error_message = 'BMKG dan Open-Meteo tidak dapat dihubungi';
        this.telemetry.forecast_rain = false;
        this.telemetry.state = 'IDLE';
        this.telemetry.reason = 'Mode sensor aktif — keputusan hanya memakai sensor hujan lokal';
        this.pushEvent('SENSOR_ERROR', 'Dua penyedia cuaca gagal — beralih ke mode sensor', 'BACKEND');
        break;
      }
      case 'runtime_fault': {
        this.telemetry.level_cm = 3.4;
        this.telemetry.soil_pct = 34.0;
        this.telemetry.pump_in = false;
        this.telemetry.pump_out = false;
        this.telemetry.state = 'FAULT';
        this.telemetry.fault = 'Runtime pompa melebihi 15 menit (auto-cut fail-safe)';
        this.telemetry.reason = 'auto-cut: runtime > 15 menit';
        this.pushEvent('AUTO_CUT', 'Auto-cut fail-safe: pompa berjalan melebihi 15 menit', 'SAFETY_INTERLOCK');
        this.pushEvent('FAULT', this.telemetry.fault, 'SAFETY_INTERLOCK');
        break;
      }
      default:
        break;
    }

    if (scenarioId !== 's5_device_offline') {
      this.telemetry.timestamp = nowIso;
      this.telemetry.last_online_at = nowIso;
      this.telemetry.sensor_timestamps = {
        hc_sr04: nowIso,
        soil_moisture: nowIso,
        raindrop: nowIso,
        dht11: nowIso,
      };
    }

    this.computeRawFromTelemetry();
    this.notifyTick();
  }

  public simulateWeatherFailure(mode: 'timeout' | 'sensor_mode' | 'stale' | 'normal'): void {
    if (mode === 'timeout') {
      this.simulateNextRefreshError = true;
      return;
    }
    this.simulateNextRefreshError = false;
    if (mode === 'sensor_mode') this.applyScenario('weather_sensor_mode');
    if (mode === 'stale') this.applyScenario('weather_stale');
    if (mode === 'normal') this.applyScenario('s1_auto_fill');
  }

  async getLatest(): Promise<TelemetryPayload> {
    await new Promise((r) => setTimeout(r, 120));
    return clone(this.telemetry);
  }

  async getHistory(range: HistoryRangeId): Promise<HistoryResponse> {
    await new Promise((r) => setTimeout(r, 180));
    const rangeCfg = HISTORY_RANGES.find((r) => r.id === range) || HISTORY_RANGES[2];
    const now = Date.now();
    const stepMinutes =
      range === '1h' ? 5 : range === '6h' ? 15 : range === '24h' ? 30 : 180;
    const totalPoints = Math.max(12, Math.round((rangeCfg.hours * 60) / stepMinutes));

    const points: HistoryPoint[] = [];
    let level = -1.8;
    let soil = 32.0;
    let pumpIn = false;
    let pumpOut = false;

    for (let i = totalPoints - 1; i >= 0; i--) {
      const ts = new Date(now - i * stepMinutes * 60 * 1000);

      // Sisipkan celah offline realistis pada ~30% dari akhir agar grafik tidak menyambung garis palsu
      const isOfflineGap = i >= Math.floor(totalPoints * 0.28) && i <= Math.floor(totalPoints * 0.34);

      if (isOfflineGap) {
        points.push({
          id: `hist-${range}-${i}`,
          timestamp: ts.toISOString(),
          level_cm: null,
          soil_pct: null,
          rain: null,
          temp_c: null,
          rh_pct: null,
          pump_in: false,
          pump_out: false,
          offline: true,
          state: 'IDLE',
          reason: 'Perangkat offline — tidak ada sampel',
        });
        continue;
      }

      // Simulasi siklus negatif -> isi -> target -> hujan luap -> buang
      if (pumpIn) {
        level += 1.4;
        soil += 5.5;
        if (level >= AWD_THRESHOLDS.FILL_OFF_CM) {
          level = AWD_THRESHOLDS.FILL_OFF_CM;
          pumpIn = false;
        }
      } else if (pumpOut) {
        level -= 1.6;
        if (level <= AWD_THRESHOLDS.DRAIN_OFF_CM) {
          level = AWD_THRESHOLDS.DRAIN_OFF_CM;
          pumpOut = false;
        }
      } else {
        // Sesekali simulasi luapan hujan pada bagian tengah riwayat
        const rainSpike = i === Math.floor(totalPoints * 0.58);
        if (rainSpike) {
          level = 8.4;
          soil = 76;
          pumpOut = true;
        } else {
          level -= 0.35;
          soil -= 1.2;
          if (level < -2.6) {
            level = -2.6;
          }
          if (level < AWD_THRESHOLDS.FILL_ON_CM && soil < AWD_THRESHOLDS.SOIL_DRY_PCT) {
            pumpIn = true;
          }
        }
      }

      soil = Math.max(22, Math.min(82, soil));
      level = Math.max(-3.5, Math.min(9.0, level));

      const wibHour = Number(
        ts.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false })
      );
      const temp = +(27 + 4.8 * Math.sin(((wibHour - 6) / 24) * 2 * Math.PI)).toFixed(1);
      const rh = Math.round(72 - 14 * Math.sin(((wibHour - 6) / 24) * 2 * Math.PI));
      const state: MachineState = pumpIn ? 'FILLING' : pumpOut ? 'DRAINING' : 'IDLE';

      points.push({
        id: `hist-${range}-${i}`,
        timestamp: ts.toISOString(),
        level_cm: +level.toFixed(2),
        soil_pct: +soil.toFixed(1),
        rain: level >= 8.0,
        temp_c: temp,
        rh_pct: rh,
        pump_in: pumpIn,
        pump_out: pumpOut,
        offline: false,
        state,
        reason: pumpIn
          ? 'Pengisian otomatis Demetra'
          : pumpOut
          ? 'Pembuangan luapan air'
          : level < 0
          ? 'Di bawah permukaan tanah'
          : 'Fase aerasi Demetra',
      });
    }

    return {
      range,
      from: points[0]?.timestamp || new Date(now).toISOString(),
      to: points[points.length - 1]?.timestamp || new Date(now).toISOString(),
      points,
    };
  }

  async sendCommand(request: CommandRequest): Promise<CommandResponse> {
    await new Promise((r) => setTimeout(r, 150));

    const { action, value } = request;
    const t = this.telemetry;
    const commandId = request.command_id || `cmd-${Date.now()}`;

    // STOP dapat diminta walaupun perangkat offline (§9 & §10)
    if (action === 'stop' || action === 'emergency_stop') {
      this.seasonState.stop_go_requested = 'STOP';
      if (t.device_status === 'OFFLINE') {
        this.seasonState.pending_confirmation = true;
        this.pushEvent('MANUAL_CMD', `STOP diminta saat offline (${commandId}) — belum terkonfirmasi perangkat`, 'USER_INTERFACE');
        return {
          accepted: true,
          status: 'acknowledged',
          ack_status: 'unconfirmed_offline',
          command_id: commandId,
          message: 'STOP belum terkonfirmasi — akan diulang saat perangkat tersambung.',
          action,
          value: true,
          state: t.state,
          timestamp: new Date().toISOString(),
        };
      }
      t.pump_in = false;
      t.pump_out = false;
      t.mode = 'AUTO';
      t.state = t.fault ? 'FAULT' : 'IDLE';
      t.manual_remaining_s = 0;
      t.stop_go_confirmed = 'STOP';
      this.seasonState.stop_go_confirmed = 'STOP';
      this.seasonState.pending_confirmation = false;
      t.reason = 'Jeda STOP aktif — kedua pompa dimatikan segera';
      this.pushEvent('pump_off', `STOP diterima (${commandId}): kedua keluaran OFF`, 'USER_INTERFACE');
      this.notifyTick();
      return {
        accepted: true,
        status: 'acknowledged',
        ack_status: 'applied',
        command_id: commandId,
        message: 'STOP diterapkan: kedua pompa dimatikan dan jeda aktif.',
        action,
        value: true,
        state: t.state,
        timestamp: new Date().toISOString(),
      };
    }

    if (this.telemetry.device_status === 'OFFLINE') {
      return {
        accepted: false,
        status: 'rejected',
        ack_status: 'rejected',
        command_id: commandId,
        message: 'ditolak: perangkat ESP8266 sedang OFFLINE',
        action: request.action,
        value: request.value,
        state: this.telemetry.state,
        timestamp: new Date().toISOString(),
      };
    }

    if (action === 'reset' || action === 'reset_fault') {
      t.fault = null;
      t.mode = 'AUTO';
      t.state = 'IDLE';
      t.pump_in = false;
      t.pump_out = false;
      t.pump_runtime_s = 0;
      t.manual_remaining_s = 0;
      if (t.level_cm === null || t.level_cm < SYSTEM_LIMITS.MIN_SAFE_LEVEL_CM) {
        t.level_cm = 4.0;
      }
      t.reason =
        this.seasonState.stop_go_confirmed === 'STOP'
          ? 'Fault direset — jeda STOP tetap aktif'
          : 'Fault direset — sistem kembali ke mode Siaga';
      this.pushEvent('fault', `Reset fault dijalankan (${commandId})`, 'USER_INTERFACE');
      this.notifyTick();
      return {
        accepted: true,
        status: 'acknowledged',
        ack_status: 'applied',
        command_id: commandId,
        message: 'diterima: status FAULT berhasil direset (jeda STOP tidak dihapus)',
        action,
        value,
        state: t.state,
        timestamp: new Date().toISOString(),
      };
    }

    if (action === 'go') {
      if (t.state === 'FAULT') {
        return {
          accepted: false,
          status: 'rejected',
          ack_status: 'rejected',
          command_id: commandId,
          message: 'ditolak: sistem dalam status FAULT — lakukan Reset fault terlebih dahulu',
          action,
          value,
          state: t.state,
          timestamp: new Date().toISOString(),
        };
      }
      this.seasonState.stop_go_requested = 'GO';
      this.seasonState.stop_go_confirmed = 'GO';
      this.seasonState.pending_confirmation = false;
      t.stop_go_confirmed = 'GO';
      t.manual_remaining_s = 0;
      t.mode = 'AUTO';
      t.state = 'IDLE';
      const crop = this.seasonState.confirmed_crop_policy;
      t.reason = !crop
        ? 'GO aktif, tetapi petak kosong — kedua pompa tetap OFF'
        : crop === 'padi'
        ? 'GO aktif — evaluasi Demetra Padi dijalankan ulang'
        : `GO aktif (${crop}) — pompa diam, menunggu buang manual jika genangan`;
      this.pushEvent('MANUAL_CMD', `GO diterapkan (${commandId})`, 'USER_INTERFACE');
      this.notifyTick();
      return {
        accepted: true,
        status: 'acknowledged',
        ack_status: 'applied',
        command_id: commandId,
        message: 'GO diterapkan: jeda dilepas sesuai kebijakan tanaman aktif.',
        action,
        value: true,
        state: t.state,
        timestamp: new Date().toISOString(),
      };
    }

    if (t.state === 'FAULT') {
      return {
        accepted: false,
        status: 'rejected',
        message: 'ditolak: sistem dalam status FAULT — lakukan Reset FAULT terlebih dahulu',
        action,
        value,
        state: t.state,
      };
    }

    if (action === 'mode_auto') {
      t.mode = 'AUTO';
      t.pump_in = false;
      t.pump_out = false;
      t.manual_remaining_s = 0;
      t.state = 'IDLE';
      t.reason = 'Dikembalikan ke mode AUTO oleh pengguna';
      this.pushEvent('MANUAL_CMD', 'Pengguna mengembalikan kontrol ke mode AUTO', 'USER_INTERFACE');
      this.notifyTick();
      return {
        accepted: true,
        status: 'acknowledged',
        message: 'diterima: sistem kembali ke mode AUTO',
        action,
        value,
        state: t.state,
      };
    }

    if (action === 'pump_in') {
      const crop = this.seasonState.confirmed_crop_policy;
      if (value && !crop) {
        return {
          accepted: false,
          status: 'rejected',
          ack_status: 'rejected',
          command_id: commandId,
          message: 'ditolak: petak kosong atau belum dicatat — kedua pompa dinonaktifkan',
          action,
          value,
          state: t.state,
        };
      }
      if (value && crop !== 'padi') {
        return {
          accepted: false,
          status: 'rejected',
          ack_status: 'rejected',
          command_id: commandId,
          message: `ditolak: kebijakan tanaman ${crop} hanya mengizinkan Buang sekarang untuk genangan`,
          action,
          value,
          state: t.state,
        };
      }
      if (value && t.pump_out) {
        return {
          accepted: false,
          status: 'rejected',
          ack_status: 'rejected',
          command_id: commandId,
          message: 'ditolak (409): interlock aktif, pompa buang sedang menyala',
          action,
          value,
          state: t.state,
        };
      }
      if (value && (t.level_cm ?? 0) >= SYSTEM_LIMITS.MAX_SAFE_LEVEL_CM) {
        return {
          accepted: false,
          status: 'rejected',
          message: 'ditolak: level sudah maksimum',
          action,
          value,
          state: t.state,
        };
      }
      t.pump_in = value;
      if (value) t.pump_out = false;
      t.mode = 'MANUAL';
      t.state = 'MANUAL';
      t.manual_remaining_s = this.settings.thresholds.manual_timeout_seconds;
      t.reason = value
        ? `Pompa isi ON manual (${t.manual_remaining_s} detik menuju AUTO)`
        : 'Pompa isi dimatikan secara manual';
      this.pushEvent('MANUAL_CMD', `Perintah manual: Pompa isi ${value ? 'ON' : 'OFF'}`, 'USER_INTERFACE');
      this.notifyTick();
      return {
        accepted: true,
        status: 'acknowledged',
        message: `diterima: pompa isi ${value ? 'dinyalakan (timeout 30 detik)' : 'dimatikan'}`,
        action,
        value,
        state: t.state,
      };
    }

    if (action === 'pump_out') {
      const crop = this.seasonState.confirmed_crop_policy;
      if (value && !crop) {
        return {
          accepted: false,
          status: 'rejected',
          ack_status: 'rejected',
          command_id: commandId,
          message: 'ditolak: petak kosong atau belum dicatat — kedua pompa dinonaktifkan',
          action,
          value,
          state: t.state,
        };
      }
      if (value && t.pump_in) {
        return {
          accepted: false,
          status: 'rejected',
          ack_status: 'rejected',
          command_id: commandId,
          message: 'ditolak (409): interlock aktif, pompa isi sedang menyala',
          action,
          value,
          state: t.state,
        };
      }
      if (value && (t.level_cm ?? 0) <= SYSTEM_LIMITS.MIN_SAFE_LEVEL_CM) {
        return {
          accepted: false,
          status: 'rejected',
          message: 'ditolak: level sudah minimum',
          action,
          value,
          state: t.state,
        };
      }
      t.pump_out = value;
      if (value) t.pump_in = false;
      t.mode = 'MANUAL';
      t.state = 'MANUAL';
      t.manual_remaining_s = this.settings.thresholds.manual_timeout_seconds;
      t.reason = value
        ? `Pompa buang ON manual (${t.manual_remaining_s} detik menuju AUTO)`
        : 'Pompa buang dimatikan secara manual';
      this.pushEvent('MANUAL_CMD', `Perintah manual: Pompa buang ${value ? 'ON' : 'OFF'}`, 'USER_INTERFACE');
      this.notifyTick();
      return {
        accepted: true,
        status: 'acknowledged',
        message: `diterima: pompa buang ${value ? 'dinyalakan (timeout 30 detik)' : 'dimatikan'}`,
        action,
        value,
        state: t.state,
      };
    }

    return {
      accepted: false,
      status: 'rejected',
      message: 'ditolak: aksi tidak dikenal',
      action,
      value,
      state: t.state,
    };
  }

  async getEvents(params?: { type?: string; limit?: number }): Promise<EventLogItem[]> {
    await new Promise((r) => setTimeout(r, 120));
    let list = [...this.events].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    if (params?.type && params.type !== 'ALL') {
      list = list.filter((e) => e.type === params.type);
    }
    if (params?.limit) {
      list = list.slice(0, params.limit);
    }
    return clone(list);
  }

  async getWeather(): Promise<WeatherForecast> {
    await new Promise((r) => setTimeout(r, 140));
    return clone(this.weather);
  }

  async refreshWeather(): Promise<WeatherForecast> {
    await new Promise((r) => setTimeout(r, 450));
    if (this.simulateNextRefreshError) {
      this.simulateNextRefreshError = false;
      throw new Error('Timeout 5 detik: gagal mengambil data dari BMKG dan Open-Meteo.');
    }
    const { slots6h, slots24h } = buildWeatherSlots(this.weather.rain_3h);
    this.weather = {
      ...this.weather,
      provider: 'BMKG',
      age_min: 0,
      is_stale: false,
      sensor_mode: false,
      fetched_at: new Date().toISOString(),
      slots_6h: slots6h,
      slots_24h: slots24h,
      error_message: null,
    };
    this.pushEvent('PUMP_DEFERRED', 'Prakiraan cuaca BMKG berhasil diperbarui secara manual', 'BACKEND');
    this.notifyTick();
    return clone(this.weather);
  }

  async getSettings(): Promise<SystemSettings> {
    await new Promise((r) => setTimeout(r, 120));
    return clone(this.settings);
  }

  async updateSettings(settings: SystemSettings): Promise<SystemSettings> {
    await new Promise((r) => setTimeout(r, 180));
    this.settings = {
      ...clone(settings),
      calibration: {
        ...clone(settings.calibration),
        pending_device_sync: true,
        updated_at: new Date().toISOString(),
      },
    };
    this.computeRawFromTelemetry();
    this.pushEvent('config', 'Konfigurasi disimpan di dashboard (belum diterapkan ke device)', 'USER_INTERFACE');
    this.notifyTick();
    return clone(this.settings);
  }

  async getForecastEvaluation(range: HistoryRangeId = '7d'): Promise<ForecastEvaluation> {
    await new Promise((r) => setTimeout(r, 150));
    const count = range === '1h' ? 4 : range === '6h' ? 8 : range === '24h' ? 12 : 24;
    const now = Date.now();
    const pattern: Array<{ f: boolean; s: boolean; prob: number; tp: number }> = [
      { f: true, s: true, prob: 82, tp: 3.2 },
      { f: false, s: false, prob: 12, tp: 0.0 },
      { f: true, s: false, prob: 64, tp: 1.4 },
      { f: false, s: false, prob: 18, tp: 0.0 },
      { f: false, s: true, prob: 25, tp: 0.2 },
      { f: true, s: true, prob: 76, tp: 2.8 },
    ];

    const rows: ForecastEvaluationRow[] = [];
    let tp = 0;
    let fp = 0;
    let tn = 0;
    let fn = 0;

    for (let i = 0; i < count; i++) {
      const p = pattern[i % pattern.length];
      const outcome: ForecastEvaluationRow['outcome'] =
        p.f && p.s ? 'TP' : p.f && !p.s ? 'FP' : !p.f && !p.s ? 'TN' : 'FN';
      if (outcome === 'TP') tp++;
      if (outcome === 'FP') fp++;
      if (outcome === 'TN') tn++;
      if (outcome === 'FN') fn++;

      rows.push({
        id: `eval-${i}`,
        slot_time: new Date(now - (i + 1) * 3 * 3600 * 1000).toISOString(),
        provider: i % 3 === 2 ? 'Open-Meteo' : 'BMKG',
        forecast_rain: p.f,
        prob_pct: p.prob,
        tp_mm: p.tp,
        sensor_rain: p.s,
        outcome,
      });
    }

    const precision = tp + fp > 0 ? +((tp / (tp + fp)) * 100).toFixed(1) : null;
    const recall = tp + fn > 0 ? +((tp / (tp + fn)) * 100).toFixed(1) : null;
    const labelMap: Record<HistoryRangeId, string> = {
      '1h': '1 jam terakhir',
      '6h': '6 jam terakhir',
      '24h': '24 jam terakhir',
      '7d': '7 hari terakhir',
    };

    return {
      window_label: labelMap[range] || '7 hari terakhir',
      from: rows[rows.length - 1]?.slot_time || new Date(now).toISOString(),
      to: rows[0]?.slot_time || new Date(now).toISOString(),
      total_samples: rows.length,
      tp,
      fp,
      tn,
      fn,
      precision,
      recall,
      note: 'Sampel kecil, bukan klaim akurasi statistik jangka panjang.',
      rows,
    };
  }

  async getPlantingAdvice(phaseOverride?: RiceGrowthPhase): Promise<PlantingAdvice> {
    await new Promise((r) => setTimeout(r, 140));
    const phase: RiceGrowthPhase = phaseOverride || 'VEGETATIF';

    if (phase === 'PASCA_PANEN') {
      return {
        label: 'Saran',
        crop: 'PADI',
        phase: 'PASCA_PANEN',
        phase_label: 'Pasca Panen',
        planting_time_advice:
          'Lahan memasuki masa jeda pasca panen. Jika curah hujan 14 hari ke depan cenderung rendah, jadwalkan tanam padi musim berikutnya saat awal periode hujan konsisten.',
        water_strategy:
          'Hentikan penggenangan aktif sementara; biarkan tanah mengalami aerasi ringan sebelum olah tanah.',
        palawija_rotation:
          'Rotasi palawija (jagung atau kacang hijau) dapat dipertimbangkan pada fase pasca panen ini untuk memutus siklus hama dan memanfaatkan kelembapan tanah tersisa.',
        short_reason:
          'Rata-rata level air 14 hari 1.8 cm dengan kelembapan tanah 36% dan 3 hari hujan ringan.',
        data_source: 'Riwayat sensor 14 hari (SQLite) & tren BMKG',
        trend_days: 14,
        avg_soil_pct: 36.2,
        avg_level_cm: 1.8,
        rain_days: 3,
        disclaimer: 'Saran umum, bukan pengganti penyuluh pertanian.',
      };
    }

    return {
      label: 'Saran',
      crop: 'PADI',
      phase,
      phase_label:
        phase === 'PERSIAPAN_LAHAN'
          ? 'Persiapan Lahan'
          : phase === 'GENERATIF'
          ? 'Generatif / Pembungaan'
          : 'Vegetatif Aktif',
      planting_time_advice:
        'Tren 14 hari menunjukkan kelembapan tanah stabil dan pasokan air terkendali; pertahankan jadwal tanam padi sesuai siklus AWD tanpa menggenangi lahan terus-menerus.',
      water_strategy:
        'Terapkan pengairan berselang (AWD): isi air hingga 5 cm saat muka air turun di bawah 3 cm dan tanah < 35%, lalu biarkan surut alami untuk aerasi akar.',
      palawija_rotation: null,
      short_reason:
        'Rata-rata level air 14 hari 3.6 cm, rata-rata kelembapan tanah 44%, dan 4 hari hujan terukur.',
      data_source: 'Riwayat sensor 14 hari (SQLite) & tren BMKG',
      trend_days: 14,
      avg_soil_pct: 44.1,
      avg_level_cm: 3.6,
      rain_days: 4,
      disclaimer: 'Saran umum, bukan pengganti penyuluh pertanian.',
    };
  }

  async getPlotProfile(_plotId: string): Promise<PlotProfile> {
    await new Promise((r) => setTimeout(r, 120));
    return clone(this.plotProfile);
  }

  async updatePlotProfile(_plotId: string, profile: PlotProfile): Promise<PlotProfile> {
    await new Promise((r) => setTimeout(r, 150));
    this.plotProfile = {
      ...clone(profile),
      updated_at: new Date().toISOString(),
    };
    this.seasonState.deployment_context = this.plotProfile.deployment_context;
    this.pushEvent('config', `Profil petak ${this.plotProfile.name} diperbarui`, 'USER_INTERFACE');
    return clone(this.plotProfile);
  }

  async getPlotRecommendations(
    plotId: string,
    overrideProfile?: PlotProfile
  ): Promise<PlotRecommendationResponse> {
    await new Promise((r) => setTimeout(r, 160));
    const p = overrideProfile || this.plotProfile;
    const irr = p.irrigation_availability;
    const drn = p.drainage_capability;
    const monthLabel = p.planned_month || 'Belum dipilih';

    const plotDataUsed = [
      `Desa: ${p.village_name} (ADM4 ${p.adm4})`,
      `Bulan rencana tanam: ${monthLabel}`,
      `Ketersediaan irigasi: ${irr.replace('_', ' ')}`,
      `Drainase pascahujan: ${drn.replace('_', ' ')}`,
    ];

    const unknownIrrigation = irr === 'belum_tahu';
    const unknownDrainage = drn === 'belum_tahu';

    const items: CropComparisonItem[] = [
      {
        crop_id: 'padi',
        crop_name: 'Padi',
        verdict: unknownIrrigation
          ? 'data belum cukup'
          : irr === 'tidak_ada'
          ? 'ada syarat'
          : 'layak dipertimbangkan',
        plot_data_used: plotDataUsed,
        reason: unknownIrrigation
          ? 'Ketersediaan air irigasi sepanjang musim belum diketahui sehingga kecukupan pengairan AWD belum dapat dipastikan.'
          : irr === 'tidak_ada'
          ? 'Tanpa dukungan irigasi, budidaya padi hanya bergantung pada curah hujan dan berisiko kekurangan air pada fase kritis.'
          : `Irigasi ${irr} mendukung sistem pengairan berselang (AWD) target 3–5 cm pada bulan ${monthLabel}.`,
        conditions_or_questions: unknownIrrigation
          ? ['Apakah sumber air irigasi/sumur pompa tersedia sepanjang 3–4 bulan musim tanam?']
          : irr === 'terbatas'
          ? ['Gunakan sistem AWD ketat (isi hanya saat muka air < 3 cm dan tanah < 35%).']
          : irr === 'tidak_ada'
          ? ['Pertimbangkan varietas padi gogo atau tunggu awal musim hujan konsisten.']
          : [],
        reference_title: 'Balitbangtan — Panduan Pengairan Berselang (AWD) Padi Sawah',
        reference_detail:
          'Penerapan AWD menjaga tinggi air 3–5 cm saat pengisian dan membiarkan surut untuk aerasi akar guna menghemat air irigasi hingga 15–30%.',
      },
      {
        crop_id: 'jagung',
        crop_name: 'Jagung',
        verdict: unknownDrainage
          ? 'data belum cukup'
          : drn === 'buruk'
          ? 'ada syarat'
          : 'layak dipertimbangkan',
        plot_data_used: plotDataUsed,
        reason: unknownDrainage
          ? 'Kemampuan petak mengalirkan genangan setelah hujan belum diketahui. Jagung sensitif terhadap genangan air.'
          : drn === 'buruk'
          ? 'Drainase petak buruk berisiko menyebabkan akar tergenang saat hujan lebat.'
          : `Drainase ${drn} memungkinkan pembuangan genangan cepat sehingga sesuai untuk tanaman palawija jagung.`,
        conditions_or_questions: unknownDrainage
          ? ['Seberapa cepat air hujan surut dari petak setelah hujan deras (jam/hari)?']
          : drn === 'buruk'
          ? ['Wajib buat guludan tinggi dan siapkan pompa buang aktif untuk membuang genangan.']
          : ['Pompa isi tidak diaktifkan otomatis; gunakan pompa buang hanya bila terjadi genangan.'],
        reference_title: 'Kementan — Budidaya Jagung pada Lahan Sawah Tadah Hujan/Pasca Padi',
        reference_detail:
          'Jagung membutuhkan tanah lembap namun tidak tergenang; saluran drainase harus mampu membuang kelebihan air dalam < 24 jam.',
      },
      {
        crop_id: 'kacang_hijau',
        crop_name: 'Kacang Hijau',
        verdict: unknownDrainage
          ? 'data belum cukup'
          : drn === 'buruk'
          ? 'ada syarat'
          : 'layak dipertimbangkan',
        plot_data_used: plotDataUsed,
        reason: unknownDrainage
          ? 'Informasi drainase petak diperlukan karena kacang hijau sangat rentan busuk akar bila tergenang.'
          : drn === 'buruk'
          ? 'Petak dengan drainase buruk berisiko merusak perakaran kacang hijau saat hujan.'
          : 'Kacang hijau berumur pendek (±60 hari), hemat air, dan cocok untuk rotasi setelah panen padi.',
        conditions_or_questions: unknownDrainage
          ? ['Apakah petak memiliki saluran pembuangan terbuka ke parit/saluran tersier?']
          : drn === 'buruk'
          ? ['Buat bedengan dan saluran keliling sebelum tanam.']
          : ['Manfaatkan kelembapan tanah tersisa tanpa penggenangan.'],
        reference_title: 'Balitkabi — Teknologi Budidaya Kacang Hijau Lahan Sawah',
        reference_detail:
          'Kacang hijau cocok ditanam setelah padi dengan memanfaatkan lengas tanah tersisa dan kebutuhan drainase yang baik.',
      },
      {
        crop_id: 'krai_timun',
        crop_name: 'Krai / Timun',
        is_local_option: true,
        verdict:
          unknownDrainage || unknownIrrigation
            ? 'data belum cukup'
            : drn === 'buruk'
            ? 'ada syarat'
            : 'layak dipertimbangkan',
        plot_data_used: plotDataUsed,
        reason:
          unknownDrainage || unknownIrrigation
            ? 'Data irigasi dan drainase petak belum lengkap untuk menilai risiko kekeringan atau genangan pada krai/timun.'
            : drn === 'buruk'
            ? 'Drainase buruk dapat memicu layu dan busuk buah jika terjadi genangan hujan.'
            : 'Krai/timun merupakan komoditas lokal bernilai ekonomi cepat (±45–55 hari) dengan kebutuhan drainase lancar.',
        conditions_or_questions:
          unknownDrainage || unknownIrrigation
            ? ['Lengkapi data ketersediaan air penyiraman lokal dan kecepatan surut genangan petak.']
            : drn === 'buruk'
            ? ['Gunakan bedengan tinggi/mulsa dan aktifkan pembuangan genangan bila hujan deras.']
            : ['Cocok sebagai pilihan lokal musim sela; pengairan hanya saat tanah kering tanpa menggenangi petak.'],
        reference_title: 'Balitsa / Penyuluhan Lokal — Budidaya Timun & Krai Lahan Sawah',
        reference_detail:
          'Krai/timun membutuhkan kelembapan tanah terjaga dengan drainase baik dan tidak boleh tergenang dalam waktu lama.',
      },
    ];

    return {
      plot_id: plotId,
      rule_version: 'awd-crop-rules-v1.1',
      assessed_month: monthLabel,
      assessed_at: new Date().toISOString(),
      data_source_note:
        'Penilaian bersumber dari profil petak & informasi musim (bukan dari telemetri bak demo miniatur).',
      items,
    };
  }

  async getSeasonState(_plotId: string): Promise<SeasonState> {
    await new Promise((r) => setTimeout(r, 100));
    return clone(this.seasonState);
  }

  async updateSeasonState(
    _plotId: string,
    payload: SeasonMutationPayload
  ): Promise<SeasonState> {
    await new Promise((r) => setTimeout(r, 150));
    const nowIso = new Date().toISOString();
    const labelMap: Record<CropId, string> = {
      padi: 'Padi',
      jagung: 'Jagung',
      kacang_hijau: 'Kacang Hijau',
      krai_timun: 'Krai / Timun',
    };

    if (payload.action === 'end_season') {
      this.telemetry.pump_in = false;
      this.telemetry.pump_out = false;
      this.telemetry.mode = 'AUTO';
      this.telemetry.state = this.telemetry.fault ? 'FAULT' : 'IDLE';
      this.seasonState = {
        ...this.seasonState,
        active_crop: null,
        active_crop_label: null,
        confirmed_crop_policy: null,
        season_version: payload.previous_version + 1,
        ended_at: nowIso,
      };
      this.telemetry.season_version = this.seasonState.season_version;
      this.telemetry.reason = 'Musim diakhiri — kedua pompa dimatikan (petak kosong)';
      this.pushEvent('pump_off', 'Musim diakhiri: kedua pompa OFF & kebijakan petak dikosongkan', 'USER_INTERFACE');
      this.notifyTick();
      return clone(this.seasonState);
    }

    if (payload.action === 'start_season' && payload.crop_id) {
      this.telemetry.pump_in = false;
      this.telemetry.pump_out = false;
      this.seasonState = {
        ...this.seasonState,
        active_crop: payload.crop_id,
        active_crop_label: labelMap[payload.crop_id],
        confirmed_crop_policy: payload.crop_id,
        season_version: payload.previous_version + 1,
        started_at: nowIso,
        ended_at: null,
      };
      this.telemetry.season_version = this.seasonState.season_version;
      this.telemetry.reason = `Musim baru dimulai: ${labelMap[payload.crop_id]} (v${this.seasonState.season_version})`;
      this.pushEvent('config', `Mulai tanam ${labelMap[payload.crop_id]} (versi musim ${this.seasonState.season_version})`, 'USER_INTERFACE');
      this.notifyTick();
      return clone(this.seasonState);
    }

    return clone(this.seasonState);
  }
}

export const mockClient = new MockAwdClient();
