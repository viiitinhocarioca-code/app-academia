import type { FilteredRoutePoint, KmSplitDTO } from "./gps-engine";

export type RunningEnvironment = "STREET" | "TREADMILL" | "BOTH";
export type RunningSessionEnvironment = "STREET" | "TREADMILL";
export type RunningSessionStatus =
  | "IN_PROGRESS"
  | "PAUSED"
  | "COMPLETED"
  | "CANCELLED";

export type RunningWorkoutType =
  | "WALK"
  | "CONTINUOUS"
  | "EASY_RUN"
  | "INTERVAL"
  | "SPRINTS"
  | "FARTLEK"
  | "TEMPO_RUN"
  | "LONG_RUN"
  | "PROGRESSIVE"
  | "RECOVERY"
  | "HILL_TRAINING"
  | "RACE_SIMULATION"
  | "TREADMILL"
  | "CUSTOM"
  | "DISTANCE"
  | "DURATION"
  | "RUN_WALK"
  | "HYBRID";

export const RUNNING_WORKOUT_TYPE_META: ReadonlyArray<{
  value: RunningWorkoutType;
  label: string;
  shortLabel: string;
}> = [
  { value: "WALK", label: "Caminhada", shortLabel: "Caminhada" },
  { value: "CONTINUOUS", label: "Corrida contínua", shortLabel: "Contínua" },
  { value: "EASY_RUN", label: "Corrida leve", shortLabel: "Leve" },
  { value: "INTERVAL", label: "Treino intervalado", shortLabel: "Intervalado" },
  { value: "SPRINTS", label: "Tiros", shortLabel: "Tiros" },
  { value: "FARTLEK", label: "Fartlek", shortLabel: "Fartlek" },
  { value: "TEMPO_RUN", label: "Treino de ritmo", shortLabel: "Ritmo" },
  { value: "LONG_RUN", label: "Longão", shortLabel: "Longão" },
  { value: "PROGRESSIVE", label: "Treino progressivo", shortLabel: "Progressivo" },
  { value: "RECOVERY", label: "Treino regenerativo", shortLabel: "Regenerativo" },
  { value: "HILL_TRAINING", label: "Treinamento em subida", shortLabel: "Subida" },
  { value: "RACE_SIMULATION", label: "Simulação de prova", shortLabel: "Simulação" },
  { value: "TREADMILL", label: "Treinamento na esteira", shortLabel: "Esteira" },
  { value: "CUSTOM", label: "Treinamento personalizado", shortLabel: "Personalizado" },
];

export function getRunningWorkoutTypeLabel(type: string): string {
  const found = RUNNING_WORKOUT_TYPE_META.find((m) => m.value === type);
  if (found) return found.label;
  const legacy: Record<string, string> = {
    DISTANCE: "Por distância",
    DURATION: "Por duração",
    RUN_WALK: "Corrida + Caminhada",
    HYBRID: "Híbrido",
  };
  return legacy[type] ?? type;
}

export type ActivityDataSource =
  | "MANUAL_LOG"
  | "APP_TIMER"
  | "APP_GPS"
  | "EXTERNAL_DEVICE"
  | "STRAVA"
  | "APPLE_WATCH"
  | "APPLE_HEALTH"
  | "GARMIN"
  | "GALAXY_WATCH"
  | "WEAR_OS"
  | "HEALTH_CONNECT";

export const DATA_SOURCE_LABEL: Record<string, string> = {
  MANUAL_LOG: "Registro manual",
  APP_TIMER: "Cronômetro do app",
  APP_GPS: "GPS do celular",
  EXTERNAL_DEVICE: "Dispositivo externo",
  STRAVA: "Strava (Fase 5)",
  APPLE_WATCH: "Apple Watch (Fase 5)",
  APPLE_HEALTH: "Apple HealthKit (Fase 5)",
  GARMIN: "Garmin (Fase 5)",
  GALAXY_WATCH: "Galaxy Watch (Fase 5)",
  WEAR_OS: "Wear OS (Fase 5)",
  HEALTH_CONNECT: "Health Connect (Fase 5)",
};

