import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import { LoadingState, ErrorState, EmptyState } from '../components/common/StatusStates';
import { HISTORY_RANGES } from '../config';
import { downloadCsvFile, formatDateTimeWIB } from '../utils/formatters';
import {
  Target,
  Download,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  MinusCircle,
  Info,
} from 'lucide-react';

export default function ForecastEvaluation() {
  const [range, setRange] = useState('7d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadEvaluation = useCallback(async (selectedRange) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getForecastEvaluation(selectedRange);
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat data evaluasi prakiraan cuaca.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvaluation(range);
  }, [range, loadEvaluation]);

  const handleExportCsv = () => {
    if (!data) return;
    const headers = [
      'Waktu Slot (WIB)',
      'Penyedia',
      'Prakiraan Hujan',
      'Probabilitas (%)',
      'Curah Hujan tp (mm)',
      'Sensor Hujan Lokal',
      'Kategori (TP/FP/TN/FN)',
    ];
    const rows = data.rows.map((r) => [
      formatDateTimeWIB(r.slot_time),
      r.provider,
      r.forecast_rain ? 'Ya' : 'Tidak',
      r.prob_pct ?? '-',
      r.tp_mm ?? '-',
      r.sensor_rain ? 'Ya' : 'Tidak',
      r.outcome,
    ]);
    downloadCsvFile(
      `evaluasi_prakiraan_${range}_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Kontrol Rentang + Ekspor CSV */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Target className="w-5 h-5 text-emerald-700" />
              <span>Evaluasi Prakiraan Cuaca vs Sensor Hujan (§13.1)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan prediksi hujan API (BMKG / Open-Meteo) terhadap sensor fisik LM393
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-medium">
              {HISTORY_RANGES.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRange(tab.id)}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    range === tab.id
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
              disabled={loading || !data || data.rows.length === 0}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingState message="Menghitung metrik evaluasi prakiraan..." />
      ) : error ? (
        <ErrorState
          title="Gagal memuat evaluasi prakiraan"
          message={error}
          onRetry={() => loadEvaluation(range)}
        />
      ) : !data || data.total_samples === 0 ? (
        <EmptyState
          title="Belum ada sampel evaluasi"
          message="Belum cukup pasangan data prakiraan cuaca dan pembacaan sensor hujan pada jendela waktu ini."
        />
      ) : (
        <>
          {/* Jendela Waktu, Jumlah Sampel, Catatan Akademik & Precision/Recall */}
          <Card>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-4 border-b border-slate-100">
              <div className="space-y-2.5 text-xs min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info" size="sm">
                    Jendela Waktu: {data.window_label}
                  </Badge>
                  <Badge variant="neutral" size="sm">
                    Jumlah Sampel: {data.total_samples}
                  </Badge>
                  <span className="text-slate-500 font-mono text-[11px] bg-slate-50 border border-slate-200/80 px-2.5 py-0.5 rounded-lg">
                    {formatDateTimeWIB(data.from)} &mdash; {formatDateTimeWIB(data.to)}
                  </span>
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50/90 border border-amber-200/90 text-amber-900 font-medium">
                  <Info className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>
                    Catatan: {data.note || 'Sampel kecil, bukan klaim akurasi statistik jangka panjang.'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-center px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <span className="text-[10px] uppercase font-bold text-emerald-800 block">
                    Precision
                  </span>
                  <span className="text-2xl font-extrabold font-mono text-emerald-900">
                    {data.precision !== null ? `${data.precision}%` : '-'}
                  </span>
                </div>
                <div className="text-center px-4 py-2.5 rounded-2xl bg-sky-50 border border-sky-200">
                  <span className="text-[10px] uppercase font-bold text-sky-800 block">
                    Recall
                  </span>
                  <span className="text-2xl font-extrabold font-mono text-sky-900">
                    {data.recall !== null ? `${data.recall}%` : '-'}
                  </span>
                </div>
              </div>
            </div>

            {/* Tabel Confusion Matrix Ringkas: TP, FP, TN, FN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    True Positive (TP)
                  </span>
                  <span className="text-lg font-mono font-extrabold text-emerald-900">
                    {data.tp}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Prakiraan hujan &amp; sensor mendeteksi hujan. Air dihemat tepat waktu.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    False Positive (FP)
                  </span>
                  <span className="text-lg font-mono font-extrabold text-amber-900">
                    {data.fp}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Prakiraan hujan tetapi ternyata kering. Penyiraman tertunda sementara.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <MinusCircle className="w-4 h-4 text-slate-500" />
                    True Negative (TN)
                  </span>
                  <span className="text-lg font-mono font-extrabold text-slate-800">
                    {data.tn}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Prakiraan cerah &amp; lapangan tidak hujan. Irigasi berjalan normal.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                    <AlertOctagon className="w-4 h-4 text-rose-600" />
                    False Negative (FN)
                  </span>
                  <span className="text-lg font-mono font-extrabold text-rose-900">
                    {data.fn}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Prakiraan cerah tetapi ternyata hujan. Pompa sempat berisiko menyala.
                </p>
              </div>
            </div>
          </Card>

          {/* Tabel Rincian Pasangan Sampel */}
          <Card className="p-0 overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-sm">
                Rincian Sampel Evaluasi
              </h3>
              <span className="text-xs text-slate-400">
                Precision = TP/(TP+FP) · Recall = TP/(TP+FN)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold text-[10px]">
                    <th className="py-3 px-4">Waktu (WIB)</th>
                    <th className="py-3 px-4">Penyedia</th>
                    <th className="py-3 px-4">Prakiraan</th>
                    <th className="py-3 px-4">Prob / tp</th>
                    <th className="py-3 px-4">Sensor Hujan</th>
                    <th className="py-3 px-4">Hasil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {formatDateTimeWIB(row.slot_time)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-700">
                        {row.provider}
                      </td>
                      <td className="py-2.5 px-4">
                        <Badge variant={row.forecast_rain ? 'warning' : 'success'} size="sm">
                          {row.forecast_rain ? 'Hujan' : 'Cerah'}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {row.prob_pct ?? '-'}% / {row.tp_mm ?? '-'} mm
                      </td>
                      <td className="py-2.5 px-4">
                        <Badge variant={row.sensor_rain ? 'info' : 'neutral'} size="sm">
                          {row.sensor_rain ? 'Hujan' : 'Kering'}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-4">
                        <Badge
                          variant={
                            row.outcome === 'TP'
                              ? 'success'
                              : row.outcome === 'FP'
                              ? 'warning'
                              : row.outcome === 'FN'
                              ? 'danger'
                              : 'neutral'
                          }
                          size="sm"
                        >
                          {row.outcome}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
