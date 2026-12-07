import React from 'react';
import { useSystem } from '../../context/SystemContext';
import { formatTimeWIB } from '../../utils/formatters';
import StateBadge from '../common/StateBadge';
import { Cpu, Radio, Clock, AlertOctagon, Wifi, WifiOff } from 'lucide-react';

export default function Header({ title, subtitle }) {
  const {
    telemetry,
    isMockMode,
    isTelemetryStale,
    telemetryAgeSeconds,
    wsStatus,
    isWsConnected,
    sendPumpCommand,
  } = useSystem();

  const isOffline = telemetry?.device_status === 'OFFLINE' || isTelemetryStale;
  const currentState = telemetry?.state || 'IDLE';
  const isFault = currentState === 'FAULT';

  return (
    <header className="bg-slate-50 border-b border-slate-200/80 px-4 md:px-6 lg:px-8 py-4 sticky top-0 z-20">
      <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4">
        {/* Title & Subtitle */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-xl md:text-2xl font-bold text-slate-800 tracking-tight truncate">
              {title}
            </h1>
            <StateBadge state={currentState} size="sm" />
          </div>
          {subtitle && (
            <p className="text-xs md:text-sm text-slate-500 mt-0.5 truncate" title={subtitle}>
              {subtitle}
            </p>
          )}
        </div>

        {/* Status Indicators & Emergency Button */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          {/* ESP8266 Status (LWT) */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs shadow-xs whitespace-nowrap ${
              isOffline
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-white border-slate-200/90 text-slate-700'
            }`}
          >
            <Cpu className="w-3.5 h-3.5 shrink-0" />
            <span className="text-slate-500">Perangkat:</span>
            <span
              className={`inline-flex items-center gap-1 font-bold ${
                isOffline ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isOffline ? 'bg-rose-500' : 'bg-emerald-500 animate-pulse'
                }`}
              />
              {telemetry?.device_status === 'OFFLINE'
                ? 'OFFLINE'
                : isTelemetryStale
                ? `HILANG (${telemetryAgeSeconds}s)`
                : 'ONLINE'}
            </span>
          </div>

          {/* WebSocket Stream Status */}
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/90 text-xs shadow-xs whitespace-nowrap">
            {isWsConnected ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-600" />
            )}
            <span className="text-slate-500">Stream:</span>
            <span
              className={`font-semibold ${
                isWsConnected ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {wsStatus === 'CONNECTING'
                ? 'Menyambung...'
                : isWsConnected
                ? 'Terhubung'
                : 'Terputus'}
            </span>
          </div>

          {/* Sumber Data Badge */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/90 text-xs shadow-xs whitespace-nowrap">
            <Radio className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-slate-500">Sumber:</span>
            <span
              className={`font-semibold ${
                isMockMode ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {isMockMode ? 'Mock Simulasi' : 'Backend API'}
            </span>
          </div>

          {/* Last Updated Time WIB */}
          <div className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/90 text-xs text-slate-500 shadow-xs whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Pembaruan:</span>
            <span className="font-mono font-medium text-slate-700">
              {formatTimeWIB(telemetry?.timestamp)}
            </span>
          </div>

          {/* Emergency Stop Button (STOP selalu aktif walau offline sesuai PRD §10) */}
          <button
            onClick={() => sendPumpCommand('stop', true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition-colors shadow-xs active:scale-95 whitespace-nowrap shrink-0"
            title="Hentikan paksa kedua pompa segera (STOP)"
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            <span>STOP</span>
          </button>
        </div>
      </div>
    </header>
  );
}
