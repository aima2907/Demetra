import React from 'react';
import Card from '../common/Card';
import Badge from '../common/Badge';
import StateBadge from '../common/StateBadge';
import { Bot, UserCheck, AlertOctagon, RotateCcw, Timer } from 'lucide-react';
import { SYSTEM_LIMITS } from '../../config';

export default function AutomationStatusCard({
  mode = 'AUTO',
  state = 'IDLE',
  onSetMode,
  onResetFault,
  faultReason = null,
  manualCountdown = 0,
  manualTimeoutSeconds = SYSTEM_LIMITS.MANUAL_TIMEOUT_SECONDS,
  isOffline = false,
}) {
  const isAuto = mode === 'AUTO';
  const isManual = mode === 'MANUAL';
  const isFault = state === 'FAULT';

  return (
    <Card className="flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-xl ${
                isFault
                  ? 'bg-rose-50 text-rose-700'
                  : isManual
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isFault ? (
                <AlertOctagon className="w-5 h-5 animate-pulse" />
              ) : isManual ? (
                <UserCheck className="w-5 h-5" />
              ) : (
                <Bot className="w-5 h-5" />
              )}
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                Mode & State Mesin
              </span>
              <span className="text-lg font-bold text-slate-800">
                {isFault ? 'Status FAULT' : isManual ? 'Mode MANUAL' : 'Mode AUTO'}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1">
            <StateBadge state={state} size="sm" />
            <Badge variant={isAuto ? 'success' : 'warning'} size="sm">
              MODE: {mode}
            </Badge>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed mb-4">
          {isFault
            ? faultReason ||
              'Proteksi fail-safe aktif. Semua pompa dinonaktifkan untuk mencegah kerusakan alat.'
            : isManual
            ? `Kendali manual aktif. Sistem dibatasi maksimal ${manualTimeoutSeconds} detik sebelum otomatis kembali ke AUTO.`
            : 'Sistem menjalankan siklus Alternate Wetting and Drying (AWD) berdasarkan level air, kelembapan tanah, hujan lokal, dan prakiraan cuaca.'}
        </p>

        {isManual && manualCountdown > 0 && (
          <div className="mb-4 p-2.5 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-800">
              <Timer className="w-4 h-4 text-amber-600 animate-spin" />
              <span>Sisa Waktu Manual:</span>
            </div>
            <span className="font-mono font-bold text-amber-900 text-sm">
              {manualCountdown} dtk
            </span>
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-slate-100">
        {isFault ? (
          <button
            type="button"
            onClick={onResetFault}
            disabled={isOffline}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow-xs disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset FAULT</span>
          </button>
        ) : (
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-medium">
            <button
              type="button"
              onClick={() => onSetMode('AUTO')}
              disabled={isOffline || isAuto}
              className={`flex-1 py-1.5 px-3 rounded-lg transition-all ${
                isAuto
                  ? 'bg-white text-emerald-800 font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 disabled:opacity-50'
              }`}
            >
              Kembali ke AUTO
            </button>
            <div className="flex-1 py-1.5 px-3 text-center rounded-lg text-slate-500">
              {isManual ? `MANUAL (${manualCountdown}d)` : `Timeout ${manualTimeoutSeconds}d`}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
