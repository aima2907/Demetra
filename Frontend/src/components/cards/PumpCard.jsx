import React from 'react';
import Card from '../common/Card';
import Badge from '../common/Badge';
import { ArrowDownCircle, ArrowUpCircle, Power, Lock } from 'lucide-react';

export default function PumpCard({
  type = 'inflow',
  isActive = false,
  mode = 'AUTO',
  onToggle = null,
  disabled = false,
  disabledReason = '',
}) {
  const isInflow = type === 'inflow';
  const title = isInflow ? 'Pompa Isi (Inflow CH1)' : 'Pompa Buang (Outflow CH2)';
  const purpose = isInflow ? 'Pengisi Air ke Bak Sawah' : 'Pembuang Genangan Berlebih';

  const activityText = isActive
    ? isInflow
      ? 'Sedang Memompa Masuk'
      : 'Sedang Memompa Keluar'
    : 'Standby (Mati)';

  return (
    <Card
      className={`relative overflow-hidden ${
        isActive
          ? isInflow
            ? 'border-sky-300 ring-2 ring-sky-500/20'
            : 'border-amber-300 ring-2 ring-amber-500/20'
          : ''
      }`}
    >
      {isActive && (
        <div
          className={`absolute -right-8 -top-8 w-28 h-28 rounded-full blur-2xl opacity-20 pointer-events-none ${
            isInflow ? 'bg-sky-500' : 'bg-amber-500'
          }`}
        />
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors shrink-0 ${
              isActive
                ? isInflow
                  ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30 animate-bounce'
                  : 'bg-amber-600 text-white shadow-md shadow-amber-600/30 animate-bounce'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {isInflow ? (
              <ArrowDownCircle className="w-6 h-6" />
            ) : (
              <ArrowUpCircle className="w-6 h-6" />
            )}
          </div>
          <div>
            <h3 className="font-bold text-slate-800 text-base">{title}</h3>
            <p className="text-xs text-slate-400 font-medium">{purpose}</p>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <Badge
            variant={isActive ? (isInflow ? 'info' : 'warning') : 'neutral'}
            size="md"
            dot={isActive}
          >
            {isActive ? 'ON' : 'OFF'}
          </Badge>
          <Badge
            variant={mode === 'MANUAL' ? 'warning' : 'success'}
            size="sm"
          >
            MODE: {mode}
          </Badge>
        </div>
      </div>

      {/* Status Details */}
      <div className="mt-5 space-y-2 text-xs">
        <div className="flex justify-between py-1.5 border-b border-slate-100">
          <span className="text-slate-500">Status Operasi:</span>
          <span
            className={`font-semibold ${
              isActive ? (isInflow ? 'text-sky-700' : 'text-amber-700') : 'text-slate-600'
            }`}
          >
            {activityText}
          </span>
        </div>
        <div className="flex justify-between py-1.5 border-b border-slate-100">
          <span className="text-slate-500">Mode Kendali:</span>
          <span className="font-semibold text-slate-700">{mode}</span>
        </div>
        <div className="flex justify-between py-1.5">
          <span className="text-slate-500">Relay NodeMCU:</span>
          <span className="font-mono text-slate-600">
            {isInflow ? 'D4 (GPIO2)' : 'D3 (GPIO0)'}
          </span>
        </div>
      </div>

      {/* Optional action toggle button with tooltip reason when disabled */}
      {onToggle && (
        <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5">
          <button
            type="button"
            onClick={onToggle}
            disabled={disabled}
            title={disabled && disabledReason ? disabledReason : undefined}
            className={`w-full py-2.5 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow-xs ${
              disabled
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                : isActive
                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                : 'bg-emerald-700 text-white hover:bg-emerald-800 shadow-emerald-700/20'
            }`}
          >
            {disabled ? <Lock className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
            <span>
              {isActive
                ? `Matikan ${isInflow ? 'Pompa Isi' : 'Pompa Buang'}`
                : `Nyalakan ${isInflow ? 'Pompa Isi' : 'Pompa Buang'}`}
            </span>
          </button>
          {disabled && disabledReason && (
            <p className="text-[11px] text-amber-700 text-center font-medium">
              {disabledReason}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
