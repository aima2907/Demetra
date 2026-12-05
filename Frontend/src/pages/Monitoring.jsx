import React, { useEffect, useState } from 'react';
import { apiClient } from '../api';
import { useSystem } from '../context/SystemContext';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import { LoadingState, ErrorState, EmptyState } from '../components/common/StatusStates';
import { formatSignedLevelCm, formatTimeWIB } from '../utils/formatters';
import { AWD_THRESHOLDS, SYSTEM_LIMITS } from '../config';
import { Droplet, Layers, CloudRain, Thermometer, AlertCircle } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';

export default function Monitoring() {
  const { telemetry, telemetryLoading, telemetryError, settings, reloadAll } = useSystem();
  const [selectedChart, setSelectedChart] = useState('both');
  const [recentPoints, setRecentPoints] = useState([]);

  useEffect(() => {
    apiClient
      .getHistory('6h')
      .then((res) => setRecentPoints(res.points || []))
      .catch(() => setRecentPoints([]));
  }, [telemetry?.timestamp]);

  if (telemetryLoading && !telemetry) {
    return <LoadingState message="Memuat monitoring 4 sensor fisik..." />;
  }

  if (telemetryError && !telemetry) {
    return (
      <ErrorState
        title="Gagal memuat monitoring sensor"
        message={telemetryError}
        onRetry={reloadAll}
      />
    );
  }

  if (!telemetry) {
    return <EmptyState title="Data sensor belum tersedia" />;
  }

  const thresholds = settings.thresholds;
  const calibration = settings.calibration;
  const isOffline = telemetry.device_status === 'OFFLINE';
  const isFault = telemetry.state === 'FAULT';
  const chartData = recentPoints.map((p) => ({
    ...p,
    timeWib: formatTimeWIB(p.timestamp).replace(' WIB', ''),
  }));

  return (
    <div className="space-y-6">
      {(isFault || telemetry.level_cm === null) && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
          <div className="text-xs">
            <h4 className="font-bold text-rose-900">Anomali Sensor Terdeteksi</h4>
            <p className="mt-0.5 text-rose-700">
              {telemetry.fault || telemetry.reason}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* HC-SR04 */}
        <Card className={isOffline ? 'opacity-55' : ''}>
          <div className="flex items-start justify-between mb-2">
            <div className="p-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-100">
              <Droplet className="w-5 h-5" />
            </div>
            <Badge
              variant={isOffline ? 'neutral' : telemetry.level_cm === null ? 'danger' : 'success'}
              size="sm"
            >
              {isOffline ? 'OFFLINE' : telemetry.level_cm === null ? 'ERROR' : 'NORMAL'}
            </Badge>
          </div>
          <h3 className="font-bold text-slate-800 text-sm">HC-SR04</h3>
          <p className="text-[11px] text-slate-400">Ultrasonik Tabung Demetra</p>
          <div className="mt-3 flex items-baseline gap-1">
            <span className="text-3xl font-extrabold text-slate-800 font-mono">
              {isOffline ? '-' : formatSignedLevelCm(telemetry.level_cm, 1)}
            </span>
            <span className="text-sm text-slate-400">cm</span>
          </div>
          {!isOffline && telemetry.level_cm !== null && telemetry.level_cm < 0 && (
            <p className="text-[11px] text-rose-600 font-semibold mt-0.5">
              di bawah permukaan tanah
            </p>
          )}
          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
            <div className="flex justify-between">
              <span>Offset Dasar:</span>
              <span className="font-mono text-slate-700">{calibration.offset_dasar} cm</span>
            </div>
            <div className="flex justify-between">
              <span>Waktu Baca:</span>
              <span className="font-mono text-slate-700">
                {formatTimeWIB(telemetry.sensor_timestamps?.hc_sr04 || telemetry.timestamp)}
              </span>
            </div>
          </div>
        </Card>

        {/* Soil Moisture */}
        <Card className={isOffline ? 'opacity-55' : ''}>
          <div className="flex items-start justify-between mb-2">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-100">
              <Layers className="w-5 h-5" />
            </div>
            <Badge variant={isOffline ? 'neutral' : 'success'} size="sm">
              {isOffline ? 'OFFLINE' : 'NORMAL'}
            </Badge>
          </div>
          <h3 className="font-bold text-slate-800 text-sm">Capacitive Soil v1.2</h3>
          <p className="text-[11px] text-slate-400">Kelembapan Tanah</p>
          <div className="mt-3 flex items-baseline gap-1">
            <span className="text-3xl font-extrabold text-slate-800 font-mono">
              {isOffline || telemetry.soil_pct === null ? '-' : telemetry.soil_pct.toFixed(1)}
            </span>
            <span className="text-sm text-slate-400">%</span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
            <div className="flex justify-between">
              <span>Batas Kering:</span>
              <span className="font-mono text-slate-700">&lt; {thresholds.soil_dry_pct}%</span>
            </div>
            <div className="flex justify-between">
              <span>ADC Mentah:</span>
              <span className="font-mono text-slate-700">{telemetry.raw?.soil_adc ?? '-'}</span>
            </div>
            <div className="flex justify-between">
              <span>Waktu Baca:</span>
              <span className="font-mono text-slate-700">
                {formatTimeWIB(telemetry.sensor_timestamps?.soil_moisture || telemetry.timestamp)}
              </span>
            </div>
          </div>
        </Card>

        {/* Raindrop */}
        <Card className={isOffline ? 'opacity-55' : ''}>
          <div className="flex items-start justify-between mb-2">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100">
              <CloudRain className="w-5 h-5" />
            </div>
            <Badge variant={isOffline ? 'neutral' : telemetry.rain ? 'info' : 'success'} size="sm">
              {isOffline ? 'OFFLINE' : telemetry.rain ? 'HUJAN' : 'KERING'}
            </Badge>
          </div>
          <h3 className="font-bold text-slate-800 text-sm">Raindrop LM393</h3>
          <p className="text-[11px] text-slate-400">Detektor Hujan</p>
          <div className="mt-3">
            <span className="text-2xl font-extrabold text-slate-800">
              {isOffline ? '-' : telemetry.rain ? 'Ya (Hujan)' : 'Tidak'}
            </span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
            <div className="flex justify-between">
              <span>Skala AO:</span>
              <span className="font-mono text-slate-700">{telemetry.rain_ao_pct}%</span>
            </div>
            <div className="flex justify-between">
              <span>Ambang Hujan:</span>
              <span className="font-mono text-slate-700">&gt; {AWD_THRESHOLDS.RAIN_AO_THRESHOLD_PCT}%</span>
            </div>
            <div className="flex justify-between">
              <span>Waktu Baca:</span>
              <span className="font-mono text-slate-700">
                {formatTimeWIB(telemetry.sensor_timestamps?.raindrop || telemetry.timestamp)}
              </span>
            </div>
          </div>
        </Card>

        {/* DHT11 */}
        <Card className={isOffline ? 'opacity-55' : ''}>
          <div className="flex items-start justify-between mb-2">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100">
              <Thermometer className="w-5 h-5" />
            </div>
            <Badge variant={isOffline ? 'neutral' : 'success'} size="sm">
              {isOffline ? 'OFFLINE' : 'NORMAL'}
            </Badge>
          </div>
          <h3 className="font-bold text-slate-800 text-sm">DHT11</h3>
          <p className="text-[11px] text-slate-400">Suhu & Kelembapan Udara</p>
          <div className="mt-3 flex items-baseline gap-3">
            <div>
              <span className="text-2xl font-extrabold text-slate-800 font-mono">
                {isOffline || telemetry.temp_c === null ? '-' : telemetry.temp_c.toFixed(1)}
              </span>
              <span className="text-xs text-slate-400 ml-0.5">°C</span>
            </div>
            <span className="text-slate-300">|</span>
            <div>
              <span className="text-2xl font-extrabold text-slate-800 font-mono">
                {isOffline || telemetry.rh_pct === null ? '-' : telemetry.rh_pct.toFixed(0)}
              </span>
              <span className="text-xs text-slate-400 ml-0.5">%RH</span>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
            <div className="flex justify-between">
              <span>RSSI WiFi:</span>
              <span className="font-mono text-slate-700">{telemetry.rssi} dBm</span>
            </div>
            <div className="flex justify-between">
              <span>Waktu Baca:</span>
              <span className="font-mono text-slate-700">
                {formatTimeWIB(telemetry.sensor_timestamps?.dht11 || telemetry.timestamp)}
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* Ringkasan Grafik 6 Jam */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-800">Grafik 6 Jam Terakhir</h2>
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl text-xs font-medium">
            {[
              { id: 'both', label: 'Keduanya' },
              { id: 'water', label: 'Level Air' },
              { id: 'soil', label: 'Tanah' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedChart(tab.id)}
                className={`px-3 py-1.5 rounded-lg ${
                  selectedChart === tab.id ? 'bg-white text-emerald-800 font-bold shadow-xs' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {(selectedChart === 'both' || selectedChart === 'water') && (
          <Card>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="timeWib" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <YAxis
                    domain={[SYSTEM_LIMITS.HISTORY_LEVEL_MIN_CM, SYSTEM_LIMITS.HISTORY_LEVEL_MAX_CM]}
                    tick={{ fontSize: 10, fill: '#94a3b8' }}
                  />
                  <Tooltip />
                  <ReferenceLine y={0} stroke="#64748b" />
                  <ReferenceLine y={thresholds.fill_on_cm} stroke="#0284c7" strokeDasharray="4 4" />
                  <ReferenceLine y={thresholds.fill_off_cm} stroke="#16a34a" strokeDasharray="4 4" />
                  <ReferenceLine y={thresholds.drain_on_cm} stroke="#d97706" strokeDasharray="4 4" />
                  <Area
                    type="monotone"
                    dataKey="level_cm"
                    stroke="#0284c7"
                    fill="#bae6fd"
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        {(selectedChart === 'both' || selectedChart === 'soil') && (
          <Card>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="timeWib" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <Tooltip />
                  <ReferenceLine y={thresholds.soil_dry_pct} stroke="#d97706" strokeDasharray="4 4" />
                  <Area
                    type="monotone"
                    dataKey="soil_pct"
                    stroke="#d97706"
                    fill="#fde68a"
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
      </section>
    </div>
  );
}
