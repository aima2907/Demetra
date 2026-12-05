import type {
  CommandRequest,
  CommandResponse,
  CropId,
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

export interface SeasonMutationPayload {
  action: 'start_season' | 'end_season' | 'set_stop' | 'set_go';
  crop_id?: CropId | null;
  previous_version: number;
}

export interface AwdApiClient {
  readonly isMock: boolean;
  getLatest(): Promise<TelemetryPayload>;
  getHistory(range: HistoryRangeId): Promise<HistoryResponse>;
  sendCommand(request: CommandRequest): Promise<CommandResponse>;
  getEvents(params?: { type?: string; limit?: number }): Promise<EventLogItem[]>;
  getWeather(): Promise<WeatherForecast>;
  refreshWeather(): Promise<WeatherForecast>;
  getSettings(): Promise<SystemSettings>;
  updateSettings(settings: SystemSettings): Promise<SystemSettings>;
  getForecastEvaluation(range?: HistoryRangeId): Promise<ForecastEvaluation>;
  getPlantingAdvice(phaseOverride?: RiceGrowthPhase): Promise<PlantingAdvice>;

  // Petak & Tanaman (PRD §3, §6, §10)
  getPlotProfile(plotId: string): Promise<PlotProfile>;
  updatePlotProfile(plotId: string, profile: PlotProfile): Promise<PlotProfile>;
  getPlotRecommendations(plotId: string, profile?: PlotProfile): Promise<PlotRecommendationResponse>;
  getSeasonState(plotId: string): Promise<SeasonState>;
  updateSeasonState(plotId: string, payload: SeasonMutationPayload): Promise<SeasonState>;

  // Helper khusus mode mock (opsional pada realClient)
  applyScenario?(scenarioId: string): void;
  getCurrentScenario?(): string;
  subscribeMockTick?(listener: (telemetry: TelemetryPayload) => void): () => void;
  simulateWeatherFailure?(mode: 'timeout' | 'sensor_mode' | 'stale' | 'normal'): void;
}
