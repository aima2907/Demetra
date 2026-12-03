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

export interface AwdApiClient {
  readonly isMock: boolean;
  login(password: string): Promise<AuthLoginResponse>;
  getLatest(): Promise<TelemetryPayload>;
  getHistory(range: HistoryRangeId): Promise<HistoryResponse>;
  sendCommand(request: CommandRequest, token: string): Promise<CommandResponse>;
  getEvents(params?: { type?: string; limit?: number }): Promise<EventLogItem[]>;
  getWeather(): Promise<WeatherForecast>;
  refreshWeather(): Promise<WeatherForecast>;
  getSettings(): Promise<SystemSettings>;
  updateSettings(settings: SystemSettings, token?: string): Promise<SystemSettings>;
  getForecastEvaluation(range?: HistoryRangeId): Promise<ForecastEvaluation>;
  getPlantingAdvice(phaseOverride?: RiceGrowthPhase): Promise<PlantingAdvice>;

  // Helper khusus mode mock (opsional pada realClient)
  applyScenario?(scenarioId: string): void;
  getCurrentScenario?(): string;
  subscribeMockTick?(listener: (telemetry: TelemetryPayload) => void): () => void;
  simulateWeatherFailure?(mode: 'timeout' | 'sensor_mode' | 'stale' | 'normal'): void;
}
