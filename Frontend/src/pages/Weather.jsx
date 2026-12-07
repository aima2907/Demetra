import React, { useState } from 'react';
import { useSystem } from '../context/SystemContext';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import PlantingAdviceCard from '../components/cards/PlantingAdviceCard';
import { LoadingState, ErrorState, EmptyState } from '../components/common/StatusStates';
import { AWD_THRESHOLDS, SYSTEM_LIMITS } from '../config';
import { formatDateTimeWIB } from '../utils/formatters';
import {
  CloudSun,
  CloudRain,
  Sun,
  Cloud,
  Moon,
  AlertTriangle,
  RefreshCw,
  MapPin,
  Cpu,
  AlertCircle,
  Loader2,
  ExternalLink,
} from 'lucide-react';

function WeatherSlotIcon({ icon, isRain }) {
  if (isRain || icon === 'rain' || icon === 'storm') {
    return <CloudRain className="w-6 h-6 text-amber-600" />;
  }
  if (icon === 'sun') {
    return <Sun className="w-6 h-6 text-amber-500" />;
  }
  if (icon === 'cloud') {
    return <Cloud className="w-6 h-6 text-slate-500" />;
  }
  if (icon === 'moon') {
    return <Moon className="w-6 h-6 text-indigo-500" />;
  }
  return <CloudSun className="w-6 h-6 text-emerald-600" />;
}

