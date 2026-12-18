import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  formatLocalDate,
  getMonthDateRange,
  getWeekDateRange,
  normalizeTimezone,
} from "@/lib/timezone";
import { HttpError } from "@/modules/tenant/guard";
import {
  computeHydrationProgress,
  DEFAULT_HYDRATION_CONTAINERS,
  type HydrationContainerPreset,
  type HydrationDashboardData,
  type HydrationDaySummaryDTO,
  type HydrationGoalDTO,
  type HydrationLogDTO,
  type OfflineHydrationMutation,
} from "./contracts";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseContainers(raw: unknown): HydrationContainerPreset[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_HYDRATION_CONTAINERS;
  }
  const valid: HydrationContainerPreset[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as HydrationContainerPreset).id === "string" &&
      typeof (item as HydrationContainerPreset).label === "string" &&
      typeof (item as HydrationContainerPreset).volumeMl === "number" &&
      (item as HydrationContainerPreset).volumeMl >= 50 &&
      (item as HydrationContainerPreset).volumeMl <= 5000
    ) {
      const candidate = item as HydrationContainerPreset;
      valid.push({
        id: candidate.id.slice(0, 48),
        label: candidate.label.trim().slice(0, 60),
        volumeMl: Math.round(candidate.volumeMl),
        kind:
          candidate.kind === "cup" || candidate.kind === "bottle"
            ? candidate.kind
            : "custom",
      });
    }
  }
  return valid.length > 0 ? valid : DEFAULT_HYDRATION_CONTAINERS;
}

function serializeGoal(goal: {
  dailyTargetMl: number;
  reminderEnabled: boolean;
  reminderIntervalMin: number;
  quietStartHour: number;
  quietEndHour: number;
  containersJson: unknown;
}): HydrationGoalDTO {
  return {
    dailyTargetMl: goal.dailyTargetMl,
    reminderEnabled: goal.reminderEnabled,
    reminderIntervalMin: goal.reminderIntervalMin,
    quietStartHour: goal.quietStartHour,
    quietEndHour: goal.quietEndHour,
    containers: parseContainers(goal.containersJson),
  };
}

function serializeLog(log: {
  id: string;
  volumeMl: number;
  containerLabel: string;
  localDate: string;
  loggedAt: Date;
  clientMutationId: string | null;
  notes: string | null;
}): HydrationLogDTO {
  return {
    id: log.id,
    volumeMl: log.volumeMl,
    containerLabel: log.containerLabel,
    localDate: log.localDate,
    loggedAt: log.loggedAt.toISOString(),
    clientMutationId: log.clientMutationId,
    notes: log.notes,
  };
}

export async function ensureHydrationGoal(studentId: string) {
  const existing = await db.hydrationGoal.findUnique({
    where: { studentId },
  });
  if (existing) {
    return existing;
  }
  return db.hydrationGoal.create({
    data: {
      studentId,
      dailyTargetMl: 2500,
      reminderEnabled: true,
      reminderIntervalMin: 120,
      quietStartHour: 22,
      quietEndHour: 7,
      containersJson: DEFAULT_HYDRATION_CONTAINERS as unknown as Prisma.InputJsonValue,
    },
  });
}

async function getStudentTimezone(studentId: string): Promise<string> {
  const profile = await db.studentProfile.findUnique({
    where: { id: studentId },
    select: { timezone: true },
  });
  if (!profile) {
    throw new HttpError(404, "STUDENT_NOT_FOUND", "Perfil do aluno não encontrado.");
  }
  return normalizeTimezone(profile.timezone);
}

