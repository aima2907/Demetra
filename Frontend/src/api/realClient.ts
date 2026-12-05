import { ENV_CONFIG, TIMING_CONFIG } from '../config';
import type {
  CommandRequest,
  CommandResponse,
  EventLogItem,
  ForecastEvaluation,
  HistoryRangeId,
  HistoryResponse,
  PlantingAdvice,
  PlotProfile,
  PlotRecommendationResponse,
  RiceGrowthPhase,
  SeasonState,
  SystemSettings,
  TelemetryPayload,
  WeatherForecast,
} from '../types/awd';
import type { AwdApiClient, SeasonMutationPayload } from './types';

async function requestJson<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = TIMING_CONFIG.API_TIMEOUT_MS, headers, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const mergedHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string> | undefined),
  };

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

  async getLatest(): Promise<TelemetryPayload> {
    return requestJson<TelemetryPayload>('/api/latest');
  }

  async getHistory(range: HistoryRangeId): Promise<HistoryResponse> {
    return requestJson<HistoryResponse>(`/api/history?range=${encodeURIComponent(range)}`);
  }

  async sendCommand(request: CommandRequest): Promise<CommandResponse> {
    return requestJson<CommandResponse>('/api/command', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async getEvents(params?: { type?: string; limit?: number }): Promise<EventLogItem[]> {
    const qs = new URLSearchParams();
    if (params?.type && params.type !== 'ALL') qs.set('kind', params.type);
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
    return requestJson<SystemSettings>('/api/config');
  }

  async updateSettings(settings: SystemSettings): Promise<SystemSettings> {
    return requestJson<SystemSettings>('/api/config', {
      method: 'PUT',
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

  async getPlotProfile(plotId: string): Promise<PlotProfile> {
    return requestJson<PlotProfile>(`/api/plots/${encodeURIComponent(plotId)}`);
  }

  async updatePlotProfile(plotId: string, profile: PlotProfile): Promise<PlotProfile> {
    return requestJson<PlotProfile>(`/api/plots/${encodeURIComponent(plotId)}`, {
      method: 'PUT',
      body: JSON.stringify(profile),
    });
  }

  async getPlotRecommendations(
    plotId: string,
    profile?: PlotProfile
  ): Promise<PlotRecommendationResponse> {
    return requestJson<PlotRecommendationResponse>(
      `/api/plots/${encodeURIComponent(plotId)}/recommendations`,
      {
        method: 'POST',
        body: JSON.stringify(profile || {}),
      }
    );
  }

  async getSeasonState(plotId: string): Promise<SeasonState> {
    return requestJson<SeasonState>(`/api/plots/${encodeURIComponent(plotId)}/season`);
  }

  async updateSeasonState(
    plotId: string,
    payload: SeasonMutationPayload
  ): Promise<SeasonState> {
    return requestJson<SeasonState>(`/api/plots/${encodeURIComponent(plotId)}/season`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
}

export const realClient = new RealAwdClient();
