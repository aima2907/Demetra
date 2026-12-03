import React from 'react';
import Card from '../common/Card';
import Badge from '../common/Badge';
import StateBadge from '../common/StateBadge';
import {
  AlertTriangle,
  CloudRain,
  Droplet,
  ShieldAlert,
  Info,
  Clock,
} from 'lucide-react';
import { formatTimeWIB } from '../../utils/formatters';

export default function DecisionCard({ telemetry }) {
  if (!telemetry) return null;

  const { state = 'IDLE', mode = 'AUTO', reason = '-', timestamp, device_status } = telemetry;

  const themeByState = {
    FILLING: {
      border: 'border-sky-300 ring-1 ring-sky-500/20 bg-sky-50/30',
      icon: Droplet,
      iconBg: 'bg-sky-100 text-sky-800',
      headline: 'Pengisian Air Aktif (FILLING)',
    },
    DRAINING: {
      border: 'border-amber-300 ring-1 ring-amber-500/20 bg-amber-50/30',
      icon: AlertTriangle,
      iconBg: 'bg-amber-100 text-amber-800',
      headline: 'Pembuangan Luapan Aktif (DRAINING)',
    },
    MANUAL: {
      border: 'border-indigo-300 ring-1 ring-indigo-500/20 bg-indigo-50/30',
      icon: Info,
      iconBg: 'bg-indigo-100 text-indigo-800',
      headline: 'Operasi Manual Pengguna (MANUAL)',
    },
    FAULT: {
      border: 'border-rose-300 ring-1 ring-rose-500/20 bg-rose-50/40',
      icon: ShieldAlert,
      iconBg: 'bg-rose-100 text-rose-800',
      headline: 'Sistem Terhenti — Fail-Safe Aktif (FAULT)',
    },
    IDLE: {
      border: reason.toLowerCase().includes('ditunda')
        ? 'border-amber-200 bg-amber-50/20'
        : 'border-slate-200 bg-white',
      icon: reason.toLowerCase().includes('hujan') ? CloudRain : Info,
      iconBg: reason.toLowerCase().includes('hujan')
        ? 'bg-sky-100 text-sky-800'
        : 'bg-emerald-50 text-emerald-700',
      headline: reason.toLowerCase().includes('ditunda')
        ? 'Pengisian Ditunda (IDLE)'
        : 'Sistem Siaga — Kondisi Terkendali (IDLE)',
    },
  };

  const theme = themeByState[state] || themeByState.IDLE;
  const Icon = theme.icon;

  return (
    <Card className={`transition-all duration-300 ${theme.border}`}>
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className={`p-3 rounded-2xl shrink-0 ${theme.iconBg}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Status & Keputusan Terakhir
              </span>
              <StateBadge state={state} size="sm" />
              <Badge variant={mode === 'MANUAL' ? 'warning' : 'neutral'} size="sm">
                MODE: {mode}
              </Badge>
              <Badge variant={device_status === 'OFFLINE' ? 'danger' : 'success'} size="sm">
                {device_status || 'ONLINE'}
              </Badge>
            </div>
            <h3 className="text-base font-bold text-slate-800 leading-snug">
              {theme.headline}
            </h3>
            <p className="text-xs md:text-sm text-slate-700 mt-1 leading-relaxed">
              <span className="font-semibold text-slate-500">Alasan: </span>
              <span className="font-medium text-slate-800">{reason || '-'}</span>
            </p>
          </div>
        </div>

        <div className="w-full md:w-auto md:shrink-0 bg-white/90 border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-xs text-slate-600 flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              Waktu Keputusan
            </span>
            <span className="font-mono font-semibold text-slate-700">
              {formatTimeWIB(timestamp)}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}
