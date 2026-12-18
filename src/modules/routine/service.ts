import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  formatLocalDate,
  getLocalDayOfWeek,
  getWeekDateRange,
  normalizeTimezone,
} from "@/lib/timezone";
import { ensureHydrationGoal } from "@/modules/hydration/service";
import { createNotification } from "@/modules/notifications/service";
import { assertTrainerOwnsStudent, HttpError } from "@/modules/tenant/guard";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type RoutineUnifiedCategory =
  | "WORKOUT"
  | "RUNNING"
  | "HYDRATION"
  | "PHYSICAL_ASSESSMENT"
  | "REASSESSMENT"
  | "CONSULTATION"
  | "HABIT"
  | "FUTURE_PLACEHOLDER";

export interface RoutineUnifiedActivity {
  id: string;
  category: RoutineUnifiedCategory;
  title: string;
  subtitle: string;
  timeLabel: string | null;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "MISSED";
  completed: boolean;
  href: string;
  scheduledItemId?: string;
  canToggle?: boolean;
}

export interface RoutineWeekDaySummary {
  localDate: string;
  dayOfWeek: number;
  completedCount: number;
  totalCount: number;
  workoutDone: boolean;
  runDone: boolean;
  hydrationMet: boolean;
  scheduledItemsCount: number;
}

export interface StudentRoutineDashboardData {
  todayDate: string;
  selectedDate: string;
  timezone: string;
  trainerName: string | null;
  dailyProgress: {
    completedCount: number;
    totalCount: number;
    percent: number;
  };
  weeklyCalendar: RoutineWeekDaySummary[];
  activities: RoutineUnifiedActivity[];
  futureHabitPlaceholders: Array<{
    key: "nutrition" | "sleep";
    title: string;
    description: string;
  }>;
}

function mapWorkoutDayOfWeek(raw?: string | null): number | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized.startsWith("dom") || normalized === "0") return 0;
  if (normalized.startsWith("seg") || normalized === "1") return 1;
  if (normalized.startsWith("ter") || normalized === "2") return 2;
  if (normalized.startsWith("qua") || normalized === "3") return 3;
  if (normalized.startsWith("qui") || normalized === "4") return 4;
  if (normalized.startsWith("sex") || normalized === "5") return 5;
  if (normalized.startsWith("sáb") || normalized.startsWith("sab") || normalized === "6") {
    return 6;
  }
  return null;
}

