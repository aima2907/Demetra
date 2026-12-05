import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SystemProvider } from './context/SystemContext';
import Layout from './components/layout/Layout';

// Pages
import Overview from './pages/Overview';
import Monitoring from './pages/Monitoring';
import PumpControl from './pages/PumpControl';
import Plots from './pages/Plots';
import Weather from './pages/Weather';
import History from './pages/History';
import Logs from './pages/Logs';
import Settings from './pages/Settings';
import ForecastEvaluation from './pages/ForecastEvaluation';

export default function App() {
  return (
    <BrowserRouter>
      <SystemProvider>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Overview />} />
            <Route path="monitoring" element={<Monitoring />} />
            <Route path="pump-control" element={<PumpControl />} />
            <Route path="plots" element={<Plots />} />
            <Route path="weather" element={<Weather />} />
            <Route path="evaluation" element={<ForecastEvaluation />} />
            <Route path="history" element={<History />} />
            <Route path="logs" element={<Logs />} />
            <Route path="settings" element={<Settings />} />
            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </SystemProvider>
    </BrowserRouter>
  );
}
