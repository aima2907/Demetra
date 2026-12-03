import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient } from '../api';
import { DEFAULT_SETTINGS, DEMO_SCENARIOS } from '../config';
import { useWebSocket } from '../hooks/useWebSocket';
import type {
  CommandAction,
  CommandResponse,
  EventLogItem,
  SystemSettings,
  TelemetryPayload,
  WeatherForecast,
  WsConnectionStatus,
} from '../types/awd';

interface SystemContextValue {
  isMockMode: boolean;
  telemetry: TelemetryPayload | null;
  telemetryLoading: boolean;
  telemetryError: string | null;
  weather: WeatherForecast | null;
  weatherLoading: boolean;
  weatherError: string | null;
  settings: SystemSettings;
  settingsLoading: boolean;
  settingsError: string | null;
  events: EventLogItem[];
  eventsLoading: boolean;
  eventsError: string | null;
  wsStatus: WsConnectionStatus;
  isWsConnected: boolean;
  reconnectAttempt: number;

  // Auth untuk kontrol pompa (token hanya di memori React, BUKAN localStorage)
  authToken: string | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  authError: string | null;
  loginControl: (password: string) => Promise<boolean>;
  logoutControl: () => void;

  // Perintah & respons backend
  lastCommandResponse: CommandResponse | null;
  commandPending: boolean;
  clearCommandResponse: () => void;
  sendPumpCommand: (action: CommandAction, value?: boolean) => Promise<CommandResponse>;

  // Refresh & mutasi data
  reloadAll: () => Promise<void>;
  refreshWeather: () => Promise<WeatherForecast>;
  loadEvents: (type?: string) => Promise<void>;
  saveSettings: (nextSettings: SystemSettings) => Promise<SystemSettings>;

  // Skenario dev / demo (§10)
  activeScenario: string;
  selectScenario: (scenarioId: string) => Promise<void>;
  simulateWeatherFailure: (mode: 'timeout' | 'sensor_mode' | 'stale' | 'normal') => Promise<void>;
}

const SystemContext = createContext<SystemContextValue | null>(null);

