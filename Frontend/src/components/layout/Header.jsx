import React from 'react';
import { useSystem } from '../../context/SystemContext';
import { formatTimeWIB } from '../../utils/formatters';
import StateBadge from '../common/StateBadge';
import { Cpu, Radio, Clock, AlertOctagon, Wifi, WifiOff } from 'lucide-react';

export default function Header({ title, subtitle }) {
  const {
    telemetry,
    isMockMode,
    wsStatus,
    isWsConnected,
    isAuthenticated,
    sendPumpCommand,
  } = useSystem();

  const isOffline = telemetry?.device_status === 'OFFLINE';
  const currentState = telemetry?.state || 'IDLE';
  const isFault = currentState === 'FAULT';

  return (
    <header className="bg-slate-50 border-b border-slate-200/80 px-4 md:px-6 py-4 sticky top-0 z-20">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Title & Subtitle */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl md:text-2xl font-bold text-slate-800 tracking-tight">
              {title}
            </h1>
            <StateBadge state={currentState} size="sm" />
          </div>
          {subtitle && (
            <p className="text-xs md:text-sm text-slate-500 mt-0.5">{subtitle}</p>
          )}
        </div>

        {/* Status Indicators & Emergency Button */}
        <div className="flex flex-wrap items-center gap-2">
          {/* ESP8266 Status (LWT) */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs shadow-xs ${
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
              {isOffline ? 'OFFLINE' : 'ONLINE'}
            </span>
          </div>

          {/* WebSocket Stream Status */}
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/90 text-xs shadow-xs">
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
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/90 text-xs shadow-xs">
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
          <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/90 text-xs text-slate-500 shadow-xs">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Pembaruan:</span>
            <span className="font-mono font-medium text-slate-700">
              {formatTimeWIB(telemetry?.timestamp)}
            </span>
          </div>

          {/* Emergency Stop Button */}
          <button
            onClick={() => sendPumpCommand('emergency_stop', true)}
            disabled={isOffline || isFault || !isAuthenticated}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition-colors shadow-xs active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed"
            title={
              !isAuthenticated
                ? 'Login di halaman Kontrol Pompa untuk mengirim perintah darurat'
                : isOffline
                ? 'Perangkat offline'
                : 'Matikan paksa kedua pompa segera'
            }
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            <span>Darurat</span>
          </button>
        </div>
      </div>
    </header>
  );
}