export async function getStudentRoutine(
  studentId: string,
  selectedDateParam?: string,
): Promise<StudentRoutineDashboardData> {
  const [profile, activeLink] = await Promise.all([
    db.studentProfile.findUnique({
      where: { id: studentId },
      select: { timezone: true },
    }),
    db.trainerStudent.findFirst({
      where: { studentId, status: "ACTIVE" },
      select: {
        trainerId: true,
        trainer: { select: { user: { select: { name: true } } } },
      },
    }),
  ]);

  if (!profile) {
    throw new HttpError(404, "STUDENT_NOT_FOUND", "Perfil do aluno não encontrado.");
  }

  const timezone = normalizeTimezone(profile.timezone);
  const todayDate = formatLocalDate(new Date(), timezone);
  const selectedDate =
    selectedDateParam && DATE_PATTERN.test(selectedDateParam)
      ? selectedDateParam
      : todayDate;

  const week = getWeekDateRange(selectedDate);
  // Janela com folga de +-1 dia UTC para converter corretamente pelo fuso do aluno
  const weekStartDateObj = new Date(`${week.startDate}T00:00:00.000Z`);
  weekStartDateObj.setUTCDate(weekStartDateObj.getUTCDate() - 1);
  const weekEndDateObj = new Date(`${week.endDate}T23:59:59.999Z`);
  weekEndDateObj.setUTCDate(weekEndDateObj.getUTCDate() + 1);

  const [
    hydrationGoal,
    hydrationLogs,
    activePlan,
    workoutSessions,
    runningPrescription,
    runningSessions,
    scheduledItems,
  ] = await Promise.all([
    ensureHydrationGoal(studentId),
    db.hydrationLog.findMany({
      where: {
        studentId,
        deletedAt: null,
        localDate: { gte: week.startDate, lte: week.endDate },
      },
    }),
    db.workoutPlan.findFirst({
      where: { studentId, status: "PUBLISHED", isActive: true },
      orderBy: { publishedAt: "desc" },
      include: {
        days: { orderBy: { orderIndex: "asc" } },
      },
    }),
    db.workoutSession.findMany({
      where: {
        studentId,
        startedAt: { gte: weekStartDateObj, lte: weekEndDateObj },
      },
      orderBy: { startedAt: "desc" },
    }),
    activeLink
      ? db.runningPrescription.findFirst({
          where: { studentId, trainerId: activeLink.trainerId, isActive: true },
          orderBy: { updatedAt: "desc" },
        })
      : Promise.resolve(null),
    db.runningSession.findMany({
      where: {
        studentId,
        localDate: { gte: week.startDate, lte: week.endDate },
        status: { not: "CANCELLED" },
      },
      orderBy: { startedAt: "desc" },
    }),
    db.routineScheduledItem.findMany({
      where: {
        studentId,
        scheduledDate: { gte: week.startDate, lte: week.endDate },
        status: { not: "CANCELLED" },
      },
      orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }],
    }),
  ]);

  // Mapas por data local
  const hydrationByDate = new Map<string, number>();
  for (const h of hydrationLogs) {
    hydrationByDate.set(h.localDate, (hydrationByDate.get(h.localDate) ?? 0) + h.volumeMl);
  }

  const workoutsByDate = new Map<string, typeof workoutSessions>();
  for (const s of workoutSessions) {
    const local = formatLocalDate(s.startedAt, timezone);
    const list = workoutsByDate.get(local) ?? [];
    list.push(s);
    workoutsByDate.set(local, list);
  }

  const runsByDate = new Map<string, typeof runningSessions>();
  for (const r of runningSessions) {
    const list = runsByDate.get(r.localDate) ?? [];
    list.push(r);
    runsByDate.set(r.localDate, list);
  }

  const scheduledByDate = new Map<string, typeof scheduledItems>();
  for (const item of scheduledItems) {
    const list = scheduledByDate.get(item.scheduledDate) ?? [];
    list.push(item);
    scheduledByDate.set(item.scheduledDate, list);
  }

  const buildDayActivities = (dateStr: string): RoutineUnifiedActivity[] => {
    const dow = getLocalDayOfWeek(dateStr);
    const items: RoutineUnifiedActivity[] = [];

    // 1. Musculação integrada às sessões reais (sem duplicidade)
    const daySessions = workoutsByDate.get(dateStr) ?? [];
    const finishedWorkout = daySessions.find(
      (s) => s.status === "COMPLETED" || s.status === "PARTIALLY_COMPLETED",
    );
    const activeWorkout = daySessions.find(
      (s) => s.status === "IN_PROGRESS" || s.status === "PAUSED",
    );

    if (finishedWorkout) {
      items.push({
        id: `workout-session-${finishedWorkout.id}`,
        category: "WORKOUT",
        title: `Musculação: ${finishedWorkout.dayLabelSnapshot ?? "Treino"}`,
        subtitle:
          finishedWorkout.status === "COMPLETED"
            ? `Concluído (${Math.round(finishedWorkout.totalVolumeKg ?? 0)} kg de volume)`
            : "Encerrado parcialmente — histórico salvo",
        timeLabel: null,
        status: "COMPLETED",
        completed: true,
        href: "/app/historico",
      });
    } else if (activeWorkout) {
      items.push({
        id: `workout-session-${activeWorkout.id}`,
        category: "WORKOUT",
        title: `Treino em andamento (${activeWorkout.dayLabelSnapshot ?? "Sessão"})`,
        subtitle: "Retomar execução de onde você parou",
        timeLabel: null,
        status: "IN_PROGRESS",
        completed: false,
        href: `/app/treinos/${activeWorkout.id}/executar`,
      });
    } else if (activePlan && activePlan.days.length > 0) {
      const matchedDay =
        activePlan.days.find((d) => mapWorkoutDayOfWeek(d.dayOfWeek) === dow) ??
        (dateStr === todayDate ? activePlan.days[0] : null);
      if (matchedDay) {
        items.push({
          id: `workout-prescribed-${matchedDay.id}-${dateStr}`,
          category: "WORKOUT",
          title: `Musculação: ${matchedDay.label} • ${matchedDay.name}`,
          subtitle: `Ficha ${activePlan.name} (v${activePlan.version})`,
          timeLabel: null,
          status: "PENDING",
          completed: false,
          href: "/app/treinos",
        });
      }
    }

    // 2. Corrida integrada às sessões reais
    const dayRuns = runsByDate.get(dateStr) ?? [];
    const completedRunKm = dayRuns
      .filter((r) => r.status === "COMPLETED")
      .reduce((acc, r) => acc + r.distanceKm, 0);
    const activeRun = dayRuns.find(
      (r) => r.status === "IN_PROGRESS" || r.status === "PAUSED",
    );
    const isRunDay = runningPrescription?.runDaysOfWeek.includes(dow) ?? false;

    if (activeRun) {
      items.push({
        id: `run-active-${activeRun.id}`,
        category: "RUNNING",
        title: "Corrida em andamento",
        subtitle: "Cronômetro ativo — toque para retomar",
        timeLabel: null,
        status: "IN_PROGRESS",
        completed: false,
        href: "/app/corrida",
      });
    } else if (isRunDay || completedRunKm > 0) {
      const targetKm = runningPrescription?.dailyGoalKm ?? 0;
      const goalMet =
        targetKm > 0 ? completedRunKm >= targetKm : completedRunKm > 0;
      items.push({
        id: `run-day-${dateStr}`,
        category: "RUNNING",
        title:
          targetKm > 0
            ? `Corrida: meta de ${targetKm.toFixed(1)} km`
            : "Corrida registrada",
        subtitle:
          completedRunKm > 0
            ? `${completedRunKm.toFixed(2)} km concluídos`
            : "Pendente — registrar via cronômetro ou manual",
        timeLabel: null,
        status: goalMet ? "COMPLETED" : "PENDING",
        completed: goalMet,
        href: "/app/corrida",
      });
    }

    // 3. Hidratação integrada aos logs reais
    const dayHydroMl = hydrationByDate.get(dateStr) ?? 0;
    const hydroTarget = hydrationGoal.dailyTargetMl;
    const hydroMet = dayHydroMl >= hydroTarget;
    items.push({
      id: `hydration-${dateStr}`,
      category: "HYDRATION",
      title: `Hidratação: ${dayHydroMl} / ${hydroTarget} ml`,
      subtitle: hydroMet
        ? "Meta diária de água atingida"
        : `Faltam ${Math.max(0, hydroTarget - dayHydroMl)} ml hoje`,
      timeLabel: null,
      status: hydroMet ? "COMPLETED" : "PENDING",
      completed: hydroMet,
      href: "/app/hidratacao",
    });

    // 4. Avaliações físicas, reavaliações, consultas e hábitos agendados
    const dayScheduled = scheduledByDate.get(dateStr) ?? [];
    for (const row of dayScheduled) {
      if (row.type === "NUTRITION_PLACEHOLDER" || row.type === "SLEEP_PLACEHOLDER") {
        continue;
      }
      const isCompleted = row.status === "COMPLETED";
      items.push({
        id: `scheduled-${row.id}`,
        scheduledItemId: row.id,
        category:
          row.type === "PHYSICAL_ASSESSMENT"
            ? "PHYSICAL_ASSESSMENT"
            : row.type === "REASSESSMENT"
              ? "REASSESSMENT"
              : row.type === "CONSULTATION"
                ? "CONSULTATION"
                : "HABIT",
        title: row.title,
        subtitle: row.description ?? "Compromisso agendado na rotina",
        timeLabel: row.scheduledTime,
        status:
          row.status === "MISSED"
            ? "MISSED"
            : isCompleted
              ? "COMPLETED"
              : "PENDING",
        completed: isCompleted,
        href: "/app/rotina",
        canToggle: true,
      });
    }

    return items;
  };

  const weeklyCalendar: RoutineWeekDaySummary[] = week.dates.map((dateStr) => {
    const dayItems = buildDayActivities(dateStr);
    const completedCount = dayItems.filter((i) => i.completed).length;
    const workoutDone = dayItems.some(
      (i) => i.category === "WORKOUT" && i.completed,
    );
    const runDone = dayItems.some((i) => i.category === "RUNNING" && i.completed);
    const hydrationMet = dayItems.some(
      (i) => i.category === "HYDRATION" && i.completed,
    );
    const scheduledItemsCount = (scheduledByDate.get(dateStr) ?? []).length;

    return {
      localDate: dateStr,
      dayOfWeek: getLocalDayOfWeek(dateStr),
      completedCount,
      totalCount: dayItems.length,
      workoutDone,
      runDone,
      hydrationMet,
      scheduledItemsCount,
    };
  });

  const activities = buildDayActivities(selectedDate);
  const completedCount = activities.filter((a) => a.completed).length;
  const totalCount = activities.length;
  const percent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    todayDate,
    selectedDate,
    timezone,
    trainerName: activeLink?.trainer.user.name ?? null,
    dailyProgress: {
      completedCount,
      totalCount,
      percent,
    },
    weeklyCalendar,
    activities,
    futureHabitPlaceholders: [
      {
        key: "nutrition",
        title: "Refeições prescritas (Nutricionista)",
        description:
          "Estrutura reservada para plano alimentar e refeições em etapa posterior.",
      },
      {
        key: "sleep",
        title: "Controle de sono & recuperação",
        description:
          "Estrutura reservada para registro de horas de sono e hábitos noturnos.",
      },
    ],
  };
}

