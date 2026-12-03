import React from 'react';
import Card from '../common/Card';
import Badge from '../common/Badge';
import { Thermometer } from 'lucide-react';
import { formatTimeWIB } from '../../utils/formatters';

export default function DhtSensorCard({
  tempC,
  rhPct,
  lastReadAt,
  isOffline = false,
}) {
  const formattedTime = formatTimeWIB(lastReadAt);

  return (
    <Card
      className={`flex flex-col justify-between transition-opacity ${
        isOffline ? 'opacity-55 bg-slate-100/80 border-slate-300/70' : ''
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-3 mb-3">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Suhu & RH Udara (DHT11)
          </span>
          <div className="p-2.5 rounded-xl border bg-emerald-50 text-emerald-700 border-emerald-100">
            <Thermometer className="w-4 h-4" />
          </div>
        </div>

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
          <div className="mt-1 flex items-baseline gap-3">
            <div>
              <span className="text-2xl font-extrabold text-slate-800 font-mono">
                {tempC !== null && tempC !== undefined ? tempC.toFixed(1) : '-'}
              </span>
              <span className="text-xs font-semibold text-slate-400 ml-0.5">°C</span>
            </div>
            <div className="text-slate-300 font-light text-xl">|</div>
            <div>
              <span className="text-2xl font-extrabold text-slate-800 font-mono">
                {rhPct !== null && rhPct !== undefined ? rhPct.toFixed(0) : '-'}
              </span>
              <span className="text-xs font-semibold text-slate-400 ml-0.5">%RH</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <Badge variant={isOffline ? 'neutral' : 'success'} size="sm" dot={!isOffline}>
          {isOffline ? 'Offline' : 'Normal'}
        </Badge>
        <span className="text-[11px] text-slate-400 font-mono truncate">
          {isOffline ? `data terakhir: ${formattedTime}` : formattedTime}
        </span>
      </div>
    </Card>
  );
}
