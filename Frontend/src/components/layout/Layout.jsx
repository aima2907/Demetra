import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import SimulationBanner from './SimulationBanner';
import { Menu } from 'lucide-react';

const PAGE_META = {
  '/': {
    title: 'Overview Dashboard',
    subtitle: 'Pemantauan status real-time & keputusan otomatisasi Demetra'
  },
  '/monitoring': {
    title: 'Monitoring Sensor',
    subtitle: 'Detail telemetri 4 sensor fisik: HC-SR04, Soil Moisture, Raindrop, DHT11'
  },
  '/pump-control': {
    title: 'Kontrol Pompa',
    subtitle: 'Pengendalian STOP/GO dan manual Pompa Inflow & Outflow dengan pelacakan ACK'
  },
  '/plots': {
    title: 'Petak & Tanaman',
    subtitle: 'Profil petak, perbandingan 4 komoditas, serta manajemen musim tanam'
  },
  '/weather': {
    title: 'Monitoring Cuaca',
    subtitle: 'Integrasi prakiraan cuaca BMKG & Open-Meteo untuk keputusan irigasi'
  },
  '/evaluation': {
    title: 'Evaluasi Prakiraan Cuaca',
    subtitle: 'Perbandingan akurasi prakiraan cuaca terhadap sensor hujan fisik untuk bab pengujian'
  },
  '/history': {
    title: 'Riwayat Sensor',
    subtitle: 'Analisis tren historis ketinggian air & kelembapan tanah beserta ekspor CSV'
  },
  '/logs': {
    title: 'Log Aktivitas Sistem',
    subtitle: 'Catatan kejadian pompa, fail-safe, deteksi cuaca, dan operasi otomatis'
  },
  '/settings': {
    title: 'Pengaturan Sistem',
    subtitle: 'Konfigurasi parameter Demetra, kalibrasi sensor, MQTT, dan simulasi pengujian'
  }
};

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const currentMeta = PAGE_META[location.pathname] || {
    title: 'Demetra',
    subtitle: 'Monitoring & Pengendalian Otomatis'
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar Component */}
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Mobile Top Header bar for hamburger */}
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-20 shadow-xs">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            aria-label="Buka navigasi"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="font-bold text-slate-800 text-sm">
            Demetra
          </div>
          <div className="w-5" />
        </div>

        {/* Global Simulation Banner */}
        <SimulationBanner />

        {/* Desktop & Main Header */}
        <Header title={currentMeta.title} subtitle={currentMeta.subtitle} />

        {/* Dynamic Page Outlet */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          <div key={location.pathname} className="animate-page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

