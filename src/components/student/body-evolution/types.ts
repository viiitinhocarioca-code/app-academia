import type {
  BodyAssessmentDTO,
  BodyDataSourceType,
  BodyMetricDefinitionSpec,
  BodyMetricSeriesPoint,
  DeviceConnectionType,
  DeviceIntegrationStatus,
  EvolutionPeriodFilter,
  HealthIntegrationProvider,
  WeighingFrequency,
} from "@/modules/body-evolution/contracts";
import type { CompatibilityMatrixItem } from "@/modules/body-evolution/compatibility-matrix";

export interface BodyHistoryRow {
  id: string;
  measuredAt: string;
  localDate: string;
  weightKg: number;
  deltaFromPreviousKg: number | null;
  isInitialRecord: boolean;
  sourceType: BodyDataSourceType;
  sourceLabel: string;
  deviceManufacturer: string | null;
  deviceModel: string | null;
  needsUserConfirmation: boolean;
  metricsCount: number;
}

export interface BodyConnectedDeviceDTO {
  id: string;
  name: string;
  manufacturer: string;
  model: string | null;
  connectionType: DeviceConnectionType;
  status: DeviceIntegrationStatus;
  supportedMetrics: string[];
  externalDeviceId: string | null;
  bleDeviceId: string | null;
  isSharedScale: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface BodyIntegrationDTO {
  id: string;
  provider: HealthIntegrationProvider;
  status: DeviceIntegrationStatus;
  externalUserId: string | null;
  hasActiveToken: boolean;
  scopes: string[];
  selectedMetrics: string[];
  lastSyncedAt: string | null;
  lastError: string | null;
  revokedAt: string | null;
}

export interface BodyScheduleDTO {
  id: string;
  studentId: string;
  enabled: boolean;
  frequency: WeighingFrequency;
  customIntervalDays: number | null;
  daysOfWeek: number[];
  timeOfDay: string;
  reminderEnabled: boolean;
  showHomeCard: boolean;
  homeCardMetricCodes: string[];
  nextWeighingDate: string | null;
  anchorDate: string | null;
}

export interface BodyPermissionDTO {
  targetType: "TRAINER" | "NUTRITIONIST";
  targetId: string;
  name: string;
  granted: boolean;
  allowedCategories: string[];
  revokedAt: string | null;
}

export interface BodyEvolutionOverviewPayload {
  student: {
    id: string;
    name: string;
    heightCm: number | null;
    timezone: string;
  };
  period: EvolutionPeriodFilter;
  selectedMetricCode: string;
  summary: {
    totalConfirmed: number;
    pendingConfirmCount: number;
    initialWeightKg: number | null;
    initialDate: string | null;
    currentWeightKg: number | null;
    lastWeighingDate: string | null;
    lastSourceType: BodyDataSourceType | null;
    lastSourceLabel: string | null;
    totalDeltaKg: number | null;
    deltaFromPreviousKg: number | null;
    nextWeighingDate: string | null;
  };
  latestAssessment: BodyAssessmentDTO | null;
  initialAssessment: BodyAssessmentDTO | null;
  pendingConfirmations: BodyAssessmentDTO[];
  series: BodyMetricSeriesPoint[];
  history: BodyHistoryRow[];
  assessments: BodyAssessmentDTO[];
  schedule: BodyScheduleDTO;
  devices: BodyConnectedDeviceDTO[];
  integrations: BodyIntegrationDTO[];
  compatibilityMatrix: CompatibilityMatrixItem[];
  withingsConfigured: boolean;
  workoutPlans: Array<{
    id: string;
    name: string;
    startsAt: string;
    endsAt: string | null;
    isActive: boolean;
  }>;
  mealPlans: Array<{
    id: string;
    name: string;
    version: number;
    validFrom: string | null;
    validUntil: string | null;
    status: string;
  }>;
  permissions: BodyPermissionDTO[];
  metricsCatalog: BodyMetricDefinitionSpec[];
}

export function formatKgPt(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })} kg`;
}

export function formatBrDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function formatBrDateFull(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
