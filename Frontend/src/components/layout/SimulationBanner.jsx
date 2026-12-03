import React from 'react';
import { useSystem } from '../../context/SystemContext';
import { DEMO_SCENARIOS } from '../../config';
import { Sparkles, FlaskConical } from 'lucide-react';

export default function SimulationBanner() {
  const { isMockMode, activeScenario, selectScenario } = useSystem();

  if (!isMockMode) return null;

  return (
    <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/15 to-emerald-500/10 border-b border-amber-200/80 px-4 py-2.5 text-xs text-amber-950 flex flex-col md:flex-row md:items-center justify-between gap-2.5 shadow-xs">
      <div className="flex items-center gap-2">
        <span className="p-1 rounded-md bg-amber-500 text-white shadow-xs shrink-0">
          <Sparkles className="w-3.5 h-3.5" />
        </span>
        <div>
          <span className="font-bold uppercase tracking-wider text-amber-900">
            Mode Mock Aktif (VITE_USE_MOCK=true):
          </span>{' '}
          <span className="text-slate-700">
            Simulasi telemetri tiap 5 detik & 6 skenario demo §10 tanpa hardware ESP8266.
          </span>
        </div>
      </div>

      {/* Panel kecil khusus mode dev untuk memilih skenario */}
      <div className="flex items-center gap-2 shrink-0">
        <label
          htmlFor="dev-scenario-select"
          className="inline-flex items-center gap-1 font-semibold text-emerald-900"
        >
          <FlaskConical className="w-3.5 h-3.5 text-emerald-700" />
          <span>Skenario Demo:</span>
        </label>
        <select
          id="dev-scenario-select"
          value={activeScenario}
          onChange={(e) => selectScenario(e.target.value)}
          className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 max-w-xs"
        >
          {DEMO_SCENARIOS.map((sc) => (
            <option key={sc.id} value={sc.id}>
              {sc.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
