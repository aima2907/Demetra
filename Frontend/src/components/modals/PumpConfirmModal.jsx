import React from 'react';
import { AlertTriangle, Power, X } from 'lucide-react';
import { SYSTEM_LIMITS } from '../../config';

export default function PumpConfirmModal({
  isOpen,
  pumpType,
  targetState,
  manualTimeoutSeconds = SYSTEM_LIMITS.MANUAL_TIMEOUT_SECONDS,
  onConfirm,
  onClose,
}) {
  if (!isOpen) return null;

  const isTurnOn = targetState;
  const isInflow = pumpType === 'inflow';
  const pumpName = isInflow ? 'Pompa Isi (Inflow CH1)' : 'Pompa Buang (Outflow CH2)';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
      <div className="bg-white rounded-3xl shadow-xl border border-slate-200 max-w-md w-full p-6 overflow-hidden">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-xl ${
                isTurnOn ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-800 text-base">
              Konfirmasi Perintah Manual
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4 text-sm text-slate-600 space-y-3">
          <p>
            Anda akan <strong>{isTurnOn ? 'MENYALAKAN' : 'MEMATIKAN'}</strong> secara manual:
          </p>
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 font-semibold text-slate-800">
            {pumpName}
          </div>

          {isTurnOn && (
            <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200/80 rounded-xl p-3 space-y-1">
              <p className="font-bold">Ketentuan Keselamatan Sistem:</p>
              <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                <li>
                  Mode manual aktif maksimal <strong>{manualTimeoutSeconds} detik</strong>.
                </li>
                <li>Setelah batas waktu habis, sistem otomatis kembali ke mode AUTO.</li>
                <li>Kedua pompa tidak dapat aktif bersamaan (interlock aktif).</li>
              </ul>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`px-5 py-2 rounded-xl text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all ${
              isTurnOn
                ? 'bg-emerald-700 hover:bg-emerald-800 shadow-emerald-700/20'
                : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>Ya, {isTurnOn ? 'Nyalakan Pompa' : 'Matikan Pompa'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
