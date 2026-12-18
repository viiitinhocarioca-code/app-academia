import type { FilteredRoutePoint, KmSplitDTO } from "./gps-engine";

export type RunningEnvironment = "STREET" | "TREADMILL" | "BOTH";
export type RunningSessionEnvironment = "STREET" | "TREADMILL";
export type RunningSessionStatus =
  | "IN_PROGRESS"
  | "PAUSED"
  | "COMPLETED"
  | "CANCELLED";

export type RunningWorkoutType =
  | "CONTINUOUS"
  | "DISTANCE"
  | "DURATION"
  | "RECOVERY"
  | "LONG_RUN"
  | "INTERVAL"
  | "FARTLEK"
  | "PROGRESSIVE"
  | "TEMPO_RUN"
  | "WALK"
  | "RUN_WALK"
  | "TREADMILL"
  | "HYBRID";

export type ActivityDataSource =
  | "MANUAL_LOG"
  | "APP_TIMER"
  | "APP_GPS"
  | "EXTERNAL_DEVICE";

export type RunningStageType =
  | "WARMUP"
  | "RUN"
  | "INTERVAL"
  | "WALK"
  | "RECOVERY"
  | "COOLDOWN";

export interface RunningStageSpec {
  id: string;
  type: RunningStageType;
  label: string;
  distanceKm?: number | null;
  durationSeconds?: number | null;
  targetPaceSecPerKm?: number | null;
  intensityLabel?: string | null;
  repetitions?: number;
  recoverySeconds?: number | null;
  notes?: string | null;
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

/**
 * Contrato extensível para futura integração de telemetria real (GPS, FC, cadência, smartwatches).
 * Nesta etapa nunca simula dados de sensores externos; FC e cadência permanecem nulos sem dispositivo real.
 */
export interface RunningTelemetryContract {
  source: "MANUAL_TIMER" | "MANUAL_LOG" | "APP_GPS";
  deviceConnected: false;
  calculatedPaceSecPerKm: number | null;
  calculatedSpeedKmH: number | null;
  gpsPoints: FilteredRoutePoint[] | null;
  elevationGainM: number | null;
  averageHeartRateBpm: null;
  cadenceSpm: null;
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
  version: number;
  allowMultipleSessions: boolean;
  notes: string | null;
  updatedAt: string;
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
  rpe: number | null;
  feedbackComment: string | null;
  linkedWorkoutDayId: string | null;
  notes: string | null;
  telemetry: RunningTelemetryContract | null;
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
  if (!secPerKm || secPerKm <= 0) return "--'--\"/km";
  const mins = Math.floor(secPerKm / 60);
  const secs = secPerKm % 60;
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
