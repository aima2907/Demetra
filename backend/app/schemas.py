"""Skema Pydantic v2 sesuai docs/KONTRAK-API.md dan src/types/awd.ts."""
from typing import Literal, Optional

from pydantic import BaseModel, Field

MachineState = Literal["IDLE", "FILLING", "DRAINING", "MANUAL", "FAULT"]
ControlMode = Literal["AUTO", "MANUAL"]
DeviceOnlineStatus = Literal["ONLINE", "OFFLINE"]
StopGo = Literal["GO", "STOP"]
CropId = Literal["padi", "jagung", "kacang_hijau", "krai_timun"]
HistoryRangeId = Literal["1h", "6h", "24h", "7d"]
WeatherIcon = Literal["sun", "partly-cloudy", "cloud", "rain", "storm", "moon"]
WeatherProviderName = Literal["BMKG", "Open-Meteo", "NONE"]


class SensorReadTimestamps(BaseModel):
    hc_sr04: str
    soil_moisture: str
    raindrop: str
    dht11: str


class RawSensorSnapshot(BaseModel):
    soil_adc: Optional[float] = None
    rain_ao_pct: Optional[float] = None
    ultrasonic_distance_cm: Optional[float] = None
    flow_lpm: Optional[float] = None


class TelemetryPayload(BaseModel):
    level_cm: Optional[float] = None
    soil_pct: Optional[float] = None
    rain: bool = False
    forecast_rain: bool = False
    temp_c: Optional[float] = None
    rh_pct: Optional[float] = None
    pump_in: bool = False
    pump_out: bool = False
    mode: ControlMode = "AUTO"
    fault: Optional[str] = None
    state: MachineState = "IDLE"
    reason: str = ""
    timestamp: str
    rssi: float = 0
    device_status: DeviceOnlineStatus = "ONLINE"
    last_online_at: str
    rain_ao_pct: float = 0
    manual_remaining_s: float = 0
    pump_runtime_s: float = 0
    sensor_timestamps: SensorReadTimestamps
    raw: Optional[RawSensorSnapshot] = None
    device_id: Optional[str] = None
    deployment_context: Optional[Literal["MINIATUR", "LAPANGAN"]] = None
    stop_go_confirmed: Optional[StopGo] = None
    season_version: Optional[int] = None
    firmware_supports_ack: Optional[bool] = None


class HistoryPoint(BaseModel):
    id: str
    timestamp: str
    level_cm: Optional[float] = None
    soil_pct: Optional[float] = None
    rain: Optional[bool] = None
    temp_c: Optional[float] = None
    rh_pct: Optional[float] = None
    pump_in: bool = False
    pump_out: bool = False
    offline: bool = False
    state: Optional[MachineState] = None
    reason: Optional[str] = None


class HistoryResponse(BaseModel):
    range: HistoryRangeId
    from_: str = Field(alias="from")
    to: str
    points: list[HistoryPoint]

    model_config = {"populate_by_name": True}


class LoginRequest(BaseModel):
    password: str


class LoginResponse(BaseModel):
    token: str
    expires_in_seconds: int


CommandAction = Literal[
    "pump_in",
    "pump_out",
    "reset",
    "reset_fault",
    "stop",
    "go",
    "mode_auto",
    "mode_manual",
    "emergency_stop",
]


class CommandRequest(BaseModel):
    action: CommandAction
    value: bool = True
    command_id: Optional[str] = None
    season_version: Optional[int] = None
    timestamp: Optional[str] = None


class CommandResponse(BaseModel):
    accepted: bool
    status: Literal["acknowledged", "rejected"]
    ack_status: Optional[
        Literal["requested", "pending", "applied", "rejected", "unconfirmed_offline"]
    ] = None
    command_id: Optional[str] = None
    message: str
    action: CommandAction
    value: bool
    state: Optional[MachineState] = None
    timestamp: Optional[str] = None


class EventLogItem(BaseModel):
    id: str
    timestamp: str
    type: str
    message: str
    source: Optional[str] = None
    mode: Optional[str] = None
    telemetry_id: Optional[int] = None


class WeatherSlot(BaseModel):
    slot_time: str
    hour_label: str
    temp_c: Optional[float] = None
    tp_mm: Optional[float] = None
    prob_pct: Optional[float] = None
    desc_id: Optional[str] = None
    icon: WeatherIcon = "partly-cloudy"