export async function getStudentHydrationDashboard(
  studentId: string,
  anchorDate?: string,
): Promise<HydrationDashboardData> {
  const timezone = await getStudentTimezone(studentId);
  const todayDate =
    anchorDate && DATE_PATTERN.test(anchorDate)
      ? anchorDate
      : formatLocalDate(new Date(), timezone);

  const goalRecord = await ensureHydrationGoal(studentId);
  const goal = serializeGoal(goalRecord);

  const week = getWeekDateRange(todayDate);
  const month = getMonthDateRange(todayDate);
  const queryStart = week.startDate < month.startDate ? week.startDate : month.startDate;
  const queryEnd = week.endDate > month.endDate ? week.endDate : month.endDate;

  const logs = await db.hydrationLog.findMany({
    where: {
      studentId,
      deletedAt: null,
      localDate: {
        gte: queryStart,
        lte: queryEnd,
      },
    },
    orderBy: [{ loggedAt: "desc" }],
  });

  const totalsByDate = new Map<string, { totalMl: number; count: number }>();
  const todayLogs: HydrationLogDTO[] = [];

  for (const log of logs) {
    const entry = totalsByDate.get(log.localDate) ?? { totalMl: 0, count: 0 };
    entry.totalMl += log.volumeMl;
    entry.count += 1;
    totalsByDate.set(log.localDate, entry);

    if (log.localDate === todayDate) {
      todayLogs.push(serializeLog(log));
    }
  }

  const todayStats = totalsByDate.get(todayDate) ?? { totalMl: 0, count: 0 };
  const progress = computeHydrationProgress(todayStats.totalMl, goal.dailyTargetMl);

  const weeklySummary: HydrationDaySummaryDTO[] = week.dates.map((dateStr) => {
    const stats = totalsByDate.get(dateStr) ?? { totalMl: 0, count: 0 };
    const dayProg = computeHydrationProgress(stats.totalMl, goal.dailyTargetMl);
    return {
      localDate: dateStr,
      totalMl: stats.totalMl,
      targetMl: goal.dailyTargetMl,
      percent: dayProg.percent,
      entriesCount: stats.count,
    };
  });

  const monthPrefix = todayDate.slice(0, 7);
  const monthDaysCount = Number(month.endDate.slice(8, 10)) || 30;
  const monthDays: HydrationDaySummaryDTO[] = [];
  let monthTotalMl = 0;
  let daysWithLogs = 0;
  let daysGoalMet = 0;

  for (let day = 1; day <= monthDaysCount; day++) {
    const dateStr = `${monthPrefix}-${String(day).padStart(2, "0")}`;
    const stats = totalsByDate.get(dateStr) ?? { totalMl: 0, count: 0 };
    const dayProg = computeHydrationProgress(stats.totalMl, goal.dailyTargetMl);
    monthTotalMl += stats.totalMl;
    if (stats.count > 0) daysWithLogs += 1;
    if (dayProg.goalReached) daysGoalMet += 1;
    monthDays.push({
      localDate: dateStr,
      totalMl: stats.totalMl,
      targetMl: goal.dailyTargetMl,
      percent: dayProg.percent,
      entriesCount: stats.count,
    });
  }

  return {
    todayDate,
    timezone,
    goal,
    todayTotalMl: todayStats.totalMl,
    todayPercent: progress.percent,
    remainingMl: progress.remainingMl,
    todayLogs,
    weeklySummary,
    monthlySummary: {
      monthPrefix,
      totalMl: monthTotalMl,
      daysWithLogs,
      daysGoalMet,
      averageDailyMl:
        daysWithLogs > 0 ? Math.round(monthTotalMl / daysWithLogs) : 0,
      days: monthDays,
    },
  };
}

export async function updateHydrationGoal(
  studentId: string,
  input: {
    dailyTargetMl?: number;
    reminderEnabled?: boolean;
    reminderIntervalMin?: number;
    quietStartHour?: number;
    quietEndHour?: number;
    containers?: HydrationContainerPreset[];
    timezone?: string;
  },
): Promise<HydrationGoalDTO> {
  const current = await ensureHydrationGoal(studentId);

  if (input.timezone) {
    const safeTz = normalizeTimezone(input.timezone);
    await db.studentProfile.update({
      where: { id: studentId },
      data: { timezone: safeTz },
    });
  }

  const nextContainers = input.containers
    ? parseContainers(input.containers)
    : parseContainers(current.containersJson);

  const updated = await db.hydrationGoal.update({
    where: { studentId },
    data: {
      dailyTargetMl:
        input.dailyTargetMl !== undefined
          ? Math.max(500, Math.min(8000, Math.round(input.dailyTargetMl)))
          : current.dailyTargetMl,
      reminderEnabled: input.reminderEnabled ?? current.reminderEnabled,
      reminderIntervalMin:
        input.reminderIntervalMin !== undefined
          ? Math.max(15, Math.min(480, Math.round(input.reminderIntervalMin)))
          : current.reminderIntervalMin,
      quietStartHour:
        input.quietStartHour !== undefined
          ? Math.max(0, Math.min(23, Math.round(input.quietStartHour)))
          : current.quietStartHour,
      quietEndHour:
        input.quietEndHour !== undefined
          ? Math.max(0, Math.min(23, Math.round(input.quietEndHour)))
          : current.quietEndHour,
      containersJson: nextContainers as unknown as Prisma.InputJsonValue,
    },
  });

  return serializeGoal(updated);
}

