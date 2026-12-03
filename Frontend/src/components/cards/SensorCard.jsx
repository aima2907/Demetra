import React from 'react';
import Card from '../common/Card';
import Badge from '../common/Badge';
import { formatTimeWIB } from '../../utils/formatters';

export default function SensorCard({
  icon: Icon,
  title,
  value,
  unit = '',
  statusText,
  statusVariant = 'neutral',
  subtitle,
  lastReadAt,
  isOffline = false,
  accentColor = 'emerald',
}) {
  const colorMap = {
    emerald: { iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-100' },
    sky: { iconBg: 'bg-sky-50 text-sky-700 border-sky-100' },
    amber: { iconBg: 'bg-amber-50 text-amber-700 border-amber-100' },
    rose: { iconBg: 'bg-rose-50 text-rose-700 border-rose-100' },
    indigo: { iconBg: 'bg-indigo-50 text-indigo-700 border-indigo-100' },
  };

  const currentTheme = colorMap[accentColor] || colorMap.emerald;
  const formattedTime = formatTimeWIB(lastReadAt);

  return (
    <Card
      className={`flex flex-col justify-between transition-opacity ${
        isOffline ? 'opacity-55 bg-slate-100/80 border-slate-300/70' : ''
      }`}
    >
      <div>
        {/* Header: Title and Icon */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            {title}
          </span>
          <div className={`p-2.5 rounded-xl border ${currentTheme.iconBg}`}>
            <Icon className="w-4 h-4" />
          </div>
        </div>

        {/* Value and Unit (saat offline tidak menampilkan angka palsu) */}
        {isOffline ? (
          <div className="mt-1 space-y-1">
            <span className="text-lg font-bold text-slate-500 block">
              Perangkat Offline
            </span>
            <span className="text-xs font-medium text-slate-500 block">
              data terakhir: {formattedTime}
            </span>
          </div>
        ) : (
          <div className="mt-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold text-slate-800 tracking-tight font-mono">
                {value ?? '-'}
              </span>
              {unit && (
                <span className="text-sm font-semibold text-slate-400">{unit}</span>
              )}
            </div>
            {subtitle && (
              <p className="text-[11px] text-slate-500 font-medium mt-1">{subtitle}</p>
            )}
          </div>
        )}
      </div>

      {/* Footer: Condition Badge and Last Data Timestamp */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <Badge variant={isOffline ? 'neutral' : statusVariant} size="sm" dot={!isOffline}>
          {isOffline ? 'Offline' : statusText}
        </Badge>
        <span className="text-[11px] text-slate-400 font-mono truncate">
          {isOffline ? `data terakhir: ${formattedTime}` : formattedTime}
        </span>
      </div>
    </Card>
  );
}