export type RunningDifficultyLevel =
  | "VERY_EASY"
  | "EASY"
  | "MODERATE"
  | "HARD"
  | "VERY_HARD";

export const DIFFICULTY_LEVEL_META: ReadonlyArray<{
  value: RunningDifficultyLevel;
  label: string;
  emoji: string;
  color: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  score: number;
}> = [
  {
    value: "VERY_EASY",
    label: "Muito fácil",
    emoji: "😄",
    color: "#22C55E",
    bgClass: "bg-emerald-500/15",
    borderClass: "border-emerald-500/50",
    textClass: "text-emerald-400",
    score: 1,
  },
  {
    value: "EASY",
    label: "Fácil",
    emoji: "🙂",
    color: "#A3E635",
    bgClass: "bg-lime-400/15",
    borderClass: "border-lime-400/50",
    textClass: "text-lime-300",
    score: 2,
  },
  {
    value: "MODERATE",
    label: "Moderado",
    emoji: "😐",
    color: "#FACC15",
    bgClass: "bg-yellow-400/15",
    borderClass: "border-yellow-400/50",
    textClass: "text-yellow-300",
    score: 3,
  },
  {
    value: "HARD",
    label: "Difícil",
    emoji: "😓",
    color: "#FB923C",
    bgClass: "bg-orange-400/15",
    borderClass: "border-orange-400/50",
    textClass: "text-orange-300",
    score: 4,
  },
  {
    value: "VERY_HARD",
    label: "Muito difícil",
    emoji: "🥵",
    color: "#F87171",
    bgClass: "bg-red-500/15",
    borderClass: "border-red-500/50",
    textClass: "text-red-400",
    score: 5,
  },
];

export type RunningScheduledStatus =
  | "SCHEDULED"
  | "LOCKED"
  | "COMPLETED"
  | "PARTIAL"
  | "MISSED"
  | "REST"
  | "RESCHEDULED";

export type RunningAlertType =
  | "VERY_HARD_RUN"
  | "REPEATED_HIGH_DIFFICULTY"
  | "PARTIAL_RUN"
  | "DISTANCE_DEVIATION"
  | "PACE_OUT_OF_RANGE"
  | "CONTACT_REQUESTED"
  | "DISCOMFORT_REPORTED"
  | "LOW_FREQUENCY"
  | "NO_ACTIVITY";

export type RunningImportStatus =
  | "LOCAL"
  | "IMPORTED"
  | "RECONCILED"
  | "DUPLICATE_IGNORED";

export type RunningStageType =
  | "WARMUP"
  | "WALK"
  | "RUN"
  | "SPRINT"
  | "INTERVAL"
  | "ACTIVE_RECOVERY"
  | "RECOVERY"
  | "REST"
  | "COOLDOWN";

export const RUNNING_STAGE_META: Record<
  RunningStageType,
  { label: string; colorHex: string; bgClass: string; textClass: string }
> = {
  WARMUP: {
    label: "Aquecimento",
    colorHex: "#818CF8",
    bgClass: "bg-indigo-400",
    textClass: "text-indigo-300",
  },
  WALK: {
    label: "Caminhada",
    colorHex: "#38BDF8",
    bgClass: "bg-sky-400",
    textClass: "text-sky-300",
  },
  RUN: {
    label: "Corrida",
    colorHex: "#CBEF6D",
    bgClass: "bg-[#CBEF6D]",
    textClass: "text-[#CBEF6D]",
  },
  SPRINT: {
    label: "Tiro / Aceleração",
    colorHex: "#FB923C",
    bgClass: "bg-orange-400",
    textClass: "text-orange-300",
  },
  INTERVAL: {
    label: "Intervalo forte",
    colorHex: "#F87171",
    bgClass: "bg-red-400",
    textClass: "text-red-300",
  },
  ACTIVE_RECOVERY: {
    label: "Recuperação ativa",
    colorHex: "#2DD4BF",
    bgClass: "bg-teal-400",
    textClass: "text-teal-300",
  },
  RECOVERY: {
    label: "Recuperação",
    colorHex: "#2DD4BF",
    bgClass: "bg-teal-400",
    textClass: "text-teal-300",
  },
  REST: {
    label: "Descanso",
    colorHex: "#71717A",
    bgClass: "bg-zinc-500",
    textClass: "text-zinc-300",
  },
  COOLDOWN: {
    label: "Desaquecimento",
    colorHex: "#A78BFA",
    bgClass: "bg-violet-400",
    textClass: "text-violet-300",
  },
};

