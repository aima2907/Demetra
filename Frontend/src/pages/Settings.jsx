import React, { useEffect, useState } from 'react';
import { useSystem } from '../context/SystemContext';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import { LoadingState, ErrorState } from '../components/common/StatusStates';
import { AWD_THRESHOLDS, DEFAULT_CALIBRATION, DEMO_SCENARIOS, SYSTEM_LIMITS } from '../config';
import {
  Sliders,
  Sparkles,
  Save,
  CheckCircle2,
  AlertCircle,
  Layers,
  Crosshair,
  Loader2,
  Cpu,
} from 'lucide-react';

export default function Settings() {
  const {
    telemetry,
    settings,
    settingsLoading,
    settingsError,
    saveSettings,
    reloadAll,
    isMockMode,
    activeScenario,
    selectScenario,
  } = useSystem();

  const [thresholds, setThresholds] = useState(settings.thresholds);
  const [calibration, setCalibration] = useState(settings.calibration);

  const [thresholdErrors, setThresholdErrors] = useState({});
  const [calibErrors, setCalibErrors] = useState({});
  const [savingThresholds, setSavingThresholds] = useState(false);
  const [savingCalib, setSavingCalib] = useState(false);
  const [thresholdMsg, setThresholdMsg] = useState(null);
  const [calibMsg, setCalibMsg] = useState(null);

  useEffect(() => {
    setThresholds(settings.thresholds);
    setCalibration(settings.calibration);
  }, [settings]);

  if (settingsLoading && !settings) {
    return <LoadingState message="Memuat pengaturan sistem..." />;
  }

  if (settingsError && !settings) {
    return (
      <ErrorState
        title="Gagal memuat pengaturan"
        message={settingsError}
        onRetry={reloadAll}
      />
    );
  }

  const isOffline = telemetry?.device_status === 'OFFLINE';

  const validateThresholds = (t) => {
    const errors = {};
    const fillOn = Number(t.fill_on_cm);
    const fillOff = Number(t.fill_off_cm);
    const drainOn = Number(t.drain_on_cm);
    const drainOff = Number(t.drain_off_cm);
    const soilDry = Number(t.soil_dry_pct);
    const maxRuntime = Number(t.max_runtime_minutes);

    if (Number.isNaN(fillOn) || Number.isNaN(fillOff)) {
      errors.fill = 'Nilai isi ON dan isi OFF wajib berupa angka.';
    } else if (fillOff <= fillOn) {
      errors.fill = 'Validasi gagal: isi OFF harus lebih besar daripada isi ON (isi OFF > isi ON).';
    }

    if (Number.isNaN(drainOn) || Number.isNaN(drainOff)) {
      errors.drain = 'Nilai buang ON dan buang OFF wajib berupa angka.';
    } else if (drainOff >= drainOn) {
      errors.drain = 'Validasi gagal: buang OFF harus lebih kecil daripada buang ON (buang OFF < buang ON).';
    }

    if (Number.isNaN(soilDry) || soilDry < 5 || soilDry > 95) {
      errors.soil_dry_pct = 'Batas tanah kering harus berada pada rentang 5% – 95%.';
    }

    if (
      Number.isNaN(maxRuntime) ||
      maxRuntime < SYSTEM_LIMITS.VALIDATION_MIN_RUNTIME_MIN ||
      maxRuntime > SYSTEM_LIMITS.VALIDATION_MAX_RUNTIME_MIN
    ) {
      errors.max_runtime_minutes = `Max runtime harus masuk akal (${SYSTEM_LIMITS.VALIDATION_MIN_RUNTIME_MIN}–${SYSTEM_LIMITS.VALIDATION_MAX_RUNTIME_MIN} menit).`;
    }

    return errors;
  };

  const handleSubmitThresholds = async (e) => {
    e.preventDefault();
    setThresholdMsg(null);
    const errors = validateThresholds(thresholds);
    setThresholdErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSavingThresholds(true);
    try {
      await saveSettings({
        ...settings,
        thresholds: {
          ...thresholds,
          fill_on_cm: Number(thresholds.fill_on_cm),
          fill_off_cm: Number(thresholds.fill_off_cm),
          drain_on_cm: Number(thresholds.drain_on_cm),
          drain_off_cm: Number(thresholds.drain_off_cm),
          soil_dry_pct: Number(thresholds.soil_dry_pct),
          max_runtime_minutes: Number(thresholds.max_runtime_minutes),
          manual_timeout_seconds: Number(
            thresholds.manual_timeout_seconds || SYSTEM_LIMITS.MANUAL_TIMEOUT_SECONDS
          ),
        },
      });
      setThresholdMsg({ type: 'success', text: 'Ambang kontrol berhasil disimpan melalui API.' });
    } catch (err) {
      setThresholdMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan ambang.',
      });
    } finally {
      setSavingThresholds(false);
    }
  };

  const handleSubmitCalibration = async (e) => {
    e.preventDefault();
    setCalibMsg(null);
    const errors = {};
    if (Number(calibration.soil_dry) <= Number(calibration.soil_wet)) {
      errors.soil = 'Nilai ADC soil_dry harus lebih besar dari soil_wet (sensor kapasitif).';
    }
    if (Number(calibration.offset_dasar) <= 0) {
      errors.offset_dasar = 'offset_dasar harus lebih besar dari 0 cm.';
    }
    if (Number(calibration.rain_threshold) <= 0 || Number(calibration.rain_threshold) >= 100) {
      errors.rain_threshold = 'rain_threshold harus di antara 1% – 99%.';
    }
    if (Number(calibration.flow_lpm) <= 0) {
      errors.flow_lpm = 'flow_lpm harus lebih besar dari 0 L/menit.';
    }
    setCalibErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSavingCalib(true);
    try {
      await saveSettings({
        ...settings,
        calibration: {
          soil_dry: Number(calibration.soil_dry),
          soil_wet: Number(calibration.soil_wet),
          offset_dasar: Number(calibration.offset_dasar),
          rain_threshold: Number(calibration.rain_threshold),
          flow_lpm: Number(calibration.flow_lpm),
        },
      });
      setCalibMsg({ type: 'success', text: 'Kalibrasi sensor berhasil disimpan melalui API.' });
    } catch (err) {
      setCalibMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan kalibrasi sensor.',
      });
    } finally {
      setSavingCalib(false);
    }
  };

  const captureFromSensor = (field) => {
    if (!telemetry || isOffline) return;
    if (field === 'soil_dry' || field === 'soil_wet') {
      const adc = telemetry.raw?.soil_adc;
      if (adc !== undefined) {
        setCalibration((prev) => ({ ...prev, [field]: adc }));
      }
    } else if (field === 'offset_dasar') {
      const dist = telemetry.raw?.ultrasonic_distance_cm;
      if (dist !== undefined) {
        setCalibration((prev) => ({ ...prev, offset_dasar: dist }));
      }
    } else if (field === 'rain_threshold') {
      const ao = telemetry.rain_ao_pct ?? telemetry.raw?.rain_ao_pct;
      if (ao !== undefined) {
        setCalibration((prev) => ({ ...prev, rain_threshold: ao }));
      }
    } else if (field === 'flow_lpm') {
      const flow = telemetry.raw?.flow_lpm ?? DEFAULT_CALIBRATION.flow_lpm;
      setCalibration((prev) => ({ ...prev, flow_lpm: flow }));
    }
  };

  return (
    <div className="space-y-6">
      {calibration?.pending_device_sync && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-3 text-xs"
        >
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            <strong>Status Konfigurasi:</strong> Tersimpan di dashboard, belum diterapkan device (menunggu handler <code className="font-mono">set_config</code> pada firmware).
          </span>
        </div>
      )}

      {/* Pemilih Skenario Demo (§10) saat Mock Aktif */}
      {isMockMode && (
        <Card highlight>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <Badge variant="warning" size="sm" dot>
                Mode Mock Aktif
              </Badge>
              <h2 className="text-base font-bold text-slate-800 mt-1 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-600" />
                <span>Pemilih Skenario Demo (§10) &amp; Kondisi Simulasi</span>
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-4 text-xs">
            {DEMO_SCENARIOS.map((sc) => {
              const isSelected = activeScenario === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => selectScenario(sc.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    isSelected
                      ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-500/30'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                  }`}
                >
                  <div className="font-bold text-slate-800">{sc.label}</div>
                  <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    {sc.description}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* 1. Form Ambang AWD */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Sliders className="w-5 h-5 text-emerald-700" />
              <span>Pengaturan Ambang Kontrol Demetra</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menggunakan endpoint <code className="font-mono">GET / PUT /api/settings</code>
            </p>
          </div>
          {thresholdMsg && (
            <Badge
              variant={thresholdMsg.type === 'success' ? 'success' : 'danger'}
              size="md"
              dot
            >
              {thresholdMsg.text}
            </Badge>
          )}
        </div>

        <form onSubmit={handleSubmitThresholds} className="pt-4 space-y-4 text-xs">
          {(thresholdErrors.fill || thresholdErrors.drain) && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 space-y-1">
              {thresholdErrors.fill && (
                <p className="flex items-center gap-1.5 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{thresholdErrors.fill}</span>
                </p>
              )}
              {thresholdErrors.drain && (
                <p className="flex items-center gap-1.5 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{thresholdErrors.drain}</span>
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Isi ON — Batas Bawah (cm)
              </label>
              <input
                type="number"
                step="0.1"
                value={thresholds.fill_on_cm}
                onChange={(e) =>
                  setThresholds({ ...thresholds, fill_on_cm: e.target.value })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Default: {AWD_THRESHOLDS.FILL_ON_CM} cm
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Isi OFF — Target Genangan (cm)
              </label>
              <input
                type="number"
                step="0.1"
                value={thresholds.fill_off_cm}
                onChange={(e) =>
                  setThresholds({ ...thresholds, fill_off_cm: e.target.value })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Wajib &gt; Isi ON (default: {AWD_THRESHOLDS.FILL_OFF_CM} cm)
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Buang ON — Batas Luap (cm)
              </label>
              <input
                type="number"
                step="0.1"
                value={thresholds.drain_on_cm}
                onChange={(e) =>
                  setThresholds({ ...thresholds, drain_on_cm: e.target.value })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Default: {AWD_THRESHOLDS.DRAIN_ON_CM} cm
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Buang OFF — Batas Henti (cm)
              </label>
              <input
                type="number"
                step="0.1"
                value={thresholds.drain_off_cm}
                onChange={(e) =>
                  setThresholds({ ...thresholds, drain_off_cm: e.target.value })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Wajib &lt; Buang ON (default: {AWD_THRESHOLDS.DRAIN_OFF_CM} cm)
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Batas Tanah Kering (%)
              </label>
              <input
                type="number"
                step="1"
                value={thresholds.soil_dry_pct}
                onChange={(e) =>
                  setThresholds({ ...thresholds, soil_dry_pct: e.target.value })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
              {thresholdErrors.soil_dry_pct ? (
                <span className="text-[11px] text-rose-600 mt-0.5 block">
                  {thresholdErrors.soil_dry_pct}
                </span>
              ) : (
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Default: {AWD_THRESHOLDS.SOIL_DRY_PCT}%
                </span>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Max Runtime Pompa (menit)
              </label>
              <input
                type="number"
                step="1"
                value={thresholds.max_runtime_minutes}
                onChange={(e) =>
                  setThresholds({ ...thresholds, max_runtime_minutes: e.target.value })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
              {thresholdErrors.max_runtime_minutes ? (
                <span className="text-[11px] text-rose-600 mt-0.5 block">
                  {thresholdErrors.max_runtime_minutes}
                </span>
              ) : (
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Default: {SYSTEM_LIMITS.MAX_RUNTIME_MINUTES} menit ({SYSTEM_LIMITS.VALIDATION_MIN_RUNTIME_MIN}–{SYSTEM_LIMITS.VALIDATION_MAX_RUNTIME_MIN} mnt)
                </span>
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              Parameter firmware (§5): <span className="font-mono">target_cm: {thresholds.target_cm ?? thresholds.fill_off_cm}</span> ·{' '}
              <span className="font-mono">min_on_ms: {thresholds.min_on_ms ?? 10000}</span> ·{' '}
              <span className="font-mono">min_off_ms: {thresholds.min_off_ms ?? 30000}</span> ·{' '}
              <span className="font-mono">max_runtime_ms: {thresholds.max_runtime_ms ?? 900000}</span>
            </span>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingThresholds}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {savingThresholds ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Simpan Ambang Demetra</span>
            </button>
          </div>
        </form>
      </Card>

      {/* 2. Form Kalibrasi Sensor (§11) */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-700" />
              <span>Kalibrasi Sensor (§11)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tekan &ldquo;Ambil nilai sekarang&rdquo; untuk menyalin pembacaan terakhir dari sensor aktif
            </p>
          </div>
          {calibMsg && (
            <Badge
              variant={calibMsg.type === 'success' ? 'success' : 'danger'}
              size="md"
              dot
            >
              {calibMsg.text}
            </Badge>
          )}
        </div>

        <form onSubmit={handleSubmitCalibration} className="pt-4 space-y-4 text-xs">
          {Object.keys(calibErrors).length > 0 && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 space-y-1">
              {Object.values(calibErrors).map((errText, i) => (
                <p key={i} className="flex items-center gap-1.5 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errText}</span>
                </p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                key: 'soil_dry',
                label: 'soil_dry_adc (ADC Udara Kering)',
                hint: `Default: ${DEFAULT_CALIBRATION.soil_dry} · Terbaca: ${telemetry?.raw?.soil_adc ?? '-'}`,
                step: '1',
              },
              {
                key: 'soil_wet',
                label: 'soil_wet_adc (ADC Tanah Jenuh)',
                hint: `Default: ${DEFAULT_CALIBRATION.soil_wet} · Terbaca: ${telemetry?.raw?.soil_adc ?? '-'}`,
                step: '1',
              },
              {
                key: 'offset_dasar',
                label: 'offset_dasar_cm (cm dari HC-SR04 ke dasar)',
                hint: `Default: ${DEFAULT_CALIBRATION.offset_dasar} cm · Jarak terbaca: ${telemetry?.raw?.ultrasonic_distance_cm ?? '-'} cm`,
                step: '0.1',
              },
              {
                key: 'rain_threshold',
                label: 'rain_threshold_adc (% skala AO hujan)',
                hint: `Default: ${DEFAULT_CALIBRATION.rain_threshold}% · AO terbaca: ${telemetry?.rain_ao_pct ?? '-'}%`,
                step: '1',
              },
              {
                key: 'flow_lpm',
                label: 'pump_flow_lpm (Debit Pompa L/menit)',
                hint: `Default: ${DEFAULT_CALIBRATION.flow_lpm} L/mnt`,
                step: '0.1',
              },
            ].map((field) => (
              <div key={field.key} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <label className="block font-semibold text-slate-700">{field.label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step={field.step}
                    value={calibration[field.key]}
                    onChange={(e) =>
                      setCalibration({ ...calibration, [field.key]: e.target.value })
                    }
                    className="flex-1 min-w-0 px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                  />
                  <button
                    type="button"
                    disabled={isOffline || !telemetry}
                    onClick={() => captureFromSensor(field.key)}
                    title={
                      isOffline
                        ? 'Perangkat offline — tidak dapat membaca sensor sekarang'
                        : 'Ambil nilai sensor terakhir'
                    }
                    className="shrink-0 px-2.5 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50 font-semibold text-[11px] inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Ambil nilai sekarang</span>
                  </button>
                </div>
                <span className="text-[11px] text-slate-500 block">{field.hint}</span>
              </div>
            ))}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
            <span className="text-[11px] text-slate-500 font-mono">
              level_cm = offset_dasar - jarak_terukur | soil_pct = (soil_dry - adc) / (soil_dry - soil_wet) × 100
            </span>
            <button
              type="submit"
              disabled={savingCalib}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {savingCalib ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>Simpan Kalibrasi</span>
            </button>
          </div>
        </form>
      </Card>

      {/* Referensi Pin & Hardware (Read-only §8) */}
      <Card>
        <div className="flex items-center gap-2 mb-3">
          <Cpu className="w-5 h-5 text-emerald-700" />
          <h3 className="font-bold text-slate-800 text-sm">
            Referensi Alokasi Pin NodeMCU (§8 — Tidak Diubah)
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] font-mono text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
          <div>• D1 (GPIO5): SCL ADS1115</div>
          <div>• D2 (GPIO4): SDA ADS1115</div>
          <div>• D3 (GPIO0): RLY_IN2 (Outflow)</div>
          <div>• D4 (GPIO2): RLY_IN1 (Inflow)</div>
          <div>• D5 (GPIO14): DHT11 Data</div>
          <div>• D6 (GPIO12): ECHO HC-SR04</div>
          <div>• D7 (GPIO13): TRIG HC-SR04</div>
          <div>• ADS1115 A0/A2: Soil &amp; Rain</div>
        </div>
      </Card>
    </div>
  );
}
