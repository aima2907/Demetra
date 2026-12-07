import React from 'react';
import { Bot, Droplet, ArrowUpFromLine, Sliders, ShieldAlert } from 'lucide-react';

const STATE_CONFIG = {
  IDLE: {
    label: 'Siaga',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    icon: Bot,
  },
  FILLING: {
    label: 'Mengisi',
    classes: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: 'bg-sky-500 animate-pulse',
    icon: Droplet,
  },
  DRAINING: {
    label: 'Membuang',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500 animate-pulse',
    icon: ArrowUpFromLine,
  },
  MANUAL: {
    label: 'Manual',
    classes: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dot: 'bg-indigo-500 animate-pulse',
    icon: Sliders,
  },
  FAULT: {
    label: 'Fault',
    classes: 'bg-rose-100 text-rose-800 border-rose-300',
    dot: 'bg-rose-600 animate-ping',
    icon: ShieldAlert,
  },
};

export default function StateBadge({ state = 'IDLE', size = 'md', showIcon = true }) {
  const cfg = STATE_CONFIG[state] || STATE_CONFIG.IDLE;
  const Icon = cfg.icon;
  const sizeCls =
    size === 'lg'
      ? 'text-xs px-3 py-1.5 font-bold'
      : size === 'sm'
      ? 'text-[11px] px-2 py-0.5 font-bold'
      : 'text-xs px-2.5 py-1 font-bold';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border tracking-wide ${cfg.classes} ${sizeCls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
      {showIcon && <Icon className="w-3.5 h-3.5" />}
      <span>{cfg.label}</span>
    </span>
  );
}