class WeatherForecast(BaseModel):
    provider: WeatherProviderName
    rain_3h: bool
    prob: Optional[float] = None
    tp_mm: Optional[float] = None
    age_min: float
    is_stale: bool
    sensor_mode: bool
    fetched_at: str
    location_label: str
    adm4: str
    slots_6h: list[WeatherSlot] = []
    slots_24h: list[WeatherSlot] = []
    error_message: Optional[str] = None
    source_updated_at: Optional[str] = None


class ThresholdSettings(BaseModel):
    target_cm: Optional[float] = None
    fill_on_cm: float
    fill_off_cm: float
    drain_on_cm: float
    drain_off_cm: float
    soil_dry_pct: float
    max_runtime_minutes: float
    manual_timeout_seconds: float
    min_on_ms: Optional[int] = None
    min_off_ms: Optional[int] = None
    max_runtime_ms: Optional[int] = None


class CalibrationSettings(BaseModel):
    soil_dry: float
    soil_wet: float
    offset_dasar: float
    rain_threshold: float
    flow_lpm: float
    pending_device_sync: Optional[bool] = None
    updated_at: Optional[str] = None


class SystemSettings(BaseModel):
    thresholds: ThresholdSettings
    calibration: CalibrationSettings


class ForecastEvaluationRow(BaseModel):
    id: str
    slot_time: str
    provider: WeatherProviderName
    forecast_rain: bool
    prob_pct: Optional[float] = None
    tp_mm: Optional[float] = None
    sensor_rain: bool
    outcome: Literal["TP", "FP", "TN", "FN"]


class ForecastEvaluation(BaseModel):
    window_label: str
    from_: str = Field(alias="from")
    to: str
    total_samples: int
    tp: int
    fp: int
    tn: int
    fn: int
    precision: Optional[float] = None
    recall: Optional[float] = None
    note: str
    rows: list[ForecastEvaluationRow] = []

    model_config = {"populate_by_name": True}


class PlantingAdvice(BaseModel):
    label: str
    crop: Literal["PADI"]
    phase: Literal["PERSIAPAN_LAHAN", "VEGETATIF", "GENERATIF", "PASCA_PANEN"]
    phase_label: str
    planting_time_advice: str
    water_strategy: str
    palawija_rotation: Optional[str] = None
    short_reason: str
    data_source: str
    trend_days: int
    avg_soil_pct: float
    avg_level_cm: float
    rain_days: int
    disclaimer: str


class PlotProfile(BaseModel):
    id: str
    name: str
    adm4: str
    village_name: str
    latitude: float
    longitude: float
    planned_month: str
    irrigation_availability: Literal["cukup", "terbatas", "tidak_ada", "belum_tahu"]
    drainage_capability: Literal["baik", "sedang", "buruk", "belum_tahu"]
    deployment_context: Literal["MINIATUR", "LAPANGAN"]
    device_id: Optional[str] = None
    updated_at: str


class CropComparisonItem(BaseModel):
    crop_id: CropId
    crop_name: str
    is_local_option: Optional[bool] = None
    verdict: Literal["layak dipertimbangkan", "ada syarat", "data belum cukup"]
    plot_data_used: list[str] = []
    reason: str
    conditions_or_questions: list[str] = []
    reference_title: str
    reference_detail: str


class PlotRecommendationResponse(BaseModel):
    plot_id: str
    rule_version: str
    assessed_month: str
    assessed_at: str
    data_source_note: str
    items: list[CropComparisonItem] = []


class SeasonState(BaseModel):
    plot_id: str
    active_crop: Optional[CropId] = None
    active_crop_label: Optional[str] = None
    season_version: int
    started_at: Optional[str] = None
    ended_at: Optional[str] = None
    stop_go_requested: StopGo
    stop_go_confirmed: StopGo
    confirmed_crop_policy: Optional[CropId] = None
    device_id: str
    deployment_context: Literal["MINIATUR", "LAPANGAN"]
    pending_confirmation: bool


class SeasonMutation(BaseModel):
    action: Literal["start_season", "end_season", "set_stop", "set_go"]
    crop_id: Optional[CropId] = None
    previous_version: int