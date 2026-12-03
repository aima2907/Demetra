import React from 'react';
import { ShieldAlert, RotateCcw, Loader2 } from 'lucide-react';

export default function FaultBanner({
  faultReason,
  onResetFault,
  isOffline = false,
  isAuthenticated = false,
  pending = false,
  onRequireLogin,
}) {
  if (!faultReason) return null;

  return (
    <div
      role="alert"
      className="p-4 rounded-2xl bg-rose-600 text-white shadow-md border border-rose-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-rose-700/80 shrink-0">
          <ShieldAlert className="w-5 h-5 text-white animate-pulse" />
        </div>
        <div>
          <h2 className="text-sm font-bold tracking-tight uppercase">
            Peringatan FAULT — Sistem Fail-Safe Aktif
          </h2>
          <p className="text-xs text-rose-100 mt-0.5 leading-relaxed">
            <strong>Penyebab:</strong> {faultReason}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          if (!isAuthenticated && onRequireLogin) {
            onRequireLogin();
            return;
          }
          onResetFault();
        }}
        disabled={isOffline || pending}
        title={isOffline ? 'Perangkat sedang offline' : 'Reset status FAULT dan kembali ke AUTO'}
        className="shrink-0 px-4 py-2.5 rounded-xl bg-white text-rose-700 hover:bg-rose-50 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {pending ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <RotateCcw className="w-3.5 h-3.5" />
        )}
        <span>{isAuthenticated ? 'Reset FAULT' : 'Login & Reset FAULT'}</span>
      </button>
    </div>
  );
}
