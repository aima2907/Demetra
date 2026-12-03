import React, { useState } from 'react';
import Card from '../common/Card';
import { Lock, KeyRound, Loader2, AlertCircle } from 'lucide-react';
import { ENV_CONFIG } from '../../config';

export default function AuthLoginCard({
  onLogin,
  loading = false,
  error = null,
  title = 'Autentikasi Kontrol Pompa',
  subtitle = 'Masukkan password kontrol dari environment untuk mengirim perintah ke aktuator.',
}) {
  const [password, setPassword] = useState('');
  const hasEnvPassword = !ENV_CONFIG.USE_MOCK || Boolean(ENV_CONFIG.CONTROL_PASSWORD);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password.trim() || loading) return;
    const ok = await onLogin(password);
    if (ok) {
      setPassword('');
    }
  };

  return (
    <Card className="max-w-md mx-auto border-emerald-200/80">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-100">
          <Lock className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-800">{title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
      </div>

      {!hasEnvPassword && (
        <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            Variable <code className="font-mono font-bold">VITE_CONTROL_PASSWORD</code> belum diset di{' '}
            <code className="font-mono">.env.local</code>. Tambahkan terlebih dahulu lalu muat ulang dev server.
          </span>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="control-password" className="block text-xs font-semibold text-slate-700 mb-1">
            Password Kontrol
          </label>
          <div className="relative">
            <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              id="control-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password kontrol..."
              autoComplete="current-password"
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Token autentikasi disimpan hanya di memori sesi (bukan localStorage).
          </p>
        </div>

        <button
          type="submit"
          disabled={loading || !password.trim()}
          className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memverifikasi...</span>
            </>
          ) : (
            <span>Masuk ke Kontrol Pompa</span>
          )}
        </button>
      </form>
    </Card>
  );
}
