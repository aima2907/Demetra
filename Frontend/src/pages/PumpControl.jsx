import React, { useState } from 'react';
import { useSystem } from '../context/SystemContext';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import StateBadge from '../components/common/StateBadge';
import PumpCard from '../components/cards/PumpCard';
import PumpConfirmModal from '../components/modals/PumpConfirmModal';
import { LoadingState, ErrorState, EmptyState } from '../components/common/StatusStates';
import { formatTimeWIB } from '../utils/formatters';
import {
  ShieldCheck,
  AlertOctagon,
  Timer,
  Lock,
  Play,
  CheckCircle2,
  XCircle,
  RotateCcw,
} from 'lucide-react';

export default function PumpControl() {
  const {
    telemetry,
    telemetryLoading,
    telemetryError,
    isTelemetryStale,
    telemetryAgeSeconds,
    settings,
    seasonState,
    lastCommandRequest,
    lastCommandResponse,
    commandPending,
    sendPumpCommand,
    clearCommandResponse,
    reloadAll,
  } = useSystem();

  const [modalState, setModalState] = useState({
    isOpen: false,
    pumpType: 'inflow',
    targetState: true,
  });

  if (telemetryLoading && !telemetry) {
    return <LoadingState message="Memuat status kendali pompa..." />;
  }

  if (telemetryError && !telemetry) {
    return (
      <ErrorState
        title="Gagal memuat status kontrol"
        message={telemetryError}
        onRetry={reloadAll}
      />
    );
  }

  if (!telemetry) {
    return (
      <EmptyState
        title="Status aktuator tidak tersedia"
        message="Data telemetri pompa belum diterima."
      />
    );
  }

  const thresholds = settings.thresholds;
  const isOffline = telemetry.device_status === 'OFFLINE' || isTelemetryStale;
  const isFault = telemetry.state === 'FAULT' || Boolean(telemetry.fault);
  const isManual = telemetry.mode === 'MANUAL';
  const isAuto = telemetry.mode === 'AUTO';
  const countdown = telemetry.manual_remaining_s || 0;
  const activeCrop = seasonState?.confirmed_crop_policy ?? null;
  const activeCropLabel = seasonState?.active_crop_label || 'Petak kosong / belum dicatat';
  const stopGoConfirmed = seasonState?.stop_go_confirmed || telemetry.stop_go_confirmed || 'GO';

  // Penentuan alasan nonaktif tombol pompa (Interlock, Offline, FAULT, Kebijakan Tanaman §9)
  const getDisabledReason = (pumpType) => {
    if (isOffline) return 'Perangkat sedang OFFLINE — perintah tidak dapat dikirim.';
    if (isFault) return 'Sistem dalam status FAULT — lakukan Reset fault terlebih dahulu.';
    if (!activeCrop) return 'Petak kosong atau belum dicatat — kedua pompa dinonaktifkan.';
    if (pumpType === 'inflow' && activeCrop !== 'padi') {
      return `Kebijakan ${activeCropLabel}: hanya mengizinkan Buang sekarang untuk genangan.`;
    }
    if (pumpType === 'inflow' && telemetry.pump_out) {
      return 'Dinonaktifkan oleh interlock: Pompa Buang sedang menyala.';
    }
    if (pumpType === 'outflow' && telemetry.pump_in) {
      return 'Dinonaktifkan oleh interlock: Pompa Isi sedang menyala.';
    }
    if (commandPending) return 'Sedang memproses perintah...';
    return '';
  };

  const inflowReason = getDisabledReason('inflow');
  const outflowReason = getDisabledReason('outflow');

  const handleRequestPumpToggle = (pumpType) => {
    const reason = pumpType === 'inflow' ? inflowReason : outflowReason;
    if (reason) return;
    const currentState = pumpType === 'inflow' ? telemetry.pump_in : telemetry.pump_out;
    setModalState({
      isOpen: true,
      pumpType,
      targetState: !currentState,
    });
  };

  const handleConfirmModal = async () => {
    const action = modalState.pumpType === 'inflow' ? 'pump_in' : 'pump_out';
    await sendPumpCommand(action, modalState.targetState);
  };

  return (
    <div className="space-y-6">
      {/* Aturan & Kebijakan Tanaman Aktif */}
      <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200/90 text-sky-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <h3 className="font-bold text-sky-950">Aturan Pengoperasian & Keselamatan Pompa</h3>
            <p className="text-sky-800">
              • <strong>Kebijakan Tanaman ({activeCropLabel}):</strong>{' '}
              {!activeCrop
                ? 'Petak kosong — kedua pompa dinonaktifkan.'
                : activeCrop === 'padi'
                ? 'Demetra Padi aktif — Isi sekarang & Buang sekarang diizinkan.'
                : 'Mode Palawija — hanya Buang sekarang untuk genangan yang diizinkan.'}
              <br />
              • <strong>Interlock &amp; Watchdog {thresholds.max_runtime_minutes} Menit:</strong> Pompa Isi dan Buang tidak dapat menyala bersamaan; STOP selalu diprioritaskan.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant={stopGoConfirmed === 'STOP' ? 'danger' : 'success'} size="md">
            Jeda: {stopGoConfirmed}
          </Badge>
          {seasonState?.pending_confirmation && (
            <Badge variant="warning" size="sm">STOP belum terkonfirmasi</Badge>
          )}
        </div>
      </div>

      {/* Respons / Penolakan dari Backend */}
      {lastCommandResponse && (
        <div
          role="status"
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs ${
            lastCommandResponse.accepted
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {lastCommandResponse.accepted ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-700 shrink-0" />
            )}
            <div>
              <span className="font-bold uppercase mr-1.5">
                {lastCommandResponse.accepted ? 'Respons Backend:' : 'Perintah Ditolak:'}
              </span>
              <span>{lastCommandResponse.message}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={clearCommandResponse}
            className="text-xs underline underline-offset-2 opacity-75 hover:opacity-100"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Mode, Countdown 30 detik & Tombol Kembali ke AUTO */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Mode Kontrol Aktuator
              </span>
              <StateBadge state={telemetry.state} size="sm" />
              <Badge variant={isAuto ? 'success' : 'warning'} size="sm">
                MODE: {telemetry.mode}
              </Badge>
            </div>
            <h2 className="text-base font-bold text-slate-800 mt-1">
              {isOffline
                ? 'Perangkat OFFLINE — Tombol Kontrol Dinonaktifkan'
                : isFault
                ? 'Sistem FAULT — Tombol Kontrol Dinonaktifkan'
                : isManual
                ? 'Kontrol Manual Aktif — Hitung Mundur Menuju AUTO'
                : 'Sistem Berjalan dalam Mode AUTO'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => sendPumpCommand('go', true)}
              disabled={isOffline || isFault || commandPending}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Play className="w-3.5 h-3.5" />
              <span>GO</span>
            </button>

            <button
              type="button"
              onClick={() => sendPumpCommand('stop', true)}
              disabled={commandPending}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              title="STOP dapat diminta meskipun koneksi terputus"
            >
              <AlertOctagon className="w-4 h-4" />
              <span>STOP</span>
            </button>

            <button
              type="button"
              onClick={() => sendPumpCommand('reset', true)}
              disabled={isOffline || commandPending}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset fault</span>
            </button>
          </div>
        </div>

        {/* Countdown 30 detik yang terlihat */}
        {isManual && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-amber-800 flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-amber-600 animate-spin" />
                <span>Otomatis kembali ke AUTO dalam:</span>
              </span>
              <span className="font-mono font-bold text-amber-900 text-sm">
                {countdown} / {thresholds.manual_timeout_seconds} detik
              </span>
            </div>
            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-amber-500 h-full transition-all duration-1000 ease-linear rounded-full"
                style={{
                  width: `${Math.min(
                    100,
                    (countdown / Math.max(1, thresholds.manual_timeout_seconds)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        )}
      </Card>

      {/* Dua Kartu Kontrol Pompa dengan Interlock */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-3">
          <PumpCard
            type="inflow"
            isActive={telemetry.pump_in}
            mode={telemetry.mode}
            onToggle={() => handleRequestPumpToggle('inflow')}
            disabled={Boolean(inflowReason)}
            disabledReason={inflowReason}
          />
          <div className="p-3 bg-white rounded-xl border border-slate-200/80 text-xs text-slate-500 space-y-1">
            <div className="font-semibold text-slate-700">Kriteria Otomatis Pompa Isi:</div>
            <p>• Level air &lt; {thresholds.fill_on_cm} cm &amp; tanah &lt; {thresholds.soil_dry_pct}%</p>
            <p>• Tidak hujan (sensor lokal kering &amp; prakiraan aman)</p>
            <p>• Berhenti saat mencapai {thresholds.fill_off_cm} cm</p>
          </div>
        </div>

        <div className="space-y-3">
          <PumpCard
            type="outflow"
            isActive={telemetry.pump_out}
            mode={telemetry.mode}
            onToggle={() => handleRequestPumpToggle('outflow')}
            disabled={Boolean(outflowReason)}
            disabledReason={outflowReason}
          />
          <div className="p-3 bg-white rounded-xl border border-slate-200/80 text-xs text-slate-500 space-y-1">
            <div className="font-semibold text-slate-700">Kriteria Otomatis Pompa Buang:</div>
            <p>• Level air &ge; {thresholds.drain_on_cm} cm (batas luap)</p>
            <p>• Berhenti otomatis saat level turun ke &le; {thresholds.drain_off_cm} cm</p>
          </div>
        </div>
      </section>

      {/* Info Interlock & Watchdog */}
      <Card>
        <h3 className="font-bold text-slate-800 text-sm mb-3 flex items-center gap-2">
          <Lock className="w-4 h-4 text-emerald-700" />
          <span>Status Interlock & Watchdog</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-slate-400 uppercase font-bold text-[10px] block">
              1. Permintaan Terkirim
            </span>
            <span className="font-bold text-slate-700 text-sm mt-0.5 block">
              {lastCommandRequest
                ? `${lastCommandRequest.action} (${String(lastCommandRequest.value)})`
                : 'Belum ada perintah'}
            </span>
            <p className="text-slate-500 mt-1">
              {lastCommandRequest
                ? `ID: ${lastCommandRequest.command_id} · ${formatTimeWIB(lastCommandRequest.timestamp)} WIB`
                : 'Kirim perintah manual atau STOP/GO untuk melacak status.'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-slate-400 uppercase font-bold text-[10px] block">
              2. ACK Perangkat
            </span>
            <span className="font-bold text-slate-700 text-sm mt-0.5 block">
              {lastCommandResponse
                ? `${lastCommandResponse.ack_status || lastCommandResponse.status}`
                : 'Menunggu ACK'}
            </span>
            <p className="text-slate-500 mt-1">
              {lastCommandResponse?.message || 'Kontrak ACK penuh memerlukan pembaruan firmware (§8).'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-slate-400 uppercase font-bold text-[10px] block">
              3. Telemetri Relay Terakhir
            </span>
            <span className="font-bold text-slate-700 text-sm mt-0.5 block">
              Isi: {telemetry.pump_in ? 'ON' : 'OFF'} · Buang: {telemetry.pump_out ? 'ON' : 'OFF'}
            </span>
            <p className="text-slate-500 mt-1">
              {formatTimeWIB(telemetry.timestamp)} WIB (umur {telemetryAgeSeconds}d) · Relay menyatakan keluaran yang diperintahkan; aliran fisik dinilai saat demo.
            </p>
          </div>
        </div>
      </Card>

      <PumpConfirmModal
        isOpen={modalState.isOpen}
        pumpType={modalState.pumpType}
        targetState={modalState.targetState}
        manualTimeoutSeconds={thresholds.manual_timeout_seconds}
        onConfirm={handleConfirmModal}
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
