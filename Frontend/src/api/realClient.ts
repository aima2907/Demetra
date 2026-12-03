import { ENV_CONFIG, TIMING_CONFIG } from '../config';
import type {
  AuthLoginResponse,
  CommandRequest,
  CommandResponse,
  EventLogItem,
  ForecastEvaluation,
  HistoryRangeId,
  HistoryResponse,
  PlantingAdvice,
  RiceGrowthPhase,
  SystemSettings,
  TelemetryPayload,
  WeatherForecast,
} from '../types/awd';
import type { AwdApiClient } from './types';

async function requestJson<T>(
  path: string,
  options: RequestInit & { token?: string; timeoutMs?: number } = {}
): Promise<T> {
  const { token, timeoutMs = TIMING_CONFIG.API_TIMEOUT_MS, headers, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const mergedHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string> | undefined),
  };

  if (token) {
    mergedHeaders.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${ENV_CONFIG.API_BASE_URL}${path}`, {
      ...rest,
      headers: mergedHeaders,
      signal: controller.signal,
    });

    const text = await res.text();
    const payload = text ? JSON.parse(text) : null;

    if (!res.ok) {
      const detail = payload?.detail || payload?.message || `HTTP ${res.status}`;
      throw new Error(detail);
    }

    return payload as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`Permintaan timeout (${Math.round(timeoutMs / 1000)} detik) ke server.`);
    }
    throw err instanceof Error ? err : new Error('Gagal menghubungi server backend.');
  } finally {
    clearTimeout(timer);
  }
}

class RealAwdClient implements AwdApiClient {
  public readonly isMock = false;

  async login(password: string): Promise<AuthLoginResponse> {
    return requestJson<AuthLoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  }

  async getLatest(): Promise<TelemetryPayload> {
    return requestJson<TelemetryPayload>('/api/latest');
  }

  async getHistory(range: HistoryRangeId): Promise<HistoryResponse> {
    return requestJson<HistoryResponse>(`/api/history?range=${encodeURIComponent(range)}`);
  }

  async sendCommand(request: CommandRequest, token: string): Promise<CommandResponse> {
    return requestJson<CommandResponse>('/api/command', {
      method: 'POST',
      token,
      body: JSON.stringify(request),
    });
  }

  async getEvents(params?: { type?: string; limit?: number }): Promise<EventLogItem[]> {
    const qs = new URLSearchParams();
    if (params?.type && params.type !== 'ALL') qs.set('type', params.type);
    if (params?.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return requestJson<EventLogItem[]>(`/api/events${query ? `?${query}` : ''}`);
  }

  async getWeather(): Promise<WeatherForecast> {
    return requestJson<WeatherForecast>('/api/weather');
  }

  async refreshWeather(): Promise<WeatherForecast> {
    return requestJson<WeatherForecast>('/api/weather/refresh', {
      method: 'POST',
      timeoutMs: TIMING_CONFIG.API_TIMEOUT_MS,
    });
  }

  async getSettings(): Promise<SystemSettings> {
    return requestJson<SystemSettings>('/api/settings');
  }

  async updateSettings(settings: SystemSettings, token?: string): Promise<SystemSettings> {
    return requestJson<SystemSettings>('/api/settings', {
      method: 'PUT',
      token,
      body: JSON.stringify(settings),
    });
  }

  async getForecastEvaluation(range: HistoryRangeId = '7d'): Promise<ForecastEvaluation> {
    return requestJson<ForecastEvaluation>(
      `/api/weather/evaluation?range=${encodeURIComponent(range)}`
    );
  }

  async getPlantingAdvice(phaseOverride?: RiceGrowthPhase): Promise<PlantingAdvice> {
    const qs = phaseOverride ? `?phase=${encodeURIComponent(phaseOverride)}` : '';
    return requestJson<PlantingAdvice>(`/api/advice${qs}`);
  }
}

export const realClient = new RealAwdClient();