export default function Weather() {
  const {
    weather,
    weatherLoading,
    weatherError,
    refreshWeather,
    reloadAll,
    isMockMode,
    simulateWeatherFailure,
  } = useSystem();

  const [refreshError, setRefreshError] = useState(null);

  if (weatherLoading && !weather) {
    return <LoadingState message="Memuat prakiraan cuaca BMKG & Open-Meteo..." />;
  }

  if (weatherError && !weather) {
    return (
      <ErrorState
        title="Gagal memuat prakiraan cuaca"
        message={weatherError}
        onRetry={reloadAll}
      />
    );
  }

  if (!weather) {
    return (
      <EmptyState
        title="Data prakiraan cuaca kosong"
        message="Belum ada data prakiraan cuaca yang tersimpan."
      />
    );
  }

  const isStale =
    weather.is_stale || weather.age_min > SYSTEM_LIMITS.FORECAST_STALE_MINUTES;
  const isSensorMode = weather.sensor_mode || weather.provider === 'NONE';
  const showRainBadge = weather.rain_3h && !isStale && !isSensorMode;

  const handleRefresh = async () => {
    setRefreshError(null);
    try {
      await refreshWeather();
    } catch (err) {
      setRefreshError(
        err instanceof Error ? err.message : 'Gagal memperbarui prakiraan cuaca.'
      );
    }
  };

  const slots6h = weather.slots_6h || [];
  const slots24h = weather.slots_24h || [];

  return (
    <div className="space-y-6">
      {/* Kontrol simulasi cepat khusus mode mock */}
      {isMockMode && (
        <div className="p-3.5 bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-bold text-slate-700">
            Uji Skenario Cuaca (§13.1):
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRefreshError(null);
                void simulateWeatherFailure('normal');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold border border-emerald-200"
            >
              Normal (BMKG)
            </button>
            <button
              type="button"
              onClick={() => {
                setRefreshError(null);
                void simulateWeatherFailure('stale');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold border border-amber-200"
            >
              Kedaluwarsa (&gt; 2 jam)
            </button>
            <button
              type="button"
              onClick={() => {
                setRefreshError(null);
                void simulateWeatherFailure('sensor_mode');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold border border-slate-300"
            >
              Mode Sensor
            </button>
            <button
              type="button"
              onClick={async () => {
                await simulateWeatherFailure('timeout');
                await handleRefresh();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold border border-rose-200"
            >
              Simulasi Error Timeout 5d
            </button>
          </div>
        </div>
      )}

      {/* Banner Kedaluwarsa (> 2 jam) */}
      {isStale && !isSensorMode && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-amber-950">
                Data Prakiraan Melebihi Batas Usia ({SYSTEM_LIMITS.FORECAST_STALE_MINUTES} Menit)
              </span>
              <Badge variant="warning" size="sm">
                prakiraan kedaluwarsa
              </Badge>
            </div>
            <p className="text-amber-800 leading-relaxed">
              Sesuai §9 &amp; §13.1, data lebih tua dari 2 jam diabaikan (dianggap tidak hujan) agar penyiraman tidak tertunda oleh data usang.
            </p>
          </div>
        </div>
      )}

      {/* Banner Mode Sensor (dua penyedia gagal) */}
      {isSensorMode && (
        <div className="p-4 rounded-2xl bg-slate-100 border border-slate-300 text-slate-800 flex items-start gap-3">
          <Cpu className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-900">
                BMKG &amp; Open-Meteo Tidak Tersedia
              </span>
              <Badge variant="neutral" size="sm">
                mode sensor
              </Badge>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Kedua penyedia prakiraan gagal dihubungi. Sistem tetap berjalan mengandalkan sensor hujan lokal LM393 tanpa menunggu API.
            </p>
          </div>
        </div>
      )}

      {/* Error refresh (timeout 5 detik) */}
      {(refreshError || weatherError) && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-3 text-xs"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-rose-900">Gagal Memperbarui Prakiraan</p>
            <p className="mt-0.5">{refreshError || weatherError}</p>
          </div>
        </div>
      )}

      {/* Header Lokasi, Badge Utama, Keterangan Sumber & Tombol Perbarui */}
      <Card highlight={showRainBadge}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {isSensorMode ? (
                <Badge variant="neutral" size="lg" dot>
                  mode sensor
                </Badge>
              ) : (
                <Badge variant={showRainBadge ? 'warning' : 'success'} size="lg" dot>
                  {showRainBadge
                    ? 'Hujan diperkirakan 3 jam lagi'
                    : 'Cerah 3 jam ke depan'}
                </Badge>
              )}

              {isStale && (
                <Badge variant="warning" size="md" dot>
                  prakiraan kedaluwarsa
                </Badge>
              )}
            </div>

            <h2 className="text-base md:text-lg font-bold text-slate-800 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{weather.location_label}</span>
            </h2>

            <p className="text-xs text-slate-600">
              {isSensorMode
                ? `Sumber: Tidak tersedia (${weather.provider}) · diperbarui ${weather.age_min} menit lalu`
                : `Sumber: ${weather.provider} · diperbarui ${weather.age_min} menit lalu`}
              <span className="text-slate-400 ml-2">
                ({formatDateTimeWIB(weather.fetched_at)}) · Adm4: {weather.adm4}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-3 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Probabilitas 3j
                </span>
                <span className="font-mono font-bold text-slate-800">
                  {weather.prob !== null && weather.prob !== undefined ? `${weather.prob}%` : '-'}
                </span>
              </div>
              <div className="w-px h-7 bg-slate-200" />
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Curah Hujan (tp)
                </span>
                <span className="font-mono font-bold text-slate-800">
                  {weather.tp_mm !== null && weather.tp_mm !== undefined
                    ? `${weather.tp_mm} mm`
                    : '-'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={weatherLoading}
              className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors shadow-xs disabled:opacity-50"
            >
              {weatherLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>{weatherLoading ? 'Memperbarui...' : 'Perbarui prakiraan'}</span>
            </button>
          </div>
        </div>
      </Card>

      {/* Strip 6 Jam ke Depan */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Prakiraan 6 Jam ke Depan (WIB)
          </h3>
          <span className="text-xs text-slate-400">
            Ambang hujan: tp &ge; {AWD_THRESHOLDS.FORECAST_TP_MM} mm atau prob &ge;{' '}
            {AWD_THRESHOLDS.FORECAST_PROB_PCT}%
          </span>
        </div>

        {isSensorMode || slots6h.length === 0 ? (
          <EmptyState
            title="Strip 6 jam tidak tersedia"
            message={
              isSensorMode
                ? 'Sedang dalam mode sensor — tidak ada data prakiraan dari BMKG maupun Open-Meteo.'
                : 'Slot prakiraan 6 jam belum tersedia.'
            }
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {slots6h.map((slot, idx) => {
              const isRainSlot =
                (slot.tp_mm ?? 0) >= AWD_THRESHOLDS.FORECAST_TP_MM ||
                (slot.prob_pct ?? 0) >= AWD_THRESHOLDS.FORECAST_PROB_PCT;

              return (
                <div
                  key={`${slot.slot_time}-${idx}`}
                  className={`p-3.5 rounded-2xl border text-center flex flex-col justify-between transition-all ${
                    isRainSlot
                      ? 'bg-amber-50/70 border-amber-300'
                      : 'bg-white border-slate-200/80'
                  }`}
                >
                  <div>
                    <span className="text-xs font-mono font-bold text-slate-800 block">
                      {slot.hour_label} WIB
                    </span>
                    <div className="my-2.5 flex justify-center">
                      <WeatherSlotIcon icon={slot.icon} isRain={isRainSlot} />
                    </div>
                    <span className="text-sm font-bold text-slate-800 block font-mono">
                      {slot.temp_c.toFixed(1)} °C
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5 truncate">
                      {slot.desc_id}
                    </span>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] font-mono space-y-0.5">
                    {slot.tp_mm !== null && (
                      <div className="text-slate-600">
                        tp: <strong>{slot.tp_mm} mm</strong>
                      </div>
                    )}
                    {slot.prob_pct !== null && (
                      <div className={isRainSlot ? 'text-amber-700 font-bold' : 'text-slate-500'}>
                        prob: {slot.prob_pct}%
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Ringkasan Slot 24 Jam (per 3 jam BMKG) */}
      {!isSensorMode && slots24h.length > 0 && (
        <section>
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-3">
            Prakiraan 24 Jam (Slot 3 Jam)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {slots24h.map((slot, idx) => {
              const isRainSlot =
                (slot.tp_mm ?? 0) >= AWD_THRESHOLDS.FORECAST_TP_MM ||
                (slot.prob_pct ?? 0) >= AWD_THRESHOLDS.FORECAST_PROB_PCT;

              return (
                <div
                  key={`${slot.slot_time}-24h-${idx}`}
                  className={`p-3 rounded-2xl border text-center ${
                    isRainSlot ? 'bg-amber-50/50 border-amber-200' : 'bg-white border-slate-200/80'
                  }`}
                >
                  <span className="text-[11px] font-mono font-bold text-slate-700 block">
                    {slot.hour_label} WIB
                  </span>
                  <div className="my-2 flex justify-center">
                    <WeatherSlotIcon icon={slot.icon} isRain={isRainSlot} />
                  </div>
                  <span className="text-xs font-bold font-mono text-slate-800 block">
                    {slot.temp_c.toFixed(1)}°C
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono block mt-1">
                    {slot.tp_mm !== null ? `${slot.tp_mm} mm` : `${slot.prob_pct ?? 0}%`}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Saran Tanam Ringkas berbasis Sensor 14 Hari & Cuaca BMKG */}
      <PlantingAdviceCard isMockMode={isMockMode} />

      {/* Atribusi resmi BMKG (PRD §7) */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Atribusi sumber data: <strong className="text-slate-700">Badan Meteorologi, Klimatologi, dan Geofisika (BMKG)</strong> &amp; Open-Meteo.
        </span>
        <a
          href="https://data.bmkg.go.id/prakiraan-cuaca/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
        >
          <span>Dokumentasi resmi BMKG</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