export interface RunningStageSpec {
  id: string;
  type: RunningStageType;
  label: string;
  distanceKm?: number | null;
  distanceMeters?: number | null;
  durationSeconds?: number | null;
  targetPaceSecPerKm?: number | null;
  paceMinSecPerKm?: number | null;
  paceMaxSecPerKm?: number | null;
  targetSpeedKmH?: number | null;
  intensityLabel?: string | null;
  rpe?: number | null;
  inclinePct?: number | null;
  repetitions?: number;
  recoverySeconds?: number | null;
  groupId?: string | null;
  groupLabel?: string | null;
  repeatGroupCount?: number | null;
  notes?: string | null;
}

export interface RunningKmTargetSpec {
  kmNumber: number;
  targetPaceSecPerKm: number;
  paceMinSecPerKm?: number | null;
  paceMaxSecPerKm?: number | null;
  notes?: string | null;
}

export interface RunningStageTimesBreakdown {
  warmupSec: number;
  walkSec: number;
  runSec: number;
  sprintSec: number;
  recoverySec: number;
  restSec: number;
  cooldownSec: number;
}

export interface RunningExecutedStageInput {
  stageIndex: number;
  stageId: string;
  label: string;
  type: RunningStageType;
  repetitionNumber: number;
  actualDurationSeconds: number | null;
  actualDistanceKm: number | null;
  status: "COMPLETED" | "PARTIAL" | "SKIPPED";
  notes?: string | null;
}

export interface RunningStageComparisonDTO {
  stageIndex: number;
  stageId: string;
  label: string;
  type: RunningStageType;
  repetitionNumber: number;
  plannedDurationSeconds: number | null;
  plannedDistanceKm: number | null;
  plannedPaceSecPerKm: number | null;
  paceMinSecPerKm: number | null;
  paceMaxSecPerKm: number | null;
  actualDurationSeconds: number | null;
  actualDistanceKm: number | null;
  actualPaceSecPerKm: number | null;
  paceDeltaSecPerKm: number | null;
  status:
    | "ON_TARGET"
    | "FASTER_THAN_TARGET"
    | "SLOWER_THAN_TARGET"
    | "PARTIAL"
    | "SKIPPED"
    | "NOT_EVALUABLE";
  note: string;
}

export interface RunningPhysiologicalMetrics {
  caloriesActive: number | null;
  caloriesTotal: number | null;
  hrAvgBpm: number | null;
  hrMaxBpm: number | null;
  hrZones: Array<{
    zone: number;
    label: string;
    minBpm: number | null;
    maxBpm: number | null;
    durationSeconds: number;
  }> | null;
  vo2MaxEstimated: number | null;
}

export interface RunningBiomechanicsMetrics {
  cadenceSpm: number | null;
  strideLengthM: number | null;
  verticalOscillationCm: number | null;
  groundContactTimeMs: number | null;
  powerWatts: number | null;
}

export interface RunningRouteMetadata {
  surface: string | null;
  temperatureC: number | null;
  elevationLossM: number | null;
  avgAltitudeM: number | null;
}

export interface RunningWorkoutTemplateDTO {
  id: string;
  trainerId: string;
  name: string;
  description: string | null;
  workoutType: RunningWorkoutType;
  defaultEnvironment: RunningEnvironment;
  estimatedDistanceKm: number | null;
  estimatedDurationMin: number | null;
  stages: RunningStageSpec[];
  updatedAt: string;
}

