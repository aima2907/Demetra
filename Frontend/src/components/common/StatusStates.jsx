import React from 'react';
import { AlertCircle, Database, Loader2, RefreshCw } from 'lucide-react';
import Card from './Card';

export function LoadingState({ message = 'Memuat data...' }) {
  return (
    <Card className="py-12 flex flex-col items-center justify-center text-center text-slate-500 gap-2.5">
      <Loader2 className="w-7 h-7 text-emerald-700 animate-spin" />
      <p className="text-xs font-medium text-slate-600">{message}</p>
    </Card>
  );
}

export function ErrorState({ title = 'Gagal memuat data', message, onRetry }) {
  return (
    <Card className="border-rose-200 bg-rose-50/50 py-8 px-6 flex flex-col items-center justify-center text-center gap-3">
      <div className="p-2.5 rounded-2xl bg-rose-100 text-rose-700">
        <AlertCircle className="w-6 h-6" />
      </div>
      <div>
        <h3 className="text-sm font-bold text-rose-900">{title}</h3>
        {message && <p className="text-xs text-rose-700 mt-1 max-w-md">{message}</p>}
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Coba Lagi</span>
        </button>
      )}
    </Card>
  );
}

export function EmptyState({ title = 'Belum ada data', message }) {
  return (
    <Card className="py-10 flex flex-col items-center justify-center text-center text-slate-400 gap-2">
      <Database className="w-9 h-9 text-slate-300" />
      <p className="text-sm font-semibold text-slate-600">{title}</p>
      {message && <p className="text-xs text-slate-500 max-w-md">{message}</p>}
    </Card>
  );
}
