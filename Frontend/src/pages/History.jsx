import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../api';
import { useSystem } from '../context/SystemContext';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import { LoadingState, ErrorState, EmptyState } from '../components/common/StatusStates';
import {
  downloadCsvFile,
  formatDateTimeWIB,
  formatDateWIB,
  formatShortTimeWIB,
  formatSignedLevelCm,
} from '../utils/formatters';
import { HISTORY_RANGES, SYSTEM_LIMITS } from '../config';
import {
  History as HistoryIcon,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  Droplet,
  Layers,
  Thermometer,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';

function computePumpIntervals(points) {
  const fillAreas = [];
  const drainAreas = [];

  let fillStart = null;
  let drainStart = null;

  points.forEach((pt, idx) => {
    const label = pt.xLabel;
    if (pt.pump_in && !fillStart) fillStart = label;
    if (!pt.pump_in && fillStart) {
      fillAreas.push({ x1: fillStart, x2: points[Math.max(0, idx - 1)].xLabel });
      fillStart = null;
    }

    if (pt.pump_out && !drainStart) drainStart = label;
    if (!pt.pump_out && drainStart) {
      drainAreas.push({ x1: drainStart, x2: points[Math.max(0, idx - 1)].xLabel });
      drainStart = null;
    }
  });

  if (fillStart && points.length > 0) {
    fillAreas.push({ x1: fillStart, x2: points[points.length - 1].xLabel });
  }
  if (drainStart && points.length > 0) {
    drainAreas.push({ x1: drainStart, x2: points[points.length - 1].xLabel });
  }

  return { fillAreas, drainAreas };
}

export default function History() {
  const { settings } = useSystem();
  const thresholds = settings.thresholds;

  const [timeRange, setTimeRange] = useState('24h');
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const loadHistory = useCallback(async (range) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getHistory(range);
      setPoints(res.points || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat telemetri.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory(timeRange);
  }, [timeRange, loadHistory]);

  const chartPoints = useMemo(() => {
    return points.map((pt) => ({
      ...pt,
      xLabel:
        timeRange === '7d'
          ? `${formatDateWIB(pt.timestamp)} ${formatShortTimeWIB(pt.timestamp)}`
          : formatShortTimeWIB(pt.timestamp),
    }));
  }, [points, timeRange]);

  const { fillAreas, drainAreas } = useMemo(
    () => computePumpIntervals(chartPoints),
    [chartPoints]
  );

  const tableRows = useMemo(() => {
    return [...chartPoints]
      .reverse()
      .filter((item) => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (
          formatDateTimeWIB(item.timestamp).toLowerCase().includes(q) ||
          (item.reason || '').toLowerCase().includes(q) ||
          String(item.level_cm ?? 'offline').toLowerCase().includes(q) ||
          String(item.soil_pct ?? 'offline').toLowerCase().includes(q)
        );
      });
  }, [chartPoints, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(tableRows.length / itemsPerPage));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return tableRows.slice(start, start + itemsPerPage);
  }, [tableRows, currentPage]);

  const handleExportCsv = () => {
    const headers = [
      'Waktu (WIB)',
      'Level Air (cm)',
      'Kelembapan Tanah (%)',
      'Hujan',
      'Suhu (°C)',
      'RH (%)',
      'Pompa Isi',
      'Pompa Buang',
      'Status Perangkat',
      'Catatan',
    ];
    const rows = points.map((p) => [
      formatDateTimeWIB(p.timestamp),
      p.offline || p.level_cm === null ? 'OFFLINE' : p.level_cm,
      p.offline || p.soil_pct === null ? 'OFFLINE' : p.soil_pct,
      p.rain === null ? 'OFFLINE' : p.rain ? 'Ya' : 'Tidak',
      p.temp_c ?? 'OFFLINE',
      p.rh_pct ?? 'OFFLINE',
      p.pump_in ? 'ON' : 'OFF',
      p.pump_out ? 'ON' : 'OFF',
      p.offline ? 'OFFLINE' : 'ONLINE',
      p.reason || '-',
    ]);
    downloadCsvFile(`riwayat_awd_${timeRange}_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      {/* Filter & Export Bar */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <HistoryIcon className="w-5 h-5 text-emerald-700" />
              <span>Riwayat Sensor & Periode Pompa</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seluruh waktu dalam WIB · Celah pada grafik menandakan perangkat offline (tanpa garis palsu)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-medium">
              {HISTORY_RANGES.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setTimeRange(tab.id);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    timeRange === tab.id
                      ? 'bg-white text-emerald-800 font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={loading || points.length === 0}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all shadow-xs disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV ({HISTORY_RANGES.find((r) => r.id === timeRange)?.label})</span>
            </button>
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingState message="Memuat data riwayat grafik..." />
      ) : error ? (
        <ErrorState
          title="Gagal memuat riwayat"
          message={error}
          onRetry={() => loadHistory(timeRange)}
        />
      ) : chartPoints.length === 0 ? (
        <EmptyState
          title="Belum ada data riwayat"
          message="Tidak ditemukan catatan sensor pada rentang waktu yang dipilih."
        />
      ) : (
        <>
          {/* Legenda Area Pompa ON */}
          <div className="flex flex-wrap items-center gap-4 px-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-sky-500/25 border border-sky-400" />
              <span>Area Biru: Pompa Isi ON</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-amber-500/25 border border-amber-400" />
              <span>Area Kuning: Pompa Buang ON</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-slate-500" />
              <span>Garis 0 cm: Permukaan tanah (nilai di bawahnya negatif)</span>
            </span>
          </div>

          {/* Grafik */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Level Air */}
            <Card>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Droplet className="w-4 h-4 text-sky-600" />
                  <h3 className="font-bold text-slate-800 text-sm">
                    Grafik Level Air (cm) — Mendukung Negatif
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400 font-mono">
                  {HISTORY_RANGES.find((r) => r.id === timeRange)?.label}
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartPoints} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="xLabel" tick={{ fontSize: 10, fill: '#94a3b8' }} minTickGap={24} />
                    <YAxis
                      domain={[SYSTEM_LIMITS.HISTORY_LEVEL_MIN_CM, SYSTEM_LIMITS.HISTORY_LEVEL_MAX_CM]}
                      tick={{ fontSize: 10, fill: '#94a3b8' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        fontSize: '11px',
                      }}
                      formatter={(val) =>
                        val === null || val === undefined
                          ? ['Offline (tidak ada data)', 'Level Air']
                          : [`${formatSignedLevelCm(val, 2)} cm`, 'Level Air']
                      }
                    />

                    {fillAreas.map((a, idx) => (
                      <ReferenceArea
                        key={`fill-w-${idx}`}
                        x1={a.x1}
                        x2={a.x2}
                        fill="#0ea5e9"
                        fillOpacity={0.14}
                      />
                    ))}
                    {drainAreas.map((a, idx) => (
                      <ReferenceArea
                        key={`drain-w-${idx}`}
                        x1={a.x1}
                        x2={a.x2}
                        fill="#f59e0b"
                        fillOpacity={0.16}
                      />
                    ))}

                    <ReferenceLine y={0} stroke="#64748b" strokeWidth={1.2} />
                    <ReferenceLine y={thresholds.fill_on_cm} stroke="#0284c7" strokeDasharray="4 4" />
                    <ReferenceLine y={thresholds.fill_off_cm} stroke="#16a34a" strokeDasharray="4 4" />
                    <ReferenceLine y={thresholds.drain_on_cm} stroke="#d97706" strokeDasharray="4 4" />

                    <Line
                      type="monotone"
                      dataKey="level_cm"
                      stroke="#0284c7"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 text-[11px] text-slate-400 flex flex-wrap justify-between gap-2">
                <span>Isi ON: {thresholds.fill_on_cm} cm</span>
                <span>Target: {thresholds.fill_off_cm} cm</span>
                <span>Buang ON: {thresholds.drain_on_cm} cm</span>
              </div>
            </Card>

            {/* Kelembapan Tanah */}
            <Card>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-600" />
                  <h3 className="font-bold text-slate-800 text-sm">
                    Grafik Kelembapan Tanah (%)
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400 font-mono">
                  {HISTORY_RANGES.find((r) => r.id === timeRange)?.label}
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartPoints} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="xLabel" tick={{ fontSize: 10, fill: '#94a3b8' }} minTickGap={24} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        fontSize: '11px',
                      }}
                      formatter={(val) =>
                        val === null || val === undefined
                          ? ['Offline (tidak ada data)', 'Kelembapan Tanah']
                          : [`${val}%`, 'Kelembapan Tanah']
                      }
                    />

                    {fillAreas.map((a, idx) => (
                      <ReferenceArea
                        key={`fill-s-${idx}`}
                        x1={a.x1}
                        x2={a.x2}
                        fill="#0ea5e9"
                        fillOpacity={0.12}
                      />
                    ))}
                    {drainAreas.map((a, idx) => (
                      <ReferenceArea
                        key={`drain-s-${idx}`}
                        x1={a.x1}
                        x2={a.x2}
                        fill="#f59e0b"
                        fillOpacity={0.14}
                      />
                    ))}

                    <ReferenceLine
                      y={thresholds.soil_dry_pct}
                      stroke="#d97706"
                      strokeDasharray="4 4"
                    />
                    <Line
                      type="monotone"
                      dataKey="soil_pct"
                      stroke="#d97706"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 text-[11px] text-slate-400 flex justify-between">
                <span>Batas Kering: &lt; {thresholds.soil_dry_pct}%</span>
                <span>Lembap: &ge; {thresholds.soil_dry_pct}%</span>
              </div>
            </Card>
          </div>

          {/* Grafik Suhu (°C) & Kelembapan Udara RH (%) — PRD §10 */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Thermometer className="w-4 h-4 text-rose-600" />
                <h3 className="font-bold text-slate-800 text-sm">
                  Grafik Suhu Udara (°C) &amp; Kelembapan Relatif RH (%)
                </h3>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                {HISTORY_RANGES.find((r) => r.id === timeRange)?.label}
              </span>
            </div>

            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartPoints} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="xLabel" tick={{ fontSize: 10, fill: '#94a3b8' }} minTickGap={24} />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '11px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="temp_c"
                    name="Suhu (°C)"
                    stroke="#e11d48"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="rh_pct"
                    name="RH (%)"
                    stroke="#0f766e"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 text-[11px] text-slate-400 flex flex-wrap gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t-2 border-rose-600" />
                <span>Suhu (°C)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t-2 border-teal-700" />
                <span>Kelembapan Udara RH (%)</span>
              </span>
            </div>
          </Card>

          {/* Tabel Data */}
          <Card>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h3 className="font-bold text-slate-800 text-sm">
                Rincian Sampel Riwayat ({tableRows.length} titik)
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Cari waktu, nilai, catatan..."
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
              </div>
            </div>

            {tableRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Tidak ada baris yang cocok dengan kata kunci pencarian.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400 uppercase font-semibold text-[10px]">
                        <th className="py-2.5 px-3">Waktu (WIB)</th>
                        <th className="py-2.5 px-3">Level Air</th>
                        <th className="py-2.5 px-3">Tanah</th>
                        <th className="py-2.5 px-3">Pompa Isi</th>
                        <th className="py-2.5 px-3">Pompa Buang</th>
                        <th className="py-2.5 px-3">Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedRows.map((row) => (
                        <tr
                          key={row.id}
                          className={row.offline ? 'bg-slate-50/80 text-slate-400' : 'hover:bg-slate-50/80'}
                        >
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {formatDateTimeWIB(row.timestamp)}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold">
                            {row.offline || row.level_cm === null ? (
                              <Badge variant="neutral" size="sm">Offline</Badge>
                            ) : (
                              <span className={row.level_cm < 0 ? 'text-rose-700' : 'text-sky-700'}>
                                {formatSignedLevelCm(row.level_cm, 2)} cm
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-amber-700">
                            {row.offline || row.soil_pct === null ? '-' : `${row.soil_pct}%`}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge variant={row.pump_in ? 'info' : 'neutral'} size="sm">
                              {row.pump_in ? 'ON' : 'OFF'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge variant={row.pump_out ? 'warning' : 'neutral'} size="sm">
                              {row.pump_out ? 'ON' : 'OFF'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{row.reason || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Menampilkan {(currentPage - 1) * itemsPerPage + 1} -{' '}
                    {Math.min(currentPage * itemsPerPage, tableRows.length)} dari {tableRows.length} baris
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-medium text-slate-700">
                      Hal. {currentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
