import React from 'react';
import Card from '../common/Card';
import { Droplet, ArrowDown, ArrowUp } from 'lucide-react';
import { AWD_THRESHOLDS, SYSTEM_LIMITS } from '../../config';
import { formatSignedLevelCm } from '../../utils/formatters';

export default function WaterLevelVisualizer({
  levelCm = 4.2,
  thresholds = {
    fill_on_cm: AWD_THRESHOLDS.FILL_ON_CM,
    fill_off_cm: AWD_THRESHOLDS.FILL_OFF_CM,
    drain_on_cm: AWD_THRESHOLDS.DRAIN_ON_CM,
  },
  isFilling = false,
  isDraining = false,
  isOffline = false,
}) {
  const minScaleCm = SYSTEM_LIMITS.TUBE_VISUAL_MIN_CM; // -5 cm
  const maxScaleCm = SYSTEM_LIMITS.TUBE_VISUAL_MAX_CM; // 10 cm
  const spanCm = maxScaleCm - minScaleCm;

  const toPct = (cm) => Math.max(0, Math.min(100, ((cm - minScaleCm) / spanCm) * 100));

  const safeLevel = levelCm ?? 0;
  const fillPercentage = isOffline ? 0 : toPct(safeLevel);
  const groundLinePct = toPct(0);
  const lowLinePct = toPct(thresholds.fill_on_cm);
  const targetLinePct = toPct(thresholds.fill_off_cm);
  const drainLinePct = toPct(thresholds.drain_on_cm);

  const isOverflow = levelCm !== null && levelCm >= thresholds.drain_on_cm;
  const isBelowGround = levelCm !== null && levelCm < 0;
  const isLow = levelCm !== null && levelCm < thresholds.fill_on_cm;
  const isTargetZone =
    levelCm !== null && levelCm >= thresholds.fill_on_cm && levelCm <= thresholds.fill_off_cm;

  return (
    <Card className={`flex flex-col justify-between h-full ${isOffline ? 'opacity-60' : ''}`}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
            <Droplet className="w-4 h-4 text-sky-600" />
            <span>Visualisasi Tabung Demetra</span>
          </h3>
          <p className="text-xs text-slate-400">
            Penampang ketinggian air dalam tabung ukur sawah (mendukung level negatif)
          </p>
        </div>
        <div className="text-right">
          {isOffline ? (
            <span className="text-sm font-bold text-slate-400">Offline</span>
          ) : (
            <>
              <span
                className={`text-2xl font-extrabold font-mono ${
                  isBelowGround ? 'text-rose-700' : 'text-slate-800'
                }`}
              >
                {formatSignedLevelCm(levelCm, 1)}
              </span>
              <span className="text-xs font-semibold text-slate-400 ml-1">cm</span>
              {isBelowGround && (
                <span className="block text-[10px] font-semibold text-rose-600">
                  di bawah permukaan tanah
                </span>
              )}
            </>
          )}
        </div>
      </div>

      <div className="flex gap-5 items-center justify-center py-2">
        {/* Scale Numbers */}
        <div className="h-64 flex flex-col justify-between text-right text-[11px] font-mono text-slate-400 font-medium py-1 shrink-0">
          <span>{maxScaleCm} cm</span>
          <span className="text-amber-600 font-bold">{thresholds.drain_on_cm} cm (Luap)</span>
          <span className="text-emerald-600 font-bold">{thresholds.fill_off_cm} cm (Target)</span>
          <span className="text-sky-600 font-bold">{thresholds.fill_on_cm} cm (Isi)</span>
          <span className="text-slate-600 font-bold">0 cm (Tanah)</span>
          <span className="text-rose-600">{minScaleCm} cm</span>
        </div>

        {/* Tube Graphic */}
        <div className="relative w-28 h-64 bg-slate-100 rounded-3xl border-2 border-slate-300/80 shadow-inner overflow-hidden flex flex-col justify-end p-1.5 shrink-0">
          <div className="absolute top-0 bottom-0 left-2 w-3 bg-white/40 rounded-full blur-[1px] pointer-events-none z-10" />

          {/* Ground level 0 cm */}
          <div
            className="absolute left-0 right-0 border-b-2 border-slate-500/70 z-10 flex items-center justify-end pr-1 pointer-events-none"
            style={{ bottom: `${groundLinePct}%` }}
          >
            <span className="bg-slate-600 text-white text-[9px] px-1 rounded-sm font-bold">
              0 cm
            </span>
          </div>

          {/* DRAIN THRESHOLD */}
          <div
            className="absolute left-0 right-0 border-b-2 border-dashed border-amber-500 z-10 flex items-center justify-end pr-1 pointer-events-none"
            style={{ bottom: `${drainLinePct}%` }}
          >
            <span className="bg-amber-500 text-white text-[9px] px-1 rounded-sm font-bold">
              {thresholds.drain_on_cm} cm
            </span>
          </div>

          {/* TARGET THRESHOLD */}
          <div
            className="absolute left-0 right-0 border-b-2 border-dashed border-emerald-500 z-10 flex items-center justify-end pr-1 pointer-events-none"
            style={{ bottom: `${targetLinePct}%` }}
          >
            <span className="bg-emerald-600 text-white text-[9px] px-1 rounded-sm font-bold">
              {thresholds.fill_off_cm} cm
            </span>
          </div>

          {/* FILL THRESHOLD */}
          <div
            className="absolute left-0 right-0 border-b-2 border-dashed border-sky-500 z-10 flex items-center justify-end pr-1 pointer-events-none"
            style={{ bottom: `${lowLinePct}%` }}
          >
            <span className="bg-sky-600 text-white text-[9px] px-1 rounded-sm font-bold">
              {thresholds.fill_on_cm} cm
            </span>
          </div>

          {/* Water body */}
          <div
            className={`w-full rounded-2xl transition-all duration-700 ease-out relative overflow-hidden ${
              isOverflow
                ? 'bg-gradient-to-t from-amber-600 to-amber-400'
                : isBelowGround
                ? 'bg-gradient-to-t from-rose-700 to-sky-500'
                : isLow
                ? 'bg-gradient-to-t from-sky-600 to-sky-400'
                : 'bg-gradient-to-t from-emerald-600 via-teal-500 to-sky-400'
            }`}
            style={{ height: `${fillPercentage}%` }}
          >
            <div className="absolute inset-x-0 top-0 h-2 bg-white/30 rounded-full animate-water-flow" />

            {(isFilling || isDraining) && !isOffline && (
              <div className="absolute inset-0 flex items-center justify-center opacity-45">
                {isFilling ? (
                  <ArrowDown className="w-7 h-7 text-white animate-bounce" />
                ) : (
                  <ArrowUp className="w-7 h-7 text-white animate-bounce" />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Status legend */}
        <div className="flex-1 space-y-3 text-xs min-w-0">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">
              Status Zona Genangan
            </span>
            <span className="font-bold text-slate-800 text-sm mt-0.5 block">
              {isOffline
                ? 'Data Offline'
                : isOverflow
                ? 'Batas Luap (Kelebihan Air)'
                : isBelowGround
                ? 'Di Bawah Permukaan Tanah'
                : isLow
                ? 'Air Rendah (Perlu Pengisian)'
                : isTargetZone
                ? 'Zona Optimal Demetra'
                : 'Di Atas Target'}
            </span>
          </div>

          <div className="space-y-1.5 text-[11px] text-slate-600">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
              <span>
                <strong>&lt; 0 cm:</strong> Air di bawah permukaan tanah
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shrink-0" />
              <span>
                <strong>&lt; {thresholds.fill_on_cm} cm:</strong> Pompa Isi ON
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
              <span>
                <strong>{thresholds.fill_off_cm} cm:</strong> Target genangan (OFF)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
              <span>
                <strong>&ge; {thresholds.drain_on_cm} cm:</strong> Pompa Buang ON
              </span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
