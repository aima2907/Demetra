import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../api';
import Card from '../common/Card';
import Badge from '../common/Badge';
import { Sprout, Info, AlertCircle, Loader2, RefreshCw } from 'lucide-react';

export default function PlantingAdviceCard({ isMockMode = false }) {
  const [phase, setPhase] = useState('VEGETATIF');
  const [advice, setAdvice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAdvice = useCallback(async (selectedPhase) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getPlantingAdvice(isMockMode ? selectedPhase : undefined);
      setAdvice(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat saran tanam.');
    } finally {
      setLoading(false);
    }
  }, [isMockMode]);

  useEffect(() => {
    void loadAdvice(phase);
  }, [phase, loadAdvice]);

  return (
    <Card>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success" size="sm">
                Saran
              </Badge>
              {advice && (
                <Badge variant="neutral" size="sm">
                  {advice.crop} · Fase {advice.phase_label}
                </Badge>
              )}
            </div>
            <h3 className="text-base font-bold text-slate-800 mt-1">
              Saran Waktu Tanam &amp; Strategi Air PADI (Tren 14 Hari)
            </h3>
          </div>
        </div>

        {isMockMode && (
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="mock-phase-select" className="text-slate-500 font-medium">
              Simulasi Fase:
            </label>
            <select
              id="mock-phase-select"
              value={phase}
              onChange={(e) => setPhase(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
            >
              <option value="PERSIAPAN_LAHAN">Persiapan Lahan</option>
              <option value="VEGETATIF">Vegetatif Aktif</option>
              <option value="GENERATIF">Generatif</option>
              <option value="PASCA_PANEN">Pasca Panen</option>
            </select>
          </div>
        )}
      </div>

      <div className="pt-4">
        {loading ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
            <span>Menganalisis tren 14 hari...</span>
          </div>
        ) : error ? (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </span>
            <button
              type="button"
              onClick={() => loadAdvice(phase)}
              className="px-2.5 py-1 rounded-lg bg-rose-700 text-white font-semibold inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Coba Lagi</span>
            </button>
          </div>
        ) : !advice ? (
          <p className="py-4 text-xs text-slate-500 text-center">
            Data tren 14 hari belum cukup untuk menyusun saran tanam.
          </p>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="font-bold text-slate-700 block mb-1">
                  Saran Waktu Tanam (PADI):
                </span>
                <p className="text-slate-600 leading-relaxed">
                  {advice.planting_time_advice}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="font-bold text-slate-700 block mb-1">
                  Strategi Air Demetra:
                </span>
                <p className="text-slate-600 leading-relaxed">
                  {advice.water_strategy}
                </p>
              </div>
            </div>

            {/* Saran rotasi palawija HANYA muncul pada fase pasca panen */}
            {advice.phase === 'PASCA_PANEN' && advice.palawija_rotation && (
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-950">
                <span className="font-bold block mb-0.5">
                  Saran Rotasi Palawija (Pasca Panen):
                </span>
                <p className="leading-relaxed">{advice.palawija_rotation}</p>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-2 text-[11px] text-slate-500">
              <div>
                <span className="font-semibold text-slate-700">Alasan singkat: </span>
                <span>{advice.short_reason}</span>
                <span className="mx-2 text-slate-300">|</span>
                <span className="font-semibold text-slate-700">Sumber data: </span>
                <span>{advice.data_source}</span>
              </div>

              <span className="inline-flex items-center gap-1 text-slate-500 italic shrink-0">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{advice.disclaimer || 'saran umum, bukan pengganti penyuluh pertanian'}</span>
              </span>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
