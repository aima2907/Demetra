import React, { useState, useRef, useLayoutEffect, useCallback } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Activity, 
  Sliders, 
  CloudSun, 
  Target,
  History, 
  FileText, 
  Settings, 
  Sprout,
  X,
  Droplet
} from 'lucide-react';

const MENU_ITEMS = [
  { path: '/', label: 'Overview', icon: LayoutDashboard },
  { path: '/monitoring', label: 'Monitoring Sensor', icon: Activity },
  { path: '/pump-control', label: 'Kontrol Pompa', icon: Sliders },
  { path: '/plots', label: 'Petak & Tanaman', icon: Sprout },
  { path: '/weather', label: 'Monitoring Cuaca', icon: CloudSun },
  { path: '/evaluation', label: 'Evaluasi Prakiraan', icon: Target },
  { path: '/history', label: 'History', icon: History },
  { path: '/logs', label: 'Logs', icon: FileText },
  { path: '/settings', label: 'Pengaturan', icon: Settings },
];

export default function Sidebar({ isOpen, onClose }) {
  const location = useLocation();
  const navListRef = useRef(null);
  const itemRefs = useRef([]);
  const [indicator, setIndicator] = useState({ top: 0, height: 0, visible: false });
  const [enableTransition, setEnableTransition] = useState(false);

  const activeIndex = MENU_ITEMS.findIndex((item) =>
    item.path === '/'
      ? location.pathname === '/'
      : location.pathname.startsWith(item.path)
  );

  const updateIndicator = useCallback(() => {
    const activeEl = itemRefs.current[activeIndex];
    if (!activeEl) {
      setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const nextTop = activeEl.offsetTop;
    const nextHeight = activeEl.offsetHeight;

    setIndicator((prev) => {
      if (prev.visible && prev.top === nextTop && prev.height === nextHeight) {
        return prev;
      }
      return { top: nextTop, height: nextHeight, visible: true };
    });
  }, [activeIndex]);

  useLayoutEffect(() => {
    updateIndicator();

    if (!enableTransition) {
      const raf = requestAnimationFrame(() => setEnableTransition(true));
      return () => cancelAnimationFrame(raf);
    }
  }, [updateIndicator, enableTransition]);

  useLayoutEffect(() => {
    const listEl = navListRef.current;
    if (!listEl || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => updateIndicator());
    observer.observe(listEl);

    if (document.fonts?.ready) {
      document.fonts.ready.then(updateIndicator);
    }

    return () => observer.disconnect();
  }, [updateIndicator]);

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        onClick={onClose}
        aria-hidden={!isOpen}
        className={`fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-30 lg:hidden transition-opacity duration-300 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 w-64 bg-emerald-800 text-white flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:translate-x-0 motion-reduce:transition-none ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="p-5 border-b border-emerald-700/60 flex items-center justify-between">
          <div className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs border border-white/20 text-white flex items-center justify-center shadow-xs transition-transform duration-300 ease-out group-hover:scale-105">
              <Sprout className="w-5 h-5 text-emerald-300 transition-transform duration-300 group-hover:rotate-6" />
            </div>
            <div>
              <div className="font-bold text-white leading-tight text-base tracking-tight">
                Demetra
              </div>
              <div className="text-[11px] font-medium text-emerald-200/90 flex items-center gap-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                Smart Irrigation IoT
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Tutup navigasi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 pl-4 pr-0 py-4 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] font-bold tracking-wider uppercase text-emerald-200/60">
            Menu Utama
          </div>
          <div ref={navListRef} className="relative space-y-1">
            {/* Sliding Active Indicator with Concave Fillet Notches */}
            {indicator.visible && (
              <div
                aria-hidden="true"
                style={{
                  transform: `translate3d(0, ${indicator.top}px, 0)`,
                  height: `${indicator.height}px`,
                }}
                className={`pointer-events-none absolute top-0 left-0 right-0 bg-slate-50 rounded-l-2xl shadow-sm z-0 ${
                  enableTransition
                    ? 'transition-[transform,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none'
                    : 'opacity-100'
                }`}
              >
                {/* Left Accent Bar */}
                <span className="absolute left-1.5 top-2.5 bottom-2.5 w-1 rounded-full bg-emerald-600/90" />

                {/* Top Concave Notch */}
                <div className="hidden lg:block absolute -top-[19px] right-0 w-5 h-5 pointer-events-none">
                  <svg className="w-5 h-5 text-slate-50 fill-current" viewBox="0 0 20 20">
                    <path d="M 20 0 A 20 20 0 0 1 0 20 L 20 20 Z" />
                  </svg>
                </div>

                {/* Bottom Concave Notch */}
                <div className="hidden lg:block absolute -bottom-[19px] right-0 w-5 h-5 pointer-events-none">
                  <svg className="w-5 h-5 text-slate-50 fill-current" viewBox="0 0 20 20">
                    <path d="M 0 0 A 20 20 0 0 1 20 20 L 20 0 Z" />
                  </svg>
                </div>
              </div>
            )}

            {MENU_ITEMS.map((item, index) => {
              const Icon = item.icon;
              const isActive = index === activeIndex;

              return (
                <NavLink
                  key={item.path}
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  to={item.path}
                  onClick={onClose}
                  end={item.path === '/'}
                  className={`relative z-10 flex items-center justify-between gap-3 px-4 py-3 text-sm transition-all duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none ${
                    isActive
                      ? 'text-slate-900 font-bold rounded-l-2xl mr-0 pl-5'
                      : 'text-emerald-100 hover:text-white hover:bg-white/10 font-medium rounded-xl mr-3 group'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Icon
                      className={`w-5 h-5 shrink-0 transition-transform duration-200 ease-out ${
                        isActive
                          ? 'text-emerald-700 scale-110'
                          : 'text-emerald-200/80 group-hover:text-white group-hover:scale-110 group-hover:-rotate-3'
                      }`}
                    />
                    <span
                      className={`truncate transition-transform duration-200 ease-out ${
                        isActive ? 'translate-x-0.5' : 'group-hover:translate-x-1'
                      }`}
                    >
                      {item.label}
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full shrink-0 transition-all duration-200 ${
                      isActive
                        ? 'bg-emerald-600 opacity-100 scale-100 mr-1'
                        : 'bg-emerald-300/70 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0'
                    }`}
                  />
                </NavLink>
              );
            })}
          </div>
        </nav>

        {/* Hardware Spec Card in Sidebar Footer */}
        <div className="p-4 mx-3 mb-4 rounded-2xl bg-emerald-900/50 hover:bg-emerald-900/70 transition-colors duration-200 border border-emerald-600/30 text-white backdrop-blur-xs shadow-inner">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
              <Droplet className="w-4 h-4 text-emerald-300" />
            </div>
            <span className="text-xs font-bold text-white tracking-tight">Miniatur Sawah Demetra</span>
          </div>
          <p className="text-[11px] text-emerald-100/75 leading-relaxed">
            Bak 60 × 40 cm · ESP8266 · HC-SR04 · ADS1115 · 2 Pompa DC 12V
          </p>
          <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-emerald-200/70">
            <span>Sistem Irigasi Demetra</span>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              Aktif
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}
