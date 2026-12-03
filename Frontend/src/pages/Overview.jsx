import React, { useState } from 'react';
import { useSystem } from '../context/SystemContext';
import Badge from '../components/common/Badge';
import SensorCard from '../components/cards/SensorCard';
import DhtSensorCard from '../components/cards/DhtSensorCard';
import PumpCard from '../components/cards/PumpCard';
import AutomationStatusCard from '../components/cards/AutomationStatusCard';
import DecisionCard from '../components/cards/DecisionCard';
import FaultBanner from '../components/cards/FaultBanner';
import PlantingAdviceCard from '../components/cards/PlantingAdviceCard';
import AuthLoginCard from '../components/common/AuthLoginCard';
import WaterLevelVisualizer from '../components/visualizer/WaterLevelVisualizer';
import { LoadingState, ErrorState, EmptyState } from '../components/common/StatusStates';
import { formatSignedLevelCm, formatTimeWIB } from '../utils/formatters';
import { AWD_THRESHOLDS, SYSTEM_LIMITS } from '../config';
import { Droplet, Layers, CloudRain, WifiOff, X } from 'lucide-react';

export default function Overview() {
  const {
    telemetry,
    telemetryLoading,
    telemetryError,
    weather,
    settings,
    isMockMode,
    isAuthenticated,
    authLoading,
    authError,
    loginControl,
    sendPumpCommand,
    commandPending,
    reloadAll,
  } = useSystem();

  const [showAuthModal, setShowAuthModal] = useState(false);

  if (telemetryLoading && !telemetry) {
    return <LoadingState message="Memuat ringkasan telemetri sawah..." />;
  }

  if (telemetryError && !telemetry) {
    return (
      <ErrorState
        title="Gagal memuat data telemetri"
        message={telemetryError}
        onRetry={reloadAll}
      />
    );
  }

  if (!telemetry) {
    return (
      <EmptyState
        title="Data telemetri belum tersedia"
        message="Belum ada pembacaan sensor dari perangkat ESP8266."
      />
    );
  }

  const thresholds = settings.thresholds;
  const isOffline = telemetry.device_status === 'OFFLINE';
  const isFault = telemetry.state === 'FAULT' || Boolean(telemetry.fault);
  const waterLevel = telemetry.level_cm;
  const isBelowGround = waterLevel !== null && waterLevel < 0;
  const soilMoisture = telemetry.soil_pct;
  const isRaining = telemetry.rain;

  const waterStatus =
    waterLevel === null
      ? { text: 'Error Sensor', variant: 'danger' }
      : waterLevel >= thresholds.drain_on_cm
      ? { text: 'Meluap (Drain)', variant: 'warning' }
      : isBelowGround
      ? { text: 'Di Bawah Tanah', variant: 'danger' }
      : waterLevel < thresholds.fill_on_cm
      ? { text: 'Rendah (< 3 cm)', variant: 'warning' }
      : { text: 'Normal AWD', variant: 'success' };

  const soilStatus =
    soilMoisture === null
      ? { text: 'Error Sensor', variant: 'danger' }
      : soilMoisture < thresholds.soil_dry_pct
      ? { text: `Kering (< ${thresholds.soil_dry_pct}%)`, variant: 'warning' }
      : soilMoisture > AWD_THRESHOLDS.SOIL_WET_HIGH_PCT
      ? { text: 'Sangat Lembap', variant: 'info' }
      : { text: 'Cukup Lembap', variant: 'success' };

  const effectiveForecastRain =
    Boolean(weather?.rain_3h) &&
    !weather?.is_stale &&
    !weather?.sensor_mode &&
    (weather?.age_min ?? 0) <= SYSTEM_LIMITS.FORECAST_STALE_MINUTES;

  let hujanEfektifText = 'Aman — tidak ada hujan';
  let hujanEfektifVariant = 'success';
  if (isRaining) {
    hujanEfektifText = 'Ya — hujan lokal terdeteksi';
    hujanEfektifVariant = 'info';
  } else if (effectiveForecastRain) {
    hujanEfektifText = `Ditunda — prakiraan hujan ${
      weather?.prob !== null && weather?.prob !== undefined ? `${weather.prob}%` : ''
    }`;
    hujanEfektifVariant = 'warning';
  }

  return (
    <div className="space-y-6">
      {/* Banner FAULT merah di atas halaman */}
      {isFault && (
        <FaultBanner
          faultReason={telemetry.fault || telemetry.reason}
          onResetFault={() => sendPumpCommand('reset_fault', true)}
          isOffline={isOffline}
          isAuthenticated={isAuthenticated}
          pending={commandPending}
          onRequireLogin={() => setShowAuthModal(true)}
        />
      )}

      {/* Banner Perangkat Offline (LWT) */}
      {isOffline && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-slate-800 text-white flex flex-wrap items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-slate-700 text-rose-400">
              <WifiOff className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Perangkat ESP8266 OFFLINE (LWT)</h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Koneksi MQTT terputus. Kartu sensor diredupkan untuk mencegah pembacaan angka palsu — data terakhir: {formatTimeWIB(telemetry.last_online_at || telemetry.timestamp)}.
              </p>
            </div>
          </div>
          <Badge variant="danger" size="md">
            OFFLINE
          </Badge>
        </div>
      )}

      {/* Keputusan Terakhir & State Mesin */}
      <DecisionCard telemetry={telemetry} />

      {/* Ringkasan Hujan Efektif (§9) */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white rounded-2xl border border-slate-200/90 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-slate-100 text-slate-600">
            <CloudRain className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-700 block">
              Evaluasi Hujan Efektif (AWD §9)
            </span>
            <span className="text-[11px] text-slate-500">
              Sensor hujan lokal LM393 (AO &gt; {AWD_THRESHOLDS.RAIN_AO_THRESHOLD_PCT}%) OR prakiraan hujan {AWD_THRESHOLDS.FORECAST_WINDOW_HOURS} jam ke depan
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">Status:</span>
          <Badge variant={hujanEfektifVariant} size="lg" dot>
            {hujanEfektifText}
          </Badge>
        </div>
      </div>

      {/* 4 Kartu Sensor */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Parameter Sensor Miniatur Sawah
          </h2>
          <span className="text-xs text-slate-400">
            4 Sensor Fisik · Waktu dalam WIB
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SensorCard
            icon={Droplet}
            title="Level Air (Tabung AWD)"
            value={formatSignedLevelCm(waterLevel, 1)}
            unit="cm"
            statusText={waterStatus.text}
            statusVariant={waterStatus.variant}
            subtitle={
              isBelowGround
                ? 'Di bawah permukaan tanah'
                : `Target genangan: ${thresholds.fill_off_cm} cm`
            }
            lastReadAt={telemetry.sensor_timestamps?.hc_sr04 || telemetry.timestamp}
            isOffline={isOffline}
            accentColor={isBelowGround ? 'rose' : 'sky'}
          />

          <SensorCard
            icon={Layers}
            title="Kelembapan Tanah"
            value={soilMoisture !== null ? soilMoisture.toFixed(1) : '-'}
            unit="%"
            statusText={soilStatus.text}
            statusVariant={soilStatus.variant}
            subtitle={`Batas kering: < ${thresholds.soil_dry_pct}%`}
            lastReadAt={telemetry.sensor_timestamps?.soil_moisture || telemetry.timestamp}
            isOffline={isOffline}
            accentColor="amber"
          />

          <SensorCard
            icon={CloudRain}
            title="Sensor Hujan"
            value={isRaining ? 'Ya' : 'Tidak'}
            unit=""
            statusText={isRaining ? 'Hujan Terdeteksi' : 'Kering'}
            statusVariant={isRaining ? 'info' : 'success'}
            subtitle={`Skala AO: ${telemetry.rain_ao_pct}% (ambang > ${AWD_THRESHOLDS.RAIN_AO_THRESHOLD_PCT}%)`}
            lastReadAt={telemetry.sensor_timestamps?.raindrop || telemetry.timestamp}
            isOffline={isOffline}
            accentColor={isRaining ? 'indigo' : 'emerald'}
          />

          <DhtSensorCard
            tempC={telemetry.temp_c}
            rhPct={telemetry.rh_pct}
            lastReadAt={telemetry.sensor_timestamps?.dht11 || telemetry.timestamp}
            isOffline={isOffline}
          />
        </div>
      </section>

      {/* Visualisasi Tabung AWD & Status Otomatisasi */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <WaterLevelVisualizer
            levelCm={telemetry.level_cm}
            thresholds={thresholds}
            isFilling={telemetry.pump_in}
            isDraining={telemetry.pump_out}
            isOffline={isOffline}
          />
        </div>

        <div className="lg:col-span-5">
          <AutomationStatusCard
            mode={telemetry.mode}
            state={telemetry.state}
            onSetMode={(nextMode) =>
              sendPumpCommand(nextMode === 'AUTO' ? 'mode_auto' : 'mode_manual', true)
            }
            onResetFault={() => {
              if (!isAuthenticated) {
                setShowAuthModal(true);
                return;
              }
              void sendPumpCommand('reset_fault', true);
            }}
            faultReason={telemetry.fault}
            manualCountdown={telemetry.manual_remaining_s}
            manualTimeoutSeconds={thresholds.manual_timeout_seconds}
            isOffline={isOffline}
          />
        </div>
      </section>

      {/* Kartu Status Pompa Isi & Buang */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Status Pompa Isi & Pompa Buang
          </h2>
          <span className="text-xs text-slate-400">
            Relay 2 Channel · Interlock Aktif
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <PumpCard
            type="inflow"
            isActive={telemetry.pump_in}
            mode={telemetry.mode}
          />
          <PumpCard
            type="outflow"
            isActive={telemetry.pump_out}
            mode={telemetry.mode}
          />
        </div>
      </section>

      {/* Kartu Saran Tanam (Bagian H) */}
      <PlantingAdviceCard isMockMode={isMockMode} />

      {/* Modal Login cepat saat Reset FAULT dari Overview */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs">
          <div className="relative w-full max-w-md">
            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              aria-label="Tutup modal login"
              className="absolute right-4 top-4 z-10 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
            <AuthLoginCard
              title="Autentikasi Diperlukan"
              subtitle="Masukkan password kontrol untuk mereset status FAULT."
              loading={authLoading}
              error={authError}
              onLogin={async (pwd) => {
                const ok = await loginControl(pwd);
                if (ok) {
                  setShowAuthModal(false);
                }
                return ok;
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