export interface RunningTelemetryContract {
  source: "MANUAL_TIMER" | "MANUAL_LOG" | "APP_GPS" | "EXTERNAL_IMPORT";
  deviceConnected: boolean;
  calculatedPaceSecPerKm: number | null;
  calculatedSpeedKmH: number | null;
  gpsPoints: FilteredRoutePoint[] | null;
  elevationGainM: number | null;
  averageHeartRateBpm: number | null;
  cadenceSpm: number | null;
}

export interface RunningPrescriptionDTO {
  id: string;
  trainerId: string;
  studentId: string;
  isActive: boolean;
  title: string | null;
  goal: string | null;
  scheduledDate: string | null;
  workoutType: RunningWorkoutType;
  dailyGoalKm: number;
  weeklyGoalKm: number;
  runDaysOfWeek: number[];
  restDaysOfWeek: number[];
  allowedEnvironment: RunningEnvironment;
  expectedDurationMin: number | null;
  targetPaceSecPerKm: number | null;
  paceMinSecPerKm: number | null;
  paceMaxSecPerKm: number | null;
  intensityLabel: string | null;
  targetRpe: number | null;
  stages: RunningStageSpec[];
  kmTargets: RunningKmTargetSpec[];
  cycleName: string | null;
  cycleStartDate: string | null;
  cycleEndDate: string | null;
  rescheduleAllowed: boolean;
  releaseDaysAhead: number;
  version: number;
  allowMultipleSessions: boolean;
  notes: string | null;
  updatedAt: string;
}

