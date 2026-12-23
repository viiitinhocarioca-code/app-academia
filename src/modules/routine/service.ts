import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { getHealthDataAccess } from "@/modules/body-evolution/access";
import {
  addDaysToLocalDate,
  formatLocalDate,
  getLocalDayOfWeek,
  getMonthDateRange,
  getWeekDateRange,
  normalizeTimezone,
} from "@/lib/timezone";
import { ensureHydrationGoal } from "@/modules/hydration/service";
import { isWeighingScheduledOnDate } from "@/modules/body-evolution/contracts";
import { createNotification } from "@/modules/notifications/service";
import { assertTrainerOwnsStudent, HttpError } from "@/modules/tenant/guard";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type RoutineUnifiedCategory =
  | "WORKOUT"
  | "RUNNING"
  | "HYDRATION"
  | "NUTRITION"
  | "CHECK_IN"
  | "PHYSICAL_ASSESSMENT"
  | "REASSESSMENT"
  | "CONSULTATION"
  | "BODY_WEIGHING"
  | "HABIT"
  | "FUTURE_PLACEHOLDER";

export type RoutineActivityStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "PARTIALLY_COMPLETED"
  | "MISSED"
  | "RESCHEDULED";

export interface RoutineUnifiedActivity {
  id: string;
  category: RoutineUnifiedCategory;
  title: string;
  subtitle: string;
  timeLabel: string | null;
  status: RoutineActivityStatus;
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
  percent: number;
  workoutDone: boolean;
  runDone: boolean;
  hydrationMet: boolean;
  checkInDone: boolean;
  scheduledItemsCount: number;
  mealsDoneCount: number;
  mealsTotalCount: number;
}

export interface RoutineWorkoutCardDTO {
  kind: "SESSION" | "PRESCRIBED" | "REST";
  sessionId: string | null;
  dayId: string | null;
  dayLabel: string;
  muscleGroups: string;
  protocolName: string | null;
  status: RoutineActivityStatus;
  ctaLabel: string;
  href: string;
}

export interface RoutineHydrationCardDTO {
  todayMl: number;
  targetMl: number;
  remainingMl: number;
  percent: number;
  status: RoutineActivityStatus;
}

export interface RoutineMealCardDTO {
  id: string;
  slotType: string;
  title: string;
  scheduledTime: string | null;
  modality: string;
  notes: string | null;
  status: RoutineActivityStatus;
  completed: boolean;
  isPartial: boolean;
  loggedTime: string | null;
  href: string;
}

export interface RoutineMealPlanSectionDTO {
  planId: string;
  planName: string;
  planVersion: number;
  validFrom: string | null;
  validUntil: string | null;
  completedCount: number;
  totalCount: number;
  meals: RoutineMealCardDTO[];
}

export interface DailyCheckInDTO {
  id: string;
  localDate: string;
  mood: number;
  energyLevel: number;
  sleepQuality: number;
  sleepHours: number | null;
  fatigueLevel: number;
  muscleRecovery: number;
  motivationLevel: number;
  notes: string | null;
  shareWithTrainer: boolean;
  updatedAt: string;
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
  monthlyCalendar: {
    monthPrefix: string;
    days: RoutineWeekDaySummary[];
    averageCompletionPercent: number;
    activeDays: number;
  };
  todayCheckIn: DailyCheckInDTO | null;
  recentCheckIns: DailyCheckInDTO[];
  activities: RoutineUnifiedActivity[];
  workoutCard: RoutineWorkoutCardDTO;
  hydrationCard: RoutineHydrationCardDTO;
  mealPlanSection: RoutineMealPlanSectionDTO | null;
  activeRemindersCount: number;
  futureHabitPlaceholders: Array<{
    key: "nutrition" | "sleep";
    title: string;
    description: string;
  }>;
}