export async function getTrainerStudentScheduleItems(
  trainerId: string,
  studentId: string,
  actorUserId?: string,
) {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);
  return db.routineScheduledItem.findMany({
    where: { trainerId, studentId },
    orderBy: [{ scheduledDate: "desc" }, { createdAt: "desc" }],
    take: 30,
  });
}

export async function createRoutineScheduledItem(
  trainerId: string | null,
  studentId: string,
  input: {
    type:
      | "PHYSICAL_ASSESSMENT"
      | "REASSESSMENT"
      | "CONSULTATION"
      | "HABIT";
    title: string;
    description?: string | null;
    scheduledDate: string;
    scheduledTime?: string | null;
    metadataJson?: Record<string, unknown>;
  },
  actorUserId?: string,
) {
  if (trainerId) {
    await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);
  }

  const created = await db.routineScheduledItem.create({
    data: {
      trainerId,
      studentId,
      type: input.type,
      title: input.title.trim().slice(0, 120),
      description: input.description?.trim().slice(0, 400) || null,
      scheduledDate: input.scheduledDate,
      scheduledTime: input.scheduledTime?.trim() || null,
      status: "PENDING",
      metadataJson: (input.metadataJson ?? {}) as Prisma.InputJsonValue,
    },
  });

  if (trainerId && actorUserId) {
    await recordAuditLog({
      actorUserId,
      trainerId,
      action: "ROUTINE_ITEM_SCHEDULED",
      entityType: "RoutineScheduledItem",
      entityId: created.id,
      metadata: {
        studentId,
        type: created.type,
        scheduledDate: created.scheduledDate,
      },
    });
  }

  try {
    if (
      created.type === "PHYSICAL_ASSESSMENT" ||
      created.type === "REASSESSMENT"
    ) {
      const student = await db.studentProfile.findUnique({
        where: { id: studentId },
        select: { userId: true, timezone: true },
      });
      if (student) {
        const isReassessment = created.type === "REASSESSMENT";
        await createNotification({
          userId: student.userId,
          trainerId: created.trainerId,
          type: isReassessment ? "REASSESSMENT_UPCOMING" : "ASSESSMENT_AVAILABLE",
          title: isReassessment
            ? "Reavaliação física agendada"
            : "Avaliação física agendada",
          body: `${created.title} em ${created.scheduledDate}${created.scheduledTime ? ` às ${created.scheduledTime}` : ""}.`,
          linkUrl: "/app/rotina",
          dedupeKey: `routine-item:${created.id}`,
          timeZone: student.timezone,
        });
      }
    }
  } catch (notifyErr) {
    console.warn("[NOTIFY_ROUTINE_ITEM_WARNING]", notifyErr);
  }

  return created;
}

export async function updateRoutineItemStatus(
  studentId: string,
  itemId: string,
  status: "PENDING" | "COMPLETED" | "MISSED" | "CANCELLED",
) {
  const existing = await db.routineScheduledItem.findUnique({
    where: { id: itemId },
  });
  if (!existing) {
    throw new HttpError(404, "ROUTINE_ITEM_NOT_FOUND", "Item de rotina não encontrado.");
  }
  if (existing.studentId !== studentId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado ao item de rotina.");
  }

  return db.routineScheduledItem.update({
    where: { id: itemId },
    data: {
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
  });
}