export function SystemProvider({ children }: { children: React.ReactNode }) {
  const [telemetry, setTelemetry] = useState<TelemetryPayload | null>(null);
  const [telemetryLoading, setTelemetryLoading] = useState(true);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [events, setEvents] = useState<EventLogItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState<string | null>(null);

  // Token autentikasi hanya di state memori React (tidak pernah di localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [lastCommandResponse, setLastCommandResponse] = useState<CommandResponse | null>(null);
  const [commandPending, setCommandPending] = useState(false);

  const [activeScenario, setActiveScenario] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const param = params.get('scenario');
    if (param && DEMO_SCENARIOS.some((s) => s.id === param)) {
      return param;
    }
    return 's1_auto_fill';
  });

  const handleWsTelemetry = useCallback((payload: TelemetryPayload) => {
    setTelemetry(payload);
    setTelemetryError(null);
  }, []);

  const { wsStatus, isWsConnected, reconnectAttempt } = useWebSocket({
    onMessage: handleWsTelemetry,
    enabled: true,
  });

  const loadEvents = useCallback(async (type?: string) => {
    setEventsLoading(true);
    setEventsError(null);
    try {
      const list = await apiClient.getEvents({ type, limit: 100 });
      setEvents(list);
    } catch (err) {
      setEventsError(err instanceof Error ? err.message : 'Gagal memuat log kejadian.');
    } finally {
      setEventsLoading(false);
    }
  }, []);

  const reloadAll = useCallback(async () => {
    setTelemetryLoading(true);
    setWeatherLoading(true);
    setSettingsLoading(true);
    setTelemetryError(null);
    setWeatherError(null);
    setSettingsError(null);

    await Promise.all([
      apiClient
        .getLatest()
        .then((data) => setTelemetry(data))
        .catch((err) =>
          setTelemetryError(err instanceof Error ? err.message : 'Gagal memuat telemetri.')
        )
        .finally(() => setTelemetryLoading(false)),
      apiClient
        .getWeather()
        .then((data) => setWeather(data))
        .catch((err) =>
          setWeatherError(err instanceof Error ? err.message : 'Gagal memuat prakiraan cuaca.')
        )
        .finally(() => setWeatherLoading(false)),
      apiClient
        .getSettings()
        .then((data) => setSettings(data))
        .catch((err) =>
          setSettingsError(err instanceof Error ? err.message : 'Gagal memuat pengaturan.')
        )
        .finally(() => setSettingsLoading(false)),
      loadEvents(),
    ]);
  }, [loadEvents]);

  useEffect(() => {
    if (apiClient.isMock && apiClient.applyScenario) {
      const params = new URLSearchParams(window.location.search);
      const param = params.get('scenario');
      if (param && DEMO_SCENARIOS.some((s) => s.id === param)) {
        apiClient.applyScenario(param);
        setActiveScenario(param);
      }
    }
    void reloadAll();
  }, [reloadAll]);

  const loginControl = useCallback(async (password: string): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiClient.login(password);
      setAuthToken(res.token);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login kontrol gagal.');
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const logoutControl = useCallback(() => {
    setAuthToken(null);
    setAuthError(null);
    setLastCommandResponse(null);
  }, []);

  const clearCommandResponse = useCallback(() => {
    setLastCommandResponse(null);
  }, []);

  const sendPumpCommand = useCallback(
    async (action: CommandAction, value = true): Promise<CommandResponse> => {
      setCommandPending(true);
      try {
        const res = await apiClient.sendCommand(
          { action, value, timestamp: new Date().toISOString() },
          authToken || ''
        );
        setLastCommandResponse(res);
        // Sinkronkan telemetri & log terbaru
        const [latestRes, evtRes] = await Promise.allSettled([
          apiClient.getLatest(),
          apiClient.getEvents({ limit: 100 }),
        ]);
        if (latestRes.status === 'fulfilled') setTelemetry(latestRes.value);
        if (evtRes.status === 'fulfilled') setEvents(evtRes.value);
        return res;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Perintah gagal dikirim ke server.';
        const rejected: CommandResponse = {
          accepted: false,
          status: 'rejected',
          message,
          action,
          value,
          state: telemetry?.state,
        };
        setLastCommandResponse(rejected);
        return rejected;
      } finally {
        setCommandPending(false);
      }
    },
    [authToken, telemetry?.state]
  );

  const refreshWeather = useCallback(async (): Promise<WeatherForecast> => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const updated = await apiClient.refreshWeather();
      setWeather(updated);
      const latestEvents = await apiClient.getEvents({ limit: 100 });
      setEvents(latestEvents);
      return updated;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui prakiraan cuaca.';
      setWeatherError(msg);
      throw err;
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  const saveSettings = useCallback(
    async (nextSettings: SystemSettings): Promise<SystemSettings> => {
      setSettingsError(null);
      const saved = await apiClient.updateSettings(nextSettings, authToken || undefined);
      setSettings(saved);
      const latestEvents = await apiClient.getEvents({ limit: 100 });
      setEvents(latestEvents);
      return saved;
    },
    [authToken]
  );

  const selectScenario = useCallback(async (scenarioId: string) => {
    if (!apiClient.isMock || !apiClient.applyScenario) return;
    apiClient.applyScenario(scenarioId);
    setActiveScenario(scenarioId);

    const url = new URL(window.location.href);
    url.searchParams.set('scenario', scenarioId);
    window.history.replaceState({}, '', url.toString());

    setLastCommandResponse(null);
    const [latest, wData, evt] = await Promise.all([
      apiClient.getLatest(),
      apiClient.getWeather(),
      apiClient.getEvents({ limit: 100 }),
    ]);
    setTelemetry(latest);
    setWeather(wData);
    setEvents(evt);
    setWeatherError(null);
    setTelemetryError(null);
  }, []);

  const simulateWeatherFailure = useCallback(
    async (mode: 'timeout' | 'sensor_mode' | 'stale' | 'normal') => {
      if (!apiClient.isMock || !apiClient.simulateWeatherFailure) return;
      apiClient.simulateWeatherFailure(mode);
      if (mode !== 'timeout') {
        const [latest, wData, evt] = await Promise.all([
          apiClient.getLatest(),
          apiClient.getWeather(),
          apiClient.getEvents({ limit: 100 }),
        ]);
        setTelemetry(latest);
        setWeather(wData);
        setEvents(evt);
        setWeatherError(null);
      }
    },
    []
  );

  const value: SystemContextValue = {
    isMockMode: apiClient.isMock,
    telemetry,
    telemetryLoading,
    telemetryError,
    weather,
    weatherLoading,
    weatherError,
    settings,
    settingsLoading,
    settingsError,
    events,
    eventsLoading,
    eventsError,
    wsStatus,
    isWsConnected,
    reconnectAttempt,
    authToken,
    isAuthenticated: Boolean(authToken),
    authLoading,
    authError,
    loginControl,
    logoutControl,
    lastCommandResponse,
    commandPending,
    clearCommandResponse,
    sendPumpCommand,
    reloadAll,
    refreshWeather,
    loadEvents,
    saveSettings,
    activeScenario,
    selectScenario,
    simulateWeatherFailure,
  };

  return <SystemContext.Provider value={value}>{children}</SystemContext.Provider>;
}

export function useSystem(): SystemContextValue {
  const ctx = useContext(SystemContext);
  if (!ctx) {
    throw new Error('useSystem must be used within a SystemProvider');
  }
  return ctx;
}
