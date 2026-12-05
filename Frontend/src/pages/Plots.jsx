import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api';
import { useSystem } from '../context/SystemContext';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import { LoadingState, ErrorState } from '../components/common/StatusStates';
import { formatDateTimeWIB } from '../utils/formatters';
import { Sprout, BookOpen, CheckCircle2, AlertTriangle, HelpCircle, StopCircle, Play } from 'lucide-react';

const VERDICT_META = {
  'layak dipertimbangkan': { variant: 'success', icon: CheckCircle2 },
  'ada syarat': { variant: 'warning', icon: AlertTriangle },
  'data belum cukup': { variant: 'neutral', icon: HelpCircle },
};

export default function Plots() {
  const { seasonState, setSeasonStateDirect, reloadSeason, loadEvents } = useSystem();
  const [profile, setProfile] = useState(null);
  const [recommendations, setRecommendations] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [mutatingSeason, setMutatingSeason] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [openRefs, setOpenRefs] = useState({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, rec] = await Promise.all([
        apiClient.getPlotProfile('petak-1'),
        apiClient.getPlotRecommendations('petak-1'),
        reloadSeason(),
      ]);
      setProfile(p);
      setRecommendations(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data petak & tanaman.');
    } finally {
      setLoading(false);
    }
  }, [reloadSeason]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveAndCompare = async (e) => {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    setComparing(true);
    setFeedback(null);
    try {
      const updated = await apiClient.updatePlotProfile(profile.id, profile);
      setProfile(updated);
      const rec = await apiClient.getPlotRecommendations(profile.id, updated);
      setRecommendations(rec);
      setFeedback('Profil petak disimpan & perbandingan 4 tanaman diperbarui (tidak mengubah musim aktif maupun pompa).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membandingkan pilihan tanaman.');
    } finally {
      setSavingProfile(false);
      setComparing(false);
    }
  };

  const handleCompareOnly = async () => {
    if (!profile) return;
    setComparing(true);
    setFeedback(null);
    try {
      const rec = await apiClient.getPlotRecommendations(profile.id, profile);
      setRecommendations(rec);
      setFeedback('Perbandingan pilihan musim depan selesai (bebas efek terhadap musim aktif & pompa).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membandingkan tanaman.');
    } finally {
      setComparing(false);
    }
  };

  const handleStartSeason = async (cropId) => {
    if (!seasonState) return;
    setMutatingSeason(true);
    setFeedback(null);
    try {
      const nextSeason = await apiClient.updateSeasonState(profile?.id || 'petak-1', {
        action: 'start_season',
        crop_id: cropId,
        previous_version: seasonState.season_version,
      });
      setSeasonStateDirect(nextSeason);
      await loadEvents();
      setFeedback(`Musim tanam dimulai: ${nextSeason.active_crop_label} (versi musim v${nextSeason.season_version}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulai musim tanam.');
    } finally {
      setMutatingSeason(false);
    }
  };

  const handleEndSeason = async () => {
    if (!seasonState) return;
    setMutatingSeason(true);
    setFeedback(null);
    try {
      const nextSeason = await apiClient.updateSeasonState(profile?.id || 'petak-1', {
        action: 'end_season',
        previous_version: seasonState.season_version,
      });
      setSeasonStateDirect(nextSeason);
      await loadEvents();
      setFeedback('Musim diakhiri: kedua pompa dimatikan & kebijakan petak dikosongkan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengakhiri musim.');
    } finally {
      setMutatingSeason(false);
    }
  };

  if (loading && !profile) {
    return <LoadingState message="Memuat profil petak & perbandingan tanaman..." />;
  }

  if (error && !profile) {
    return <ErrorState title="Gagal memuat halaman Petak & Tanaman" message={error} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6">
      {/* Status Musim Aktif vs Kebijakan Terkonfirmasi Perangkat (§3, §9, §10) */}
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="neutral" size="md">
                Konteks Alat: {seasonState?.deployment_context === 'LAPANGAN' ? 'Lapangan' : 'Miniatur (Bak Demo)'}
              </Badge>
              <Badge variant={seasonState?.active_crop ? 'success' : 'neutral'} size="md">
                Tanaman Dicatat Petani: {seasonState?.active_crop_label || 'Petak kosong'}
              </Badge>
              <Badge variant={seasonState?.confirmed_crop_policy ? 'info' : 'neutral'} size="md">
                Kebijakan Terkonfirmasi Perangkat: {seasonState?.confirmed_crop_policy || 'Kosong'} (v{seasonState?.season_version ?? 1})
              </Badge>
            </div>
            <p className="text-xs text-zinc-600">
              Perangkat tujuan: <span className="font-mono font-semibold">{seasonState?.device_id || 'sawah01'}</span> ·
              Telemetri bak demo miniatur tidak dicampur ke dalam penilaian profil petak di bawah.
            </p>
          </div>

          <button
            type="button"
            onClick={handleEndSeason}
            disabled={mutatingSeason || !seasonState?.active_crop}
            className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-900 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed self-start"
          >
            <StopCircle className="w-4 h-4" />
            <span>Akhiri musim</span>
          </button>
        </div>
      </Card>

      {feedback && (
        <div role="status" className="p-3 rounded-md bg-emerald-50 border border-emerald-300 text-xs text-emerald-950 font-medium">
          {feedback}
        </div>
      )}

      {/* Form Profil Petak (§3 & §10) */}
      {profile && (
        <Card>
          <form onSubmit={handleSaveAndCompare} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
              <div>
                <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                  <Sprout className="w-4 h-4 text-emerald-800" />
                  <span>Profil Petak &amp; Rencana Musim</span>
                </h2>
                <p className="text-xs text-zinc-600">
                  Jawaban &ldquo;belum tahu&rdquo; sah — sistem akan menandai data belum cukup dan mengajukan pertanyaan lanjutan.
                </p>
              </div>
              <span className="text-[11px] text-zinc-500 tabular-nums">
                Diperbarui: {formatDateTimeWIB(profile.updated_at)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label htmlFor="plot-name" className="block font-semibold text-zinc-800 mb-1">
                  Nama Petak
                </label>
                <input
                  id="plot-name"
                  type="text"
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="plot-village" className="block font-semibold text-zinc-800 mb-1">
                  Desa / Kecamatan
                </label>
                <input
                  id="plot-village"
                  type="text"
                  value={profile.village_name}
                  onChange={(e) => setProfile({ ...profile, village_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="plot-adm4" className="block font-semibold text-zinc-800 mb-1">
                  Kode ADM4 Desa
                </label>
                <input
                  id="plot-adm4"
                  type="text"
                  value={profile.adm4}
                  onChange={(e) => setProfile({ ...profile, adm4: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                />
              </div>

              <div>
                <label htmlFor="plot-lat" className="block font-semibold text-zinc-800 mb-1">
                  Latitude / Longitude
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    id="plot-lat"
                    type="number"
                    step="0.0001"
                    value={profile.latitude}
                    onChange={(e) => setProfile({ ...profile, latitude: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-md border border-zinc-300 bg-[#fafaf8] tabular-nums"
                  />
                  <input
                    aria-label="Longitude"
                    type="number"
                    step="0.0001"
                    value={profile.longitude}
                    onChange={(e) => setProfile({ ...profile, longitude: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-md border border-zinc-300 bg-[#fafaf8] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="plot-month" className="block font-semibold text-zinc-800 mb-1">
                  Bulan Rencana Tanam
                </label>
                <input
                  id="plot-month"
                  type="month"
                  value={profile.planned_month}
                  onChange={(e) => setProfile({ ...profile, planned_month: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="plot-context" className="block font-semibold text-zinc-800 mb-1">
                  Konteks Pemasangan Alat
                </label>
                <select
                  id="plot-context"
                  value={profile.deployment_context}
                  onChange={(e) => setProfile({ ...profile, deployment_context: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="MINIATUR">Miniatur (Bak Demo)</option>
                  <option value="LAPANGAN">Lapangan (Terpasang di Petak)</option>
                </select>
              </div>

              <div>
                <label htmlFor="plot-irrigation" className="block font-semibold text-zinc-800 mb-1">
                  Ketersediaan Irigasi Selama Musim
                </label>
                <select
                  id="plot-irrigation"
                  value={profile.irrigation_availability}
                  onChange={(e) => setProfile({ ...profile, irrigation_availability: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="cukup">Cukup sepanjang musim</option>
                  <option value="terbatas">Terbatas / bergiliran</option>
                  <option value="tidak_ada">Tidak ada (tadah hujan)</option>
                  <option value="belum_tahu">Belum tahu</option>
                </select>
              </div>

              <div>
                <label htmlFor="plot-drainage" className="block font-semibold text-zinc-800 mb-1">
                  Kemampuan Mengalirkan Genangan Pascahujan
                </label>
                <select
                  id="plot-drainage"
                  value={profile.drainage_capability}
                  onChange={(e) => setProfile({ ...profile, drainage_capability: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="baik">Baik (cepat surut)</option>
                  <option value="sedang">Sedang</option>
                  <option value="buruk">Buruk (sering tergenang)</option>
                  <option value="belum_tahu">Belum tahu</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={savingProfile || comparing}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingProfile ? 'Menyimpan...' : 'Simpan Profil & Bandingkan Pilihan Musim Depan'}
              </button>
              <button
                type="button"
                onClick={handleCompareOnly}
                disabled={comparing}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold disabled:opacity-50"
              >
                Bandingkan pilihan musim depan (tanpa ubah musim)
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* 4 Kartu Perbandingan Tanaman (§3 & §10) */}
      {recommendations && (
        <section aria-labelledby="compare-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="compare-heading" className="text-sm font-bold text-zinc-900">
                Perbandingan Empat Pilihan Tanaman (Bulan Penilaian: {recommendations.assessed_month})
              </h2>
              <p className="text-xs text-zinc-600">
                Versi aturan: <span className="font-mono">{recommendations.rule_version}</span> · {recommendations.data_source_note}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recommendations.items.map((item) => {
              const meta = VERDICT_META[item.verdict] || VERDICT_META['data belum cukup'];
              const VerdictIcon = meta.icon;
              const isActiveCrop = seasonState?.active_crop === item.crop_id;
              const isRefOpen = Boolean(openRefs[item.crop_id]);

              return (
                <Card key={item.crop_id} highlight={isActiveCrop}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-zinc-900">{item.crop_name}</h3>
                        {item.is_local_option && (
                          <Badge variant="info" size="sm">Pilihan Lokal</Badge>
                        )}
                        {isActiveCrop && (
                          <Badge variant="success" size="sm">Aktif Musim Ini</Badge>
                        )}
                      </div>
                    </div>
                    <Badge variant={meta.variant} size="md">
                      <VerdictIcon className="w-3.5 h-3.5 mr-1 inline" />
                      {item.verdict}
                    </Badge>
                  </div>

                  <p className="text-xs text-zinc-800 mt-3 leading-relaxed">{item.reason}</p>

                  {/* Data petak yang dipakai */}
                  <div className="mt-3 p-2.5 rounded-md bg-[#fafaf8] border border-zinc-200 text-[11px] text-zinc-700">
                    <div className="font-semibold text-zinc-900 mb-1">Data petak yang dipakai:</div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {item.plot_data_used.map((d, idx) => (
                        <li key={idx}>{d}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Syarat / Pertanyaan lanjutan */}
                  {item.conditions_or_questions.length > 0 && (
                    <div className="mt-3 p-2.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
                      <div className="font-semibold mb-1">
                        {item.verdict === 'data belum cukup' ? 'Pertanyaan lanjutan:' : 'Syarat & Catatan:'}
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {item.conditions_or_questions.map((q, idx) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Rujukan yang dapat dibuka + Tombol Mulai tanam */}
                  <div className="mt-4 pt-3 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenRefs((prev) => ({ ...prev, [item.crop_id]: !prev[item.crop_id] }))
                      }
                      className="text-xs font-semibold text-emerald-800 hover:underline inline-flex items-center gap-1"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{isRefOpen ? 'Tutup rujukan' : 'Buka rujukan budidaya'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleStartSeason(item.crop_id)}
                      disabled={mutatingSeason || isActiveCrop}
                      className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{isActiveCrop ? 'Sedang ditanam' : `Mulai tanam ${item.crop_name}`}</span>
                    </button>
                  </div>

                  {isRefOpen && (
                    <div className="mt-2 p-2.5 rounded-md bg-zinc-50 border border-zinc-200 text-[11px] text-zinc-700">
                      <div className="font-bold text-zinc-900">{item.reference_title}</div>
                      <p className="mt-0.5">{item.reference_detail}</p>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
