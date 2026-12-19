export interface HydrationContainerPreset {
  id: string;
  label: string;
  volumeMl: number;
  kind: "cup" | "bottle" | "custom";
}

export const DEFAULT_HYDRATION_CONTAINERS: HydrationContainerPreset[] = [
  { id: "cup-200", label: "Copo 200 ml", volumeMl: 200, kind: "cup" },
  { id: "cup-250", label: "Copo 250 ml", volumeMl: 250, kind: "cup" },
  { id: "cup-300", label: "Copo 300 ml", volumeMl: 300, kind: "cup" },
  { id: "bottle-500", label: "Garrafa 500 ml", volumeMl: 500, kind: "bottle" },
  { id: "bottle-750", label: "Garrafa 750 ml", volumeMl: 750, kind: "bottle" },
  { id: "squeeze-1000", label: "Squeeze 1 L", volumeMl: 1000, kind: "bottle" },
];

export interface HydrationGoalDTO {
  dailyTargetMl: number;
  reminderEnabled: boolean;
  reminderIntervalMin: number;
  reminderStartTime: string;
  reminderEndTime: string;
  reminderDaysOfWeek: number[];
  suspendWhenGoalMet: boolean;
  quietStartHour: number;
  quietEndHour: number;
  containers: HydrationContainerPreset[];
}

export interface HydrationLogDTO {
  id: string;
  volumeMl: number;
  containerLabel: string;
  localDate: string;
  loggedAt: string;
  clientMutationId: string | null;
  notes: string | null;
}

export interface HydrationDaySummaryDTO {
  localDate: string;
  totalMl: number;
  targetMl: number;
  percent: number;
  entriesCount: number;
}

export interface HydrationDashboardData {
  todayDate: string;
  timezone: string;
  goal: HydrationGoalDTO;
  todayTotalMl: number;
  todayPercent: number;
  remainingMl: number;
  lastLoggedAt: string | null;
  todayLogs: HydrationLogDTO[];
  weeklySummary: HydrationDaySummaryDTO[];
  weeklyStats: {
    averageDailyMl: number;
    previousWeekAverageMl: number;
    deltaPercent: number | null;
    daysGoalMet: number;
    goalMetPercent: number;
  };
  monthlySummary: {
    monthPrefix: string;
    totalMl: number;
    daysWithLogs: number;
    daysGoalMet: number;
    goalMetPercent: number;
    averageDailyMl: number;
    previousMonthAverageMl: number;
    deltaPercent: number | null;
    days: HydrationDaySummaryDTO[];
  };
}

export type OfflineHydrationMutation =
  | {
      clientMutationId: string;
      action: "CREATE";
      payload: {
        volumeMl: number;
        containerLabel: string;
        loggedAt: string;
        localDate: string;
        notes?: string | null;
      };
      queuedAt: string;
    }
  | {
      clientMutationId: string;
      action: "UPDATE";
      payload: {
        logId: string;
        volumeMl?: number;
        containerLabel?: string;
        notes?: string | null;
      };
      queuedAt: string;
    }
  | {
      clientMutationId: string;
      action: "DELETE";
      payload: {
        logId: string;
      };
      queuedAt: string;
    };

export function computeHydrationProgress(totalMl: number, targetMl: number): {
  percent: number;
  clampedPercent: number;
  remainingMl: number;
  goalReached: boolean;
} {
  const safeTarget = Math.max(250, targetMl || 2500);
  const safeTotal = Math.max(0, totalMl || 0);
  const rawPercent = Math.round((safeTotal / safeTarget) * 100);
  return {
    percent: rawPercent,
    clampedPercent: Math.min(100, Math.max(0, rawPercent)),
    remainingMl: Math.max(0, safeTarget - safeTotal),
    goalReached: safeTotal >= safeTarget,
  };
}
