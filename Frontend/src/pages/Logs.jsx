import React, { useMemo, useState } from 'react';
import { useSystem } from '../context/SystemContext';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import { LoadingState, ErrorState, EmptyState } from '../components/common/StatusStates';
import { formatDateTimeWIB } from '../utils/formatters';
import { FileText, Search, RefreshCw } from 'lucide-react';

const EVENT_TYPE_META = {
  ALL: { label: 'Semua Jenis', variant: 'neutral' },
  pump_on: { label: 'pump_on', variant: 'success' },
  pump_off: { label: 'pump_off', variant: 'neutral' },
  rain: { label: 'rain', variant: 'info' },
  forecast_hold: { label: 'forecast_hold', variant: 'warning' },
  fault: { label: 'fault', variant: 'danger' },
  boot: { label: 'boot', variant: 'neutral' },
  config: { label: 'config', variant: 'info' },
  device_status: { label: 'device_status', variant: 'neutral' },
  RAIN_DETECTED: { label: 'Hujan Terdeteksi', variant: 'info' },
  PUMP_DEFERRED: { label: 'Pompa Ditunda', variant: 'warning' },
  AUTO_CUT: { label: 'Auto-Cut', variant: 'danger' },
  FAULT: { label: 'FAULT', variant: 'danger' },
  SENSOR_ERROR: { label: 'Sensor Error', variant: 'warning' },
  MANUAL_CMD: { label: 'Perintah Manual', variant: 'neutral' },
  PUMP_AUTO: { label: 'Otomatisasi Pompa', variant: 'success' },
};

const LOG_TIME_RANGES = [
  { id: 'ALL', label: 'Semua Waktu', hours: null },
  { id: '1h', label: '1 Jam Terakhir', hours: 1 },
  { id: '6h', label: '6 Jam Terakhir', hours: 6 },
  { id: '24h', label: '24 Jam Terakhir', hours: 24 },
  { id: '7d', label: '7 Hari Terakhir', hours: 24 * 7 },
];

export default function Logs() {
  const { events, eventsLoading, eventsError, loadEvents } = useSystem();
  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedRange, setSelectedRange] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredLogs = useMemo(() => {
    const rangeCfg = LOG_TIME_RANGES.find((r) => r.id === selectedRange);
    const cutoff = rangeCfg?.hours ? Date.now() - rangeCfg.hours * 3600 * 1000 : null;

    const sorted = [...events].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    return sorted.filter((item) => {
      if (cutoff && new Date(item.timestamp).getTime() < cutoff) return false;
      if (selectedType !== 'ALL' && item.type !== selectedType) return false;
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.message?.toLowerCase().includes(q) ||
        item.type?.toLowerCase().includes(q) ||
        (item.mode || '').toLowerCase().includes(q) ||
        (EVENT_TYPE_META[item.type]?.label || '').toLowerCase().includes(q)
      );
    });
  }, [events, selectedType, selectedRange, searchQuery]);

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-700" />
              <span>Log Kejadian Sistem</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Diurutkan terbaru · Seluruh waktu dalam WIB
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter jenis kejadian"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            >
              {Object.entries(EVENT_TYPE_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter rentang waktu"
              value={selectedRange}
              onChange={(e) => setSelectedRange(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            >
              {LOG_TIME_RANGES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>

            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari pesan kejadian..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
            </div>

            <button
              type="button"
              onClick={() => loadEvents()}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${eventsLoading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>
      </Card>

      {eventsLoading && events.length === 0 ? (
        <LoadingState message="Memuat log kejadian..." />
      ) : eventsError ? (
        <ErrorState
          title="Gagal memuat log kejadian"
          message={eventsError}
          onRetry={() => loadEvents()}
        />
      ) : filteredLogs.length === 0 ? (
        <EmptyState
          title="Tidak ada kejadian"
          message="Belum ada log yang cocok dengan filter jenis atau kata kunci pencarian."
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold text-[11px]">
                  <th className="py-3 px-4 whitespace-nowrap">Waktu (WIB)</th>
                  <th className="py-3 px-4 whitespace-nowrap">Jenis</th>
                  <th className="py-3 px-4">Pesan</th>
                  <th className="py-3 px-4 whitespace-nowrap">Mode</th>
                  <th className="py-3 px-4 whitespace-nowrap">Ref. Telemetry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => {
                  const meta = EVENT_TYPE_META[log.type] || {
                    label: log.type,
                    variant: 'neutral',
                  };
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {formatDateTimeWIB(log.timestamp)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge variant={meta.variant} size="sm">
                          {meta.label}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-slate-800 font-medium leading-relaxed">
                        {log.message}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {log.mode || '-'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {log.telemetry_id ?? log.id}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