export interface RunningFeedbackDTO {
  id: string;
  sessionId: string;
  studentId: string;
  studentName?: string;
  trainerId: string;
  difficultyLevel: RunningDifficultyLevel;
  rpe: number | null;
  completedAsPlanned: boolean | null;
  neededExtraWalk: boolean | null;
  paceDifficulty: boolean | null;
  feltDiscomfort: boolean | null;
  wantsTrainerContact: boolean | null;
  comment: string | null;
  trainerReply: string | null;
  trainerRepliedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RunningAlertDTO {
  id: string;
  trainerId: string;
  studentId: string;
  studentName?: string;
  sessionId: string | null;
  feedbackId: string | null;
  alertType: RunningAlertType;
  severity: string;
  reason: string;
  resolvedAt: string | null;
  createdAt: string;
}

export interface RunningSessionDTO {
  id: string;
  localDate: string;
  environment: RunningEnvironment;
  workoutType: RunningWorkoutType;
  dataSource: ActivityDataSource;
  status: RunningSessionStatus;
  distanceKm: number;
  durationSeconds: number;
  activeDurationSeconds: number;
  movingDurationSeconds: number | null;
  pausedDurationSeconds: number | null;
  autoPausedSeconds: number;
  startedAt: string;
  pausedAt: string | null;
  accumulatedPauseSec: number;
  finishedAt: string | null;
  treadmillSpeedKmH: number | null;
  treadmillInclinePct: number | null;
  elevationGainM: number | null;
  routePoints: FilteredRoutePoint[] | null;
  splits: KmSplitDTO[];
  routePrivate: boolean;
  hideStartEndOnShare: boolean;
  dataQualityFlag: string;
  dataReliabilityFlag: string;
  anomalyReason: string | null;
  rpe: number | null;
  feedbackComment: string | null;
  linkedWorkoutDayId: string | null;
  scheduledWorkoutId: string | null;
  stageTimes: RunningStageTimesBreakdown | null;
  plannedVsActual: RunningStageComparisonDTO[] | null;
  physiological: RunningPhysiologicalMetrics | null;
  biomechanics: RunningBiomechanicsMetrics | null;
  routeMeta: RunningRouteMetadata | null;
  externalProvider: string | null;
  externalActivityId: string | null;
  externalDeviceName: string | null;
  importStatus: RunningImportStatus;
  isEstimatedMetrics: Record<string, boolean> | null;
  shareWithNutritionist: boolean;
  notes: string | null;
  telemetry: RunningTelemetryContract | null;
  feedback: RunningFeedbackDTO | null;
}

export interface RunningScheduledWorkoutDTO {
  id: string;
  trainerId: string;
  studentId: string;
  studentName?: string;
  groupId: string | null;
  groupName?: string | null;
  prescriptionId: string | null;
  templateId: string | null;
  cycleName: string | null;
  title: string;
  goal: string | null;
  scheduledDate: string;
  releaseAt: string | null;
  lockedUntilDate: string | null;
  isLocked: boolean;
  rescheduleAllowed: boolean;
  rescheduledFromDate: string | null;
  workoutType: RunningWorkoutType;
  allowedEnvironment: RunningEnvironment;
  targetDistanceKm: number | null;
  estimatedDurationSec: number | null;
  targetPaceSecPerKm: number | null;
  paceMinSecPerKm: number | null;
  paceMaxSecPerKm: number | null;
  intensityLabel: string | null;
  targetRpe: number | null;
  stages: RunningStageSpec[];
  kmTargets: RunningKmTargetSpec[];
  notes: string | null;
  status: RunningScheduledStatus;
  isRestDay: boolean;
  completedSessionId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RunningRaceGoalDTO {
  id: string;
  trainerId: string;
  studentId: string;
  studentName?: string;
  raceName: string;
  raceDate: string;
  distanceKm: number;
  category: string;
  objective: string | null;
  targetTimeSeconds: number | null;
  paceStrategy: RunningKmTargetSpec[];
  prepStartDate: string | null;
  notes: string | null;
  isActive: boolean;
  approvedByTrainer: boolean;
  daysRemaining: number;
}

export interface RunningGroupDTO {
  id: string;
  trainerId: string;
  name: string;
  description: string | null;
  targetLevel: string | null;
  defaultWeeklyKm: number | null;
  members: Array<{ studentId: string; name: string; email: string }>;
  updatedAt: string;
}

export interface RunningReportDTO {
  summary: {
    weeklyKm: number;
    monthlyKm: number;
    totalCompletedSessions: number;
    completeQualitySessions: number;
    partialQualitySessions: number;
    averagePaceSecPerKm: number | null;
  };
  prescribedVsActual: {
    weeklyGoalKm: number;
    weeklyCompletedKm: number;
    adherencePercent: number | null;
  };
  records: {
    longestDistanceKm: number | null;
    bestPaceSecPerKm: number | null;
    best5kSeconds: number | null;
    best10kSeconds: number | null;
    notes: string;
  };
  recentSessions: RunningSessionDTO[];
}

export interface RunningMonthlyDashboardDTO {
  month: string;
  plannedKm: number;
  actualKm: number;
  completionPercent: number | null;
  totalSessions: number;
  totalActiveSeconds: number;
  averagePaceSecPerKm: number | null;
  previousMonthKm: number;
  deltaVsPreviousMonthKm: number;
  weeklyPaceTrend: Array<{
    weekLabel: string;
    startDate: string;
    distanceKm: number;
    sessions: number;
    averagePaceSecPerKm: number | null;
  }>;
  workoutTypeDistribution: Array<{
    workoutType: string;
    label: string;
    count: number;
    distanceKm: number;
  }>;
  difficultyDistribution: Array<{
    level: RunningDifficultyLevel;
    label: string;
    color: string;
    count: number;
  }>;
  averageDifficultyScore: number | null;
  physiologicalSummary: {
    caloriesTotal: number | null;
    avgHeartRateBpm: number | null;
    sessionsWithHr: number;
    sessionsWithCalories: number;
  };
  verifiedRecords: {
    longestDistanceKm: number | null;
    bestPaceSecPerKm: number | null;
    best5kSeconds: number | null;
    best10kSeconds: number | null;
  };
  anomaliesCount: number;
  recentFeedbacks: RunningFeedbackDTO[];
  pendingFeedbackSessions: Array<{
    id: string;
    localDate: string;
    distanceKm: number;
    durationSeconds: number;
    workoutType: RunningWorkoutType;
  }>;
}

export interface RunningPeriodReportDTO {
  student: { id: string; name: string; email: string; goal: string | null };
  rangeType: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "ANNUAL" | "CUSTOM" | "CYCLE";
  startDate: string;
  endDate: string;
  cycleName: string | null;
  summary: {
    plannedWorkouts: number;
    completedWorkouts: number;
    partialWorkouts: number;
    missedWorkouts: number;
    plannedKm: number;
    actualKm: number;
    adherencePercent: number | null;
    totalActiveSeconds: number;
    averagePaceSecPerKm: number | null;
    averageDifficultyScore: number | null;
  };
  weeklyVolume: Array<{
    weekStart: string;
    label: string;
    plannedKm: number;
    actualKm: number;
    sessions: number;
    averagePaceSecPerKm: number | null;
  }>;
  hardestRuns: RunningSessionDTO[];
  incompleteWorkouts: RunningScheduledWorkoutDTO[];
  feedbacks: RunningFeedbackDTO[];
  sessions: RunningSessionDTO[];
  alerts: RunningAlertDTO[];
  raceGoals: RunningRaceGoalDTO[];
  dataNotes: string;
}

export interface RunningWeekDayDTO {
  localDate: string;
  dayOfWeek: number;
  isRunDay: boolean;
  isRestDay: boolean;
  completedKm: number;
  sessionsCount: number;
}

export interface StudentRunningDashboardData {
  todayDate: string;
  timezone: string;
  prescription: RunningPrescriptionDTO | null;
  activeSession: RunningSessionDTO | null;
  todayCompletedKm: number;
  todayTargetKm: number;
  todayRemainingKm: number;
  todayProgressPercent: number;
  weeklyCompletedKm: number;
  weeklyTargetKm: number;
  weeklyCalendar: RunningWeekDayDTO[];
  history: RunningSessionDTO[];
}

export interface RunningExternalImportInput {
  provider:
    | "STRAVA"
    | "APPLE_WATCH"
    | "APPLE_HEALTH"
    | "GARMIN"
    | "GALAXY_WATCH"
    | "WEAR_OS"
    | "HEALTH_CONNECT";
  externalActivityId: string;
  deviceName?: string | null;
  startedAt: string;
  distanceKm: number;
  durationSeconds: number;
  movingDurationSeconds?: number | null;
  environment?: RunningSessionEnvironment;
  workoutType?: RunningWorkoutType;
  elevationGainM?: number | null;
  splits?: KmSplitDTO[];
  physiological?: Partial<RunningPhysiologicalMetrics> | null;
  biomechanics?: Partial<RunningBiomechanicsMetrics> | null;
  isTestFixture?: boolean;
}

export function computePaceSecPerKm(
  distanceKm: number,
  durationSeconds: number,
): number | null {
  if (!Number.isFinite(distanceKm) || !Number.isFinite(durationSeconds)) {
    return null;
  }
  if (distanceKm <= 0 || durationSeconds <= 0) {
    return null;
  }
  return Math.round(durationSeconds / distanceKm);
}

export function computeSpeedKmH(
  distanceKm: number,
  durationSeconds: number,
): number | null {
  if (distanceKm <= 0 || durationSeconds <= 0) {
    return null;
  }
  return Number(((distanceKm / durationSeconds) * 3600).toFixed(2));
}

export function formatPace(secPerKm: number | null): string {
  if (!secPerKm || secPerKm <= 0 || !Number.isFinite(secPerKm)) return "--'--\"/km";
  const rounded = Math.round(secPerKm);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}'${String(secs).padStart(2, "0")}"/km`;
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function computeLiveElapsedSeconds(session: {
  startedAt: string | Date;
  pausedAt: string | Date | null;
  accumulatedPauseSec: number;
  finishedAt?: string | Date | null;
  status: string;
  durationSeconds?: number;
}): number {
  if (session.status === "COMPLETED" && typeof session.durationSeconds === "number") {
    return Math.max(0, session.durationSeconds);
  }
  const startMs = new Date(session.startedAt).getTime();
  if (Number.isNaN(startMs)) return 0;

  const endMs =
    session.status === "PAUSED" && session.pausedAt
      ? new Date(session.pausedAt).getTime()
      : session.finishedAt
        ? new Date(session.finishedAt).getTime()
        : Date.now();

  const rawSec = Math.floor((endMs - startMs) / 1000) - (session.accumulatedPauseSec || 0);
  return Math.max(0, rawSec);
}
