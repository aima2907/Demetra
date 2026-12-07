import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient } from '../api';
import { DEFAULT_SETTINGS, DEMO_SCENARIOS, SYSTEM_LIMITS } from '../config';
import { useWebSocket } from '../hooks/useWebSocket';
import type {
  CommandAction,
  CommandRequest,
  CommandResponse,
  EventLogItem,
  SeasonState,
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
  isTelemetryStale: boolean;
  telemetryAgeSeconds: number;
  weather: WeatherForecast | null;
  weatherLoading: boolean;
  weatherError: string | null;
  settings: SystemSettings;
  settingsLoading: boolean;
  settingsError: string | null;
  events: EventLogItem[];
  eventsLoading: boolean;
  eventsError: string | null;
  seasonState: SeasonState | null;
  seasonLoading: boolean;
  wsStatus: WsConnectionStatus;
  isWsConnected: boolean;
  reconnectAttempt: number;

  // Perintah & respons backend (tanpa gate login sesuai PRD §2)
  lastCommandRequest: CommandRequest | null;
  lastCommandResponse: CommandResponse | null;
  commandPending: boolean;
  clearCommandResponse: () => void;
  sendPumpCommand: (action: CommandAction, value?: boolean) => Promise<CommandResponse>;

  // Refresh & mutasi data
  reloadAll: () => Promise<void>;
  reloadSeason: () => Promise<void>;
  setSeasonStateDirect: (next: SeasonState) => void;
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
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [events, setEvents] = useState<EventLogItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState<string | null>(null);

  const [seasonState, setSeasonState] = useState<SeasonState | null>(null);
  const [seasonLoading, setSeasonLoading] = useState(true);

  const [lastCommandRequest, setLastCommandRequest] = useState<CommandRequest | null>(null);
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

  // Update timer tiap 1 detik untuk menghitung umur data (badge > 30 detik = device hilang)
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const telemetryAgeSeconds = telemetry?.timestamp
    ? Math.max(0, Math.floor((nowMs - new Date(telemetry.timestamp).getTime()) / 1000))
    : 0;

  const isTelemetryStale =
    Boolean(telemetry) &&
    (telemetry?.device_status === 'OFFLINE' ||
      telemetryAgeSeconds > SYSTEM_LIMITS.TELEMETRY_STALE_SECONDS);

  const handleWsTelemetry = useCallback((payload: TelemetryPayload) => {
    setTelemetry(payload);
    setTelemetryError(null);
  }, []);

  const handleWsDeviceStatus = useCallback((online: boolean) => {
    setTelemetry((prev) =>
      prev ? { ...prev, device_status: online ? 'ONLINE' : 'OFFLINE' } : prev
    );
  }, []);

  const handleWsWeatherUpdate = useCallback((data: Record<string, unknown>) => {
    setWeather((prev) => (prev ? { ...prev, ...data } : prev));
  }, []);

  const reloadAllRef = React.useRef<() => void>(() => {});

  const { wsStatus, isWsConnected, reconnectAttempt } = useWebSocket({
    onMessage: handleWsTelemetry,
    onDeviceStatus: handleWsDeviceStatus,
    onWeatherUpdate: handleWsWeatherUpdate,
    onReconnect: () => reloadAllRef.current(),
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

  const reloadSeason = useCallback(async () => {
    setSeasonLoading(true);
    try {
      const s = await apiClient.getSeasonState('petak-1');
      setSeasonState(s);
    } catch {
      // Abaikan bila endpoint petak belum tersedia
    } finally {
      setSeasonLoading(false);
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
      reloadSeason(),
    ]);
  }, [loadEvents, reloadSeason]);

  reloadAllRef.current = () => {
    void reloadAll();
  };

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

  const clearCommandResponse = useCallback(() => {
    setLastCommandResponse(null);
  }, []);

  const sendPumpCommand = useCallback(
    async (action: CommandAction, value = true): Promise<CommandResponse> => {
      const req: CommandRequest = {
        action,
        value,
        command_id: `cmd-${Date.now()}`,
        season_version: seasonState?.season_version,
        timestamp: new Date().toISOString(),
      };
      setLastCommandRequest(req);
      setCommandPending(true);
      try {
        const res = await apiClient.sendCommand(req);
        setLastCommandResponse(res);
        const [latestRes, evtRes, seasonRes] = await Promise.allSettled([
          apiClient.getLatest(),
          apiClient.getEvents({ limit: 100 }),
          apiClient.getSeasonState('petak-1'),
        ]);
        if (latestRes.status === 'fulfilled') setTelemetry(latestRes.value);
        if (evtRes.status === 'fulfilled') setEvents(evtRes.value);
        if (seasonRes.status === 'fulfilled') setSeasonState(seasonRes.value);
        return res;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Perintah gagal dikirim ke server.';
        const rejected: CommandResponse = {
          accepted: false,
          status: 'rejected',
          ack_status: 'rejected',
          command_id: req.command_id,
          message,
          action,
          value,
          state: telemetry?.state,
          timestamp: new Date().toISOString(),
        };
        setLastCommandResponse(rejected);
        return rejected;
      } finally {
        setCommandPending(false);
      }
    },
    [seasonState?.season_version, telemetry?.state]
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

  const saveSettings = useCallback(async (nextSettings: SystemSettings): Promise<SystemSettings> => {
    setSettingsError(null);
    const saved = await apiClient.updateSettings(nextSettings);
    setSettings(saved);
    const latestEvents = await apiClient.getEvents({ limit: 100 });
    setEvents(latestEvents);
    return saved;
  }, []);

  const selectScenario = useCallback(
    async (scenarioId: string) => {
      if (!apiClient.isMock || !apiClient.applyScenario) return;
      apiClient.applyScenario(scenarioId);
      setActiveScenario(scenarioId);

      const url = new URL(window.location.href);
      url.searchParams.set('scenario', scenarioId);
      window.history.replaceState({}, '', url.toString());

      await reloadAll();
    },
    [reloadAll]
  );

  const simulateWeatherFailure = useCallback(
    async (mode: 'timeout' | 'sensor_mode' | 'stale' | 'normal') => {
      if (!apiClient.isMock || !apiClient.simulateWeatherFailure) return;
      apiClient.simulateWeatherFailure(mode);
      await reloadAll();
    },
    [reloadAll]
  );

  const value: SystemContextValue = {
    isMockMode: apiClient.isMock,
    telemetry,
    telemetryLoading,
    telemetryError,
    isTelemetryStale,
    telemetryAgeSeconds,
    weather,
    weatherLoading,
    weatherError,
    settings,
    settingsLoading,
    settingsError,
    events,
    eventsLoading,
    eventsError,
    seasonState,
    seasonLoading,
    wsStatus,
    isWsConnected,
    reconnectAttempt,
    lastCommandRequest,
    lastCommandResponse,
    commandPending,
    clearCommandResponse,
    sendPumpCommand,
    reloadAll,
    reloadSeason,
    setSeasonStateDirect: setSeasonState,
    refreshWeather,
    loadEvents,
    saveSettings,
    activeScenario,
    selectScenario,
    simulateWeatherFailure,
  };

  return <SystemContext.Provider value={value}>{children}</SystemContext.Provider>;
}

export function useSystem() {
  const ctx = useContext(SystemContext);
  if (!ctx) throw new Error('useSystem harus digunakan di dalam SystemProvider');
  return ctx;
}