export async function logHydrationIntake(
  studentId: string,
  input: {
    volumeMl: number;
    containerLabel: string;
    loggedAt?: string;
    localDate?: string;
    clientMutationId?: string;
    notes?: string | null;
  },
): Promise<HydrationLogDTO> {
  if (input.clientMutationId) {
    const existing = await db.hydrationLog.findUnique({
      where: { clientMutationId: input.clientMutationId },
    });
    if (existing) {
      if (existing.studentId !== studentId) {
        throw new HttpError(
          403,
          "TENANT_FORBIDDEN",
          "Identificador de sincronização pertence a outro aluno.",
        );
      }
      return serializeLog(existing);
    }
  }

  const timezone = await getStudentTimezone(studentId);
  const parsedDate = input.loggedAt ? new Date(input.loggedAt) : new Date();
  const safeLoggedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
  const safeLocalDate =
    input.localDate && DATE_PATTERN.test(input.localDate)
      ? input.localDate
      : formatLocalDate(safeLoggedAt, timezone);

  const created = await db.hydrationLog.create({
    data: {
      studentId,
      volumeMl: Math.max(10, Math.min(5000, Math.round(input.volumeMl))),
      containerLabel: input.containerLabel.trim().slice(0, 60) || "Água",
      localDate: safeLocalDate,
      loggedAt: safeLoggedAt,
      clientMutationId: input.clientMutationId ?? null,
      notes: input.notes?.trim().slice(0, 200) || null,
    },
  });

  return serializeLog(created);
}

export async function updateHydrationLog(
  studentId: string,
  logId: string,
  input: {
    volumeMl?: number;
    containerLabel?: string;
    notes?: string | null;
  },
): Promise<HydrationLogDTO> {
  const existing = await db.hydrationLog.findUnique({
    where: { id: logId },
  });
  if (!existing || existing.deletedAt) {
    throw new HttpError(404, "HYDRATION_LOG_NOT_FOUND", "Registro não encontrado.");
  }
  if (existing.studentId !== studentId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado ao registro.");
  }

  const updated = await db.hydrationLog.update({
    where: { id: logId },
    data: {
      volumeMl:
        input.volumeMl !== undefined
          ? Math.max(10, Math.min(5000, Math.round(input.volumeMl)))
          : existing.volumeMl,
      containerLabel:
        input.containerLabel !== undefined
          ? input.containerLabel.trim().slice(0, 60) || existing.containerLabel
          : existing.containerLabel,
      notes:
        input.notes !== undefined ? input.notes?.trim().slice(0, 200) || null : existing.notes,
    },
  });

  return serializeLog(updated);
}

export async function deleteHydrationLog(
  studentId: string,
  logId: string,
): Promise<{ deletedId: string }> {
  const existing = await db.hydrationLog.findUnique({
    where: { id: logId },
  });
  if (!existing) {
    throw new HttpError(404, "HYDRATION_LOG_NOT_FOUND", "Registro não encontrado.");
  }
  if (existing.studentId !== studentId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado ao registro.");
  }
  if (!existing.deletedAt) {
    await db.hydrationLog.update({
      where: { id: logId },
      data: { deletedAt: new Date() },
    });
  }
  return { deletedId: logId };
}

export async function syncHydrationBatch(
  studentId: string,
  mutations: OfflineHydrationMutation[],
): Promise<{ syncedMutationIds: string[]; dashboard: HydrationDashboardData }> {
  const syncedMutationIds: string[] = [];

  for (const item of mutations) {
    if (item.action === "CREATE") {
      await logHydrationIntake(studentId, {
        volumeMl: item.payload.volumeMl,
        containerLabel: item.payload.containerLabel,
        loggedAt: item.payload.loggedAt,
        localDate: item.payload.localDate,
        notes: item.payload.notes,
        clientMutationId: item.clientMutationId,
      });
      syncedMutationIds.push(item.clientMutationId);
    } else if (item.action === "UPDATE") {
      try {
        await updateHydrationLog(studentId, item.payload.logId, {
          volumeMl: item.payload.volumeMl,
          containerLabel: item.payload.containerLabel,
          notes: item.payload.notes,
        });
      } catch (err) {
        if (!(err instanceof HttpError && err.status === 404)) {
          throw err;
        }
      }
      syncedMutationIds.push(item.clientMutationId);
    } else if (item.action === "DELETE") {
      try {
        await deleteHydrationLog(studentId, item.payload.logId);
      } catch (err) {
        if (!(err instanceof HttpError && err.status === 404)) {
          throw err;
        }
      }
      syncedMutationIds.push(item.clientMutationId);
    }
  }

  const dashboard = await getStudentHydrationDashboard(studentId);
  return { syncedMutationIds, dashboard };
}