function serializeCheckIn(row: {
  id: string;
  localDate: string;
  mood: number;
  energyLevel: number;
  sleepQuality: number;
  sleepHours: number | null;
  fatigueLevel: number;
  muscleRecovery: number;
  motivationLevel: number;
  notes: string | null;
  shareWithTrainer: boolean;
  updatedAt: Date;
}): DailyCheckInDTO {
  return {
    id: row.id,
    localDate: row.localDate,
    mood: row.mood,
    energyLevel: row.energyLevel,
    sleepQuality: row.sleepQuality,
    sleepHours: row.sleepHours,
    fatigueLevel: row.fatigueLevel,
    muscleRecovery: row.muscleRecovery,
    motivationLevel: row.motivationLevel,
    notes: row.notes,
    shareWithTrainer: row.shareWithTrainer,
    updatedAt: row.updatedAt.toISOString(),
  };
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

function mapScheduledItemStatus(
  status: string,
): RoutineActivityStatus {
  switch (status) {
    case "COMPLETED":
      return "COMPLETED";
    case "IN_PROGRESS":
      return "IN_PROGRESS";
    case "PARTIALLY_COMPLETED":
      return "PARTIALLY_COMPLETED";
    case "MISSED":
      return "MISSED";
    case "RESCHEDULED":
      return "RESCHEDULED";
    default:
      return "PENDING";
  }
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
  const month = getMonthDateRange(selectedDate);
  const queryStart = week.startDate < month.startDate ? week.startDate : month.startDate;
  const queryEnd = week.endDate > month.endDate ? week.endDate : month.endDate;

  // Janela com folga de +-1 dia UTC para converter corretamente pelo fuso do aluno
  const queryStartObj = new Date(`${queryStart}T00:00:00.000Z`);
  queryStartObj.setUTCDate(queryStartObj.getUTCDate() - 1);
  const queryEndObj = new Date(`${queryEnd}T23:59:59.999Z`);
  queryEndObj.setUTCDate(queryEndObj.getUTCDate() + 1);

  const [
    hydrationGoal,
    hydrationLogs,
    activePlan,
    workoutSessions,
    runningPrescription,
    runningSessions,
    runningScheduledRows,
    scheduledItems,
    publishedAssessments,
    checkInRows,
    recentCheckInRows,
    activeMealPlan,
    mealLogs,
    activeRemindersCount,
    weighingSchedule,
    bodyAssessmentsInRange,
  ] = await Promise.all([
    ensureHydrationGoal(studentId),
    db.hydrationLog.findMany({
      where: {
        studentId,
        deletedAt: null,
        localDate: { gte: queryStart, lte: queryEnd },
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
        startedAt: { gte: queryStartObj, lte: queryEndObj },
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
        localDate: { gte: queryStart, lte: queryEnd },
        status: { not: "CANCELLED" },
      },
      orderBy: { startedAt: "desc" },
    }),
    db.runningScheduledWorkout.findMany({
      where: {
        studentId,
        scheduledDate: { gte: queryStart, lte: queryEnd },
      },
      orderBy: { scheduledDate: "asc" },
    }),
    db.routineScheduledItem.findMany({
      where: {
        studentId,
        scheduledDate: { gte: queryStart, lte: queryEnd },
        status: { not: "CANCELLED" },
      },
      orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }],
    }),
    db.physicalAssessment.findMany({
      where: {
        studentId,
        status: { in: ["PUBLISHED", "SUPERSEDED"] },
        assessmentDate: { gte: queryStart, lte: queryEnd },
      },
      select: { id: true, assessmentDate: true, goal: true },
    }),
    db.dailyCheckIn.findMany({
      where: {
        studentId,
        localDate: { gte: queryStart, lte: queryEnd },
      },
    }),
    db.dailyCheckIn.findMany({
      where: { studentId },
      orderBy: { localDate: "desc" },
      take: 14,
    }),
    db.mealPlan.findFirst({
      where: { studentId, status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
      include: {
        meals: { orderBy: { orderIndex: "asc" } },
      },
    }),
    db.mealLog.findMany({
      where: {
        studentId,
        localDate: { gte: queryStart, lte: queryEnd },
        status: { notIn: ["SKIPPED", "BUILDING"] },
      },
    }),
    db.routineReminder.count({
      where: { studentId, enabled: true },
    }),
    db.weighingSchedule.findUnique({
      where: { studentId },
    }),
    db.bodyAssessment.findMany({
      where: {
        studentId,
        deletedAt: null,
        needsUserConfirmation: false,
        localDate: { gte: queryStart, lte: queryEnd },
      },
      select: { id: true, localDate: true, weightKg: true },
      orderBy: { measuredAt: "desc" },
    }),
  ]);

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

  const assessmentByDate = new Map<string, typeof publishedAssessments>();
  for (const a of publishedAssessments) {
    const list = assessmentByDate.get(a.assessmentDate) ?? [];
    list.push(a);
    assessmentByDate.set(a.assessmentDate, list);
  }

  const checkInByDate = new Map<string, (typeof checkInRows)[number]>();
  for (const ci of checkInRows) {
    checkInByDate.set(ci.localDate, ci);
  }

  const mealLogsByDate = new Map<string, typeof mealLogs>();
  for (const ml of mealLogs) {
    const list = mealLogsByDate.get(ml.localDate) ?? [];
    list.push(ml);
    mealLogsByDate.set(ml.localDate, list);
  }

  const buildDayActivities = (dateStr: string): RoutineUnifiedActivity[] => {
    const dow = getLocalDayOfWeek(dateStr);
    const items: RoutineUnifiedActivity[] = [];

    // 1. Musculação integrada às sessões reais (sem duplicidade)
    const daySessions = workoutsByDate.get(dateStr) ?? [];
    const completedWorkout = daySessions.find((s) => s.status === "COMPLETED");
    const partialWorkout = daySessions.find((s) => s.status === "PARTIALLY_COMPLETED");
    const activeWorkout = daySessions.find(
      (s) => s.status === "IN_PROGRESS" || s.status === "PAUSED",
    );

    if (completedWorkout) {
      items.push({
        id: `workout-session-${completedWorkout.id}`,
        category: "WORKOUT",
        title: `Musculação: ${completedWorkout.dayLabelSnapshot ?? "Treino"}`,
        subtitle: `Concluído (${Math.round(completedWorkout.totalVolumeKg ?? 0)} kg de volume)`,
        timeLabel: null,
        status: "COMPLETED",
        completed: true,
        href: "/app/historico",
      });
    } else if (partialWorkout) {
      items.push({
        id: `workout-session-${partialWorkout.id}`,
        category: "WORKOUT",
        title: `Musculação: ${partialWorkout.dayLabelSnapshot ?? "Treino"}`,
        subtitle: "Encerrado parcialmente — histórico salvo",
        timeLabel: null,
        status: "PARTIALLY_COMPLETED",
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
          status: dateStr < todayDate ? "MISSED" : "PENDING",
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
    const scheduledRun = runningScheduledRows.find(
      (w) => w.scheduledDate === dateStr && !w.isRestDay,
    );
    const isRunDay =
      Boolean(scheduledRun) ||
      (runningPrescription?.runDaysOfWeek.includes(dow) ?? false);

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
      const targetKm =
        scheduledRun?.targetDistanceKm ?? runningPrescription?.dailyGoalKm ?? 0;
      const goalMet = targetKm > 0 ? completedRunKm >= targetKm : completedRunKm > 0;
      const partialRun = !goalMet && completedRunKm > 0;
      items.push({
        id: `run-day-${dateStr}`,
        category: "RUNNING",
        title: scheduledRun
          ? `Corrida: ${scheduledRun.title}`
          : targetKm > 0
            ? `Corrida: meta de ${targetKm.toFixed(1)} km`
            : "Corrida registrada",
        subtitle:
          completedRunKm > 0
            ? `${completedRunKm.toFixed(2)} km concluídos${targetKm > 0 && !goalMet ? ` (faltam ${(targetKm - completedRunKm).toFixed(2)} km)` : ""}`
            : scheduledRun?.isRestDay
              ? "Dia de descanso"
              : "Pendente — abrir Running Pro para iniciar",
        timeLabel: null,
        status: goalMet
          ? "COMPLETED"
          : partialRun
            ? "PARTIALLY_COMPLETED"
            : dateStr < todayDate
              ? "MISSED"
              : "PENDING",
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
        : `Faltam ${Math.max(0, hydroTarget - dayHydroMl)} ml`,
      timeLabel: null,
      status: hydroMet
        ? "COMPLETED"
        : dayHydroMl > 0
          ? "IN_PROGRESS"
          : dateStr < todayDate
            ? "MISSED"
            : "PENDING",
      completed: hydroMet,
      href: "/app/hidratacao",
    });

    // 4. Check-in diário e sono
    const dayCheckIn = checkInByDate.get(dateStr);
    items.push({
      id: `checkin-${dateStr}`,
      category: "CHECK_IN",
      title: dayCheckIn ? "Check-in diário concluído" : "Check-in diário e sono",
      subtitle: dayCheckIn
        ? `Disposição ${dayCheckIn.energyLevel}/5 • Sono ${dayCheckIn.sleepHours ?? "—"}h (${dayCheckIn.sleepQuality}/5)`
        : "Informe humor, sono, disposição e recuperação muscular",
      timeLabel: null,
      status: dayCheckIn ? "COMPLETED" : "PENDING",
      completed: Boolean(dayCheckIn),
      href: "/app/rotina#checkin",
    });

    // 4.2 Pesagem corporal integrada à agenda e registros reais (zero duplicidade)
    const dayWeighings = bodyAssessmentsInRange.filter((b) => b.localDate === dateStr);
    const weighingDue = isWeighingScheduledOnDate(weighingSchedule, dateStr);
    if (weighingDue || dayWeighings.length > 0) {
      const doneWeighing = dayWeighings.length > 0;
      const latestWeight = dayWeighings[0]?.weightKg;
      items.push({
        id: `body-weighing-${dateStr}`,
        category: "BODY_WEIGHING",
        title: doneWeighing
          ? `Pesagem corporal (${latestWeight!.toFixed(1).replace(".", ",")} kg)`
          : "Pesagem corporal",
        subtitle: doneWeighing
          ? "Registrada na Evolução Corporal"
          : "Programada na sua agenda de acompanhamento",
        timeLabel: weighingSchedule?.timeOfDay ?? null,
        status: doneWeighing ? "COMPLETED" : dateStr < todayDate ? "MISSED" : "PENDING",
        completed: doneWeighing,
        href: doneWeighing
          ? "/app/evolucao-corporal"
          : "/app/evolucao-corporal?action=weigh",
      });
    }

    // 4.5 Refeições individuais do plano alimentar ativo e válido para dateStr (sincronizadas sem duplicidade)
    const isPlanValidForDate =
      Boolean(activeMealPlan) &&
      activeMealPlan!.meals.length > 0 &&
      (!activeMealPlan!.validFrom || dateStr >= activeMealPlan!.validFrom) &&
      (!activeMealPlan!.validUntil || dateStr <= activeMealPlan!.validUntil);

    if (isPlanValidForDate && activeMealPlan) {
      const dayMealLogs = mealLogsByDate.get(dateStr) ?? [];
      const returnTo = encodeURIComponent(`/app/rotina?date=${dateStr}`);

      for (const meal of activeMealPlan.meals) {
        const mealLogsForSlot = dayMealLogs.filter((l) => l.mealPlanMealId === meal.id);
        const fullLog = mealLogsForSlot.find((l) => !l.isPartial);
        const partialLog = !fullLog ? mealLogsForSlot.find((l) => l.isPartial) : undefined;
        const mealStatus: RoutineActivityStatus = fullLog
          ? "COMPLETED"
          : partialLog
            ? "PARTIALLY_COMPLETED"
            : dateStr < todayDate
              ? "MISSED"
              : "PENDING";
        const mealHref = `/app/alimentacao?planId=${encodeURIComponent(activeMealPlan.id)}&mealId=${encodeURIComponent(meal.id)}&date=${encodeURIComponent(dateStr)}&returnTo=${returnTo}`;

        items.push({
          id: `meal-${meal.id}-${dateStr}`,
          category: "NUTRITION",
          title: meal.title,
          subtitle: fullLog
            ? `Registrada${fullLog.loggedTime ? ` às ${fullLog.loggedTime}` : ""}`
            : partialLog
              ? "Registro parcial"
              : meal.scheduledTime
                ? `Prevista às ${meal.scheduledTime}`
                : activeMealPlan.name,
          timeLabel: meal.scheduledTime ?? null,
          status: mealStatus,
          completed: Boolean(fullLog),
          href: mealHref,
        });
      }
    }

    // 5. Avaliações físicas publicadas naquela data (evita duplicidade se já houver scheduledItem)
    const dayScheduled = scheduledByDate.get(dateStr) ?? [];
    const hasScheduledAssessment = dayScheduled.some(
      (s) => s.type === "PHYSICAL_ASSESSMENT" || s.type === "REASSESSMENT",
    );
    if (!hasScheduledAssessment) {
      for (const pub of assessmentByDate.get(dateStr) ?? []) {
        items.push({
          id: `assessment-pub-${pub.id}`,
          category: "PHYSICAL_ASSESSMENT",
          title: "Avaliação física publicada",
          subtitle: pub.goal ? `Objetivo: ${pub.goal}` : "Resultado disponível em Avaliações",
          timeLabel: null,
          status: "COMPLETED",
          completed: true,
          href: "/app/avaliacoes",
        });
      }
    }

    // 6. Avaliações físicas, reavaliações, consultas e hábitos agendados
    for (const row of dayScheduled) {
      if (row.type === "NUTRITION_PLACEHOLDER" || row.type === "SLEEP_PLACEHOLDER") {
        continue;
      }
      const mappedStatus = mapScheduledItemStatus(row.status);
      const isCompleted = mappedStatus === "COMPLETED";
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
        status: mappedStatus,
        completed: isCompleted,
        href: "/app/rotina",
        canToggle: row.trainerId === null || row.type === "HABIT",
      });
    }

    return items;
  };

  const summarizeDay = (dateStr: string): RoutineWeekDaySummary => {
    const dayItems = buildDayActivities(dateStr);
    const completedCount = dayItems.filter((i) => i.completed).length;
    const totalCount = dayItems.length;
    const mealItems = dayItems.filter((i) => i.category === "NUTRITION");
    return {
      localDate: dateStr,
      dayOfWeek: getLocalDayOfWeek(dateStr),
      completedCount,
      totalCount,
      percent: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
      workoutDone: dayItems.some((i) => i.category === "WORKOUT" && i.completed),
      runDone: dayItems.some((i) => i.category === "RUNNING" && i.completed),
      hydrationMet: dayItems.some((i) => i.category === "HYDRATION" && i.completed),
      checkInDone: dayItems.some((i) => i.category === "CHECK_IN" && i.completed),
      scheduledItemsCount: (scheduledByDate.get(dateStr) ?? []).length,
      mealsDoneCount: mealItems.filter((i) => i.completed).length,
      mealsTotalCount: mealItems.length,
    };
  };

  const weeklyCalendar: RoutineWeekDaySummary[] = week.dates.map(summarizeDay);

  const monthPrefix = selectedDate.slice(0, 7);
  const monthDaysCount = Number(month.endDate.slice(8, 10)) || 30;
  const monthlyDays: RoutineWeekDaySummary[] = [];
  for (let d = 1; d <= monthDaysCount; d++) {
    monthlyDays.push(summarizeDay(`${monthPrefix}-${String(d).padStart(2, "0")}`));
  }
  const activeMonthDays = monthlyDays.filter((d) => d.completedCount > 0);
  const averageCompletionPercent =
    activeMonthDays.length > 0
      ? Math.round(
          activeMonthDays.reduce((s, d) => s + d.percent, 0) / activeMonthDays.length,
        )
      : 0;

  const activities = buildDayActivities(selectedDate);
  const completedCount = activities.filter((a) => a.completed).length;
  const totalCount = activities.length;
  const percent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const selectedCheckIn = checkInByDate.get(selectedDate) ?? null;

  // Build structured workoutCard for selectedDate (100% real data)
  const selectedDaySessions = workoutsByDate.get(selectedDate) ?? [];
  const selCompletedWorkout = selectedDaySessions.find((s) => s.status === "COMPLETED");
  const selPartialWorkout = selectedDaySessions.find((s) => s.status === "PARTIALLY_COMPLETED");
  const selActiveWorkout = selectedDaySessions.find(
    (s) => s.status === "IN_PROGRESS" || s.status === "PAUSED",
  );
  const selDow = getLocalDayOfWeek(selectedDate);
  let workoutCard: RoutineWorkoutCardDTO;

  if (selCompletedWorkout) {
    workoutCard = {
      kind: "SESSION",
      sessionId: selCompletedWorkout.id,
      dayId: selCompletedWorkout.dayId,
      dayLabel: selCompletedWorkout.dayLabelSnapshot ?? "Treino concluído",
      muscleGroups: `Volume total: ${Math.round(selCompletedWorkout.totalVolumeKg ?? 0)} kg`,
      protocolName: activePlan ? `${activePlan.name} (v${activePlan.version})` : null,
      status: "COMPLETED",
      ctaLabel: "Ver histórico",
      href: "/app/historico",
    };
  } else if (selPartialWorkout) {
    workoutCard = {
      kind: "SESSION",
      sessionId: selPartialWorkout.id,
      dayId: selPartialWorkout.dayId,
      dayLabel: selPartialWorkout.dayLabelSnapshot ?? "Treino parcial",
      muscleGroups: "Encerrado parcialmente — histórico salvo",
      protocolName: activePlan ? `${activePlan.name} (v${activePlan.version})` : null,
      status: "PARTIALLY_COMPLETED",
      ctaLabel: "Ver histórico",
      href: "/app/historico",
    };
  } else if (selActiveWorkout) {
    const matchedPlanDay = activePlan?.days.find((d) => d.id === selActiveWorkout.dayId);
    workoutCard = {
      kind: "SESSION",
      sessionId: selActiveWorkout.id,
      dayId: selActiveWorkout.dayId,
      dayLabel: matchedPlanDay?.label ?? selActiveWorkout.dayLabelSnapshot ?? "Treino",
      muscleGroups: matchedPlanDay?.name ?? "Sessão em andamento",
      protocolName: activePlan ? `${activePlan.name} (v${activePlan.version})` : null,
      status: "IN_PROGRESS",
      ctaLabel: "Retomar treino",
      href: `/app/treinos/${selActiveWorkout.id}/executar`,
    };
  } else if (activePlan && activePlan.days.length > 0) {
    const matchedDay =
      activePlan.days.find((d) => mapWorkoutDayOfWeek(d.dayOfWeek) === selDow) ??
      (selectedDate === todayDate ? activePlan.days[0] : null);
    if (matchedDay) {
      workoutCard = {
        kind: "PRESCRIBED",
        sessionId: null,
        dayId: matchedDay.id,
        dayLabel: matchedDay.label,
        muscleGroups: matchedDay.name,
        protocolName: `${activePlan.name} (v${activePlan.version})`,
        status: selectedDate < todayDate ? "MISSED" : "PENDING",
        ctaLabel: "Abrir treino",
        href: `/app/treinos/${matchedDay.id}`,
      };
    } else {
      workoutCard = {
        kind: "REST",
        sessionId: null,
        dayId: null,
        dayLabel: "Dia de descanso",
        muscleGroups: "Nenhum treino de musculação prescrito para esta data",
        protocolName: `${activePlan.name} (v${activePlan.version})`,
        status: "PENDING",
        ctaLabel: "Ver ficha completa",
        href: "/app/treinos",
      };
    }
  } else {
    workoutCard = {
      kind: "REST",
      sessionId: null,
      dayId: null,
      dayLabel: "Sem ficha publicada",
      muscleGroups: activeLink?.trainer.user.name
        ? `Aguardando prescrição de ${activeLink.trainer.user.name}`
        : "Vincule um personal trainer para receber treinos",
      protocolName: null,
      status: "PENDING",
      ctaLabel: "Ver treinos",
      href: "/app/treinos",
    };
  }

  // Structured hydrationCard
  const selHydroMl = hydrationByDate.get(selectedDate) ?? 0;
  const hydroTarget = Math.max(1, hydrationGoal.dailyTargetMl);
  const hydroRemaining = Math.max(0, hydroTarget - selHydroMl);
  const hydroPercent = Math.min(100, Math.round((selHydroMl / hydroTarget) * 100));
  const hydrationCard: RoutineHydrationCardDTO = {
    todayMl: selHydroMl,
    targetMl: hydrationGoal.dailyTargetMl,
    remainingMl: hydroRemaining,
    percent: hydroPercent,
    status:
      selHydroMl >= hydrationGoal.dailyTargetMl
        ? "COMPLETED"
        : selHydroMl > 0
          ? "IN_PROGRESS"
          : selectedDate < todayDate
            ? "MISSED"
            : "PENDING",
  };

  // Structured mealPlanSection (ONLY when active published plan is valid for selectedDate)
  const selectedPlanValid =
    Boolean(activeMealPlan) &&
    activeMealPlan!.meals.length > 0 &&
    (!activeMealPlan!.validFrom || selectedDate >= activeMealPlan!.validFrom) &&
    (!activeMealPlan!.validUntil || selectedDate <= activeMealPlan!.validUntil);

  let mealPlanSection: RoutineMealPlanSectionDTO | null = null;
  if (selectedPlanValid && activeMealPlan) {
    const selMealLogs = mealLogsByDate.get(selectedDate) ?? [];
    const returnTo = encodeURIComponent(`/app/rotina?date=${selectedDate}`);
    const meals: RoutineMealCardDTO[] = activeMealPlan.meals.map((meal) => {
      const logsForMeal = selMealLogs.filter((l) => l.mealPlanMealId === meal.id);
      const fullLog = logsForMeal.find((l) => !l.isPartial);
      const partialLog = !fullLog ? logsForMeal.find((l) => l.isPartial) : undefined;
      const status: RoutineActivityStatus = fullLog
        ? "COMPLETED"
        : partialLog
          ? "PARTIALLY_COMPLETED"
          : selectedDate < todayDate
            ? "MISSED"
            : "PENDING";
      return {
        id: meal.id,
        slotType: meal.slotType,
        title: meal.title,
        scheduledTime: meal.scheduledTime,
        modality: meal.modality,
        notes: meal.notes,
        status,
        completed: Boolean(fullLog),
        isPartial: Boolean(partialLog),
        loggedTime: fullLog?.loggedTime ?? partialLog?.loggedTime ?? null,
        href: `/app/alimentacao?planId=${encodeURIComponent(activeMealPlan.id)}&mealId=${encodeURIComponent(meal.id)}&date=${encodeURIComponent(selectedDate)}&returnTo=${returnTo}`,
      };
    });

    mealPlanSection = {
      planId: activeMealPlan.id,
      planName: activeMealPlan.name,
      planVersion: activeMealPlan.version,
      validFrom: activeMealPlan.validFrom,
      validUntil: activeMealPlan.validUntil,
      completedCount: meals.filter((m) => m.completed).length,
      totalCount: meals.length,
      meals,
    };
  }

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
    monthlyCalendar: {
      monthPrefix,
      days: monthlyDays,
      averageCompletionPercent,
      activeDays: activeMonthDays.length,
    },
    todayCheckIn: selectedCheckIn ? serializeCheckIn(selectedCheckIn) : null,
    recentCheckIns: recentCheckInRows.map(serializeCheckIn),
    activities,
    workoutCard,
    hydrationCard,
    mealPlanSection,
    activeRemindersCount,
    futureHabitPlaceholders: [
      {
        key: "sleep",
        title: "Monitoramento avançado de sono",
        description:
          "O registro manual de horas e qualidade já está ativo no Check-in diário; integrações nativas entram futuramente.",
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
      created.type === "REASSESSMENT" ||
      created.type === "CONSULTATION"
    ) {
      const student = await db.studentProfile.findUnique({
        where: { id: studentId },
        select: { userId: true, timezone: true },
      });
      if (student) {
        const notifType =
          created.type === "REASSESSMENT"
            ? "REASSESSMENT_UPCOMING"
            : created.type === "CONSULTATION"
              ? "CONSULTATION_SCHEDULED"
              : "ASSESSMENT_AVAILABLE";
        const title =
          created.type === "REASSESSMENT"
            ? "Reavaliação física agendada"
            : created.type === "CONSULTATION"
              ? "Consulta agendada"
              : "Avaliação física agendada";
        await createNotification({
          userId: student.userId,
          trainerId: created.trainerId,
          type: notifType,
          title,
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
  status:
    | "PENDING"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "PARTIALLY_COMPLETED"
    | "MISSED"
    | "CANCELLED"
    | "RESCHEDULED",
  scheduledDate?: string,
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
  // Alunos não podem cancelar, concluir ou reagendar compromissos gerenciados pelo personal
  if (existing.trainerId !== null && existing.type !== "HABIT") {
    throw new HttpError(
      403,
      "TRAINER_MANAGED_ITEM",
      "Apenas o profissional responsável pode alterar avaliações ou consultas agendadas.",
    );
  }

  const nextDate =
    status === "RESCHEDULED" && scheduledDate && DATE_PATTERN.test(scheduledDate)
      ? scheduledDate
      : scheduledDate && DATE_PATTERN.test(scheduledDate)
        ? scheduledDate
        : existing.scheduledDate;

  const updated = await db.routineScheduledItem.update({
    where: { id: itemId },
    data: {
      status,
      scheduledDate: nextDate,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
  });

  if (status === "COMPLETED") {
    try {
      const { evaluateStudentGamification } = await import(
        "@/modules/gamification/service"
      );
      await evaluateStudentGamification(studentId, { notify: true });
    } catch {
      // Não bloqueia o fluxo do aluno
    }
  }

  return updated;
}

function clampScale(value: number): number {
  return Math.max(1, Math.min(5, Math.round(value)));
}

export async function upsertDailyCheckIn(
  studentId: string,
  input: {
    localDate?: string;
    mood: number;
    energyLevel: number;
    sleepQuality: number;
    sleepHours?: number | null;
    fatigueLevel: number;
    muscleRecovery: number;
    motivationLevel: number;
    notes?: string | null;
    shareWithTrainer?: boolean;
    clientMutationId?: string | null;
  },
): Promise<DailyCheckInDTO> {
  if (input.clientMutationId) {
    const byMutation = await db.dailyCheckIn.findUnique({
      where: { clientMutationId: input.clientMutationId },
    });
    if (byMutation) {
      if (byMutation.studentId !== studentId) {
        throw new HttpError(
          403,
          "TENANT_FORBIDDEN",
          "Identificador de check-in pertence a outro aluno.",
        );
      }
      return serializeCheckIn(byMutation);
    }
  }

  const profile = await db.studentProfile.findUnique({
    where: { id: studentId },
    select: { timezone: true },
  });
  if (!profile) {
    throw new HttpError(404, "STUDENT_NOT_FOUND", "Perfil do aluno não encontrado.");
  }
  const tz = normalizeTimezone(profile.timezone);
  const todayLocal = formatLocalDate(new Date(), tz);
  const minAllowedDate = addDaysToLocalDate(todayLocal, -3);
  const safeDate =
    input.localDate &&
    DATE_PATTERN.test(input.localDate) &&
    input.localDate >= minAllowedDate &&
    input.localDate <= todayLocal
      ? input.localDate
      : todayLocal;
  const safeHours =
    input.sleepHours !== undefined && input.sleepHours !== null
      ? Math.max(0, Math.min(24, Number(input.sleepHours.toFixed(1))))
      : null;

  let saved;
  try {
    saved = await db.dailyCheckIn.upsert({
      where: {
        studentId_localDate: { studentId, localDate: safeDate },
      },
      update: {
        mood: clampScale(input.mood),
        energyLevel: clampScale(input.energyLevel),
        sleepQuality: clampScale(input.sleepQuality),
        sleepHours: safeHours,
        fatigueLevel: clampScale(input.fatigueLevel),
        muscleRecovery: clampScale(input.muscleRecovery),
        motivationLevel: clampScale(input.motivationLevel),
        notes: input.notes?.trim().slice(0, 500) || null,
        // Preserva preferência anterior de privacidade caso shareWithTrainer não seja enviado
        ...(input.shareWithTrainer !== undefined
          ? { shareWithTrainer: input.shareWithTrainer }
          : {}),
      },
      create: {
        studentId,
        localDate: safeDate,
        mood: clampScale(input.mood),
        energyLevel: clampScale(input.energyLevel),
        sleepQuality: clampScale(input.sleepQuality),
        sleepHours: safeHours,
        fatigueLevel: clampScale(input.fatigueLevel),
        muscleRecovery: clampScale(input.muscleRecovery),
        motivationLevel: clampScale(input.motivationLevel),
        notes: input.notes?.trim().slice(0, 500) || null,
        shareWithTrainer: input.shareWithTrainer ?? true,
        clientMutationId: input.clientMutationId ?? null,
      },
    });
  } catch (err) {
    if (
      input.clientMutationId &&
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      const raced = await db.dailyCheckIn.findUnique({
        where: { clientMutationId: input.clientMutationId },
      });
      if (raced && raced.studentId === studentId) {
        return serializeCheckIn(raced);
      }
    }
    throw err;
  }

  try {
    const { evaluateStudentGamification } = await import(
      "@/modules/gamification/service"
    );
    await evaluateStudentGamification(studentId, { notify: true });
  } catch {
    // Não bloqueia check-in
  }

  return serializeCheckIn(saved);
}

/** Sono só aparece quando o aluno liberou essa categoria para o personal. */
export type TrainerCheckInDTO = Omit<DailyCheckInDTO, "sleepQuality"> & {
  sleepQuality: number | null;
};

/**
 * Consulta check-ins compartilhados de um aluno autorizado no portal do personal.
 * Nunca altera treinos prescritos automaticamente.
 */
export async function getStudentCheckInsForTrainer(
  trainerId: string,
  studentId: string,
  actorUserId: string,
): Promise<TrainerCheckInDTO[]> {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);
  const { sleep } = await getHealthDataAccess(studentId, "TRAINER", trainerId);
  const rows = await db.dailyCheckIn.findMany({
    where: { studentId, shareWithTrainer: true },
    orderBy: { localDate: "desc" },
    take: 30,
  });
  return rows.map((row) => {
    const dto = serializeCheckIn(row);
    return sleep ? dto : { ...dto, sleepHours: null, sleepQuality: null };
  });
}

export async function updateRoutineScheduledItemDetails(
  studentId: string,
  itemId: string,
  input: {
    title: string;
    description?: string | null;
    scheduledDate: string;
    scheduledTime?: string | null;
  },
) {
  const existing = await db.routineScheduledItem.findUnique({ where: { id: itemId } });
  if (!existing) {
    throw new HttpError(404, "ROUTINE_ITEM_NOT_FOUND", "Item de rotina não encontrado.");
  }
  if (existing.studentId !== studentId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado ao item de rotina.");
  }
  if (existing.trainerId !== null && existing.type !== "HABIT") {
    throw new HttpError(
      403,
      "TRAINER_MANAGED_ITEM",
      "Apenas o profissional responsável pode editar avaliações ou consultas agendadas.",
    );
  }
  return db.routineScheduledItem.update({
    where: { id: itemId },
    data: {
      title: input.title.trim().slice(0, 120),
      description: input.description?.trim().slice(0, 400) || null,
      scheduledDate: DATE_PATTERN.test(input.scheduledDate)
        ? input.scheduledDate
        : existing.scheduledDate,
      scheduledTime: input.scheduledTime?.trim() || null,
    },
  });
}

export async function deleteRoutineScheduledItem(
  studentId: string,
  itemId: string,
) {
  const existing = await db.routineScheduledItem.findUnique({ where: { id: itemId } });
  if (!existing) {
    throw new HttpError(404, "ROUTINE_ITEM_NOT_FOUND", "Item de rotina não encontrado.");
  }
  if (existing.studentId !== studentId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado ao item de rotina.");
  }
  if (existing.trainerId !== null && existing.type !== "HABIT") {
    throw new HttpError(
      403,
      "TRAINER_MANAGED_ITEM",
      "Apenas o profissional responsável pode remover avaliações ou consultas agendadas.",
    );
  }

  const { reconcileHabitReminder } = await import("@/modules/reminders/service");
  await reconcileHabitReminder(itemId, studentId);
  await db.routineScheduledItem.delete({ where: { id: itemId } });
  return { deleted: true, scheduledDate: existing.scheduledDate };
}

export async function shiftRoutineDateHelper(dateStr: string, delta: number) {
  return addDaysToLocalDate(dateStr, delta);
}
