import { db } from "@/lib/db";
import {
  addDaysToLocalDate,
  formatLocalDate,
  getLocalDayOfWeek,
  getMonthDateRange,
  getWeekDateRange,
  normalizeTimezone,
} from "@/lib/timezone";
import { createNotification } from "@/modules/notifications/service";
import {
  ACHIEVEMENT_CATALOG,
  computeLevelFromXp,
  type AchievementProgressDTO,
  type GamificationConfigDTO,
  type GamificationStreakDTO,
  type StudentChallengeDTO,
  type StudentGamificationDashboardData,
} from "./contracts";

const DEFAULT_CONFIG: GamificationConfigDTO = {
  xpPerWorkout: 100,
  xpPerRun: 90,
  xpPerHydrationGoal: 40,
  xpPerRoutineComplete: 50,
  xpPerCheckIn: 25,
  xpPerAssessment: 80,
  xpPerLevelBase: 250,
  maxDailyWorkoutXpEvents: 2,
};

export async function ensureGamificationConfig(): Promise<GamificationConfigDTO> {
  const row = await db.gamificationConfig.upsert({
    where: { key: "default" },
    update: {},
    create: { key: "default", ...DEFAULT_CONFIG },
  });
  return {
    xpPerWorkout: row.xpPerWorkout,
    xpPerRun: row.xpPerRun,
    xpPerHydrationGoal: row.xpPerHydrationGoal,
    xpPerRoutineComplete: row.xpPerRoutineComplete,
    xpPerCheckIn: row.xpPerCheckIn,
    xpPerAssessment: row.xpPerAssessment,
    xpPerLevelBase: row.xpPerLevelBase,
    maxDailyWorkoutXpEvents: row.maxDailyWorkoutXpEvents,
  };
}

/**
 * Concede XP de forma idempotente usando dedupeKey único no banco.
 * Retorna true apenas se uma nova transação foi criada.
 */
export async function awardXpIdempotent(params: {
  studentId: string;
  sourceType: string;
  sourceId?: string | null;
  xpAmount: number;
  dedupeKey: string;
  description: string;
}): Promise<boolean> {
  if (params.xpAmount <= 0) return false;
  const existing = await db.xpTransaction.findUnique({
    where: { dedupeKey: params.dedupeKey },
    select: { id: true },
  });
  if (existing) return false;

  try {
    await db.xpTransaction.create({
      data: {
        studentId: params.studentId,
        sourceType: params.sourceType,
        sourceId: params.sourceId ?? null,
        xpAmount: Math.round(params.xpAmount),
        dedupeKey: params.dedupeKey,
        description: params.description,
      },
    });
    return true;
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      return false;
    }
    throw err;
  }
}

function computeConsecutiveStreak(
  todayDate: string,
  qualifiedDates: Set<string>,
  restDaysOfWeek: Set<number> = new Set(),
  maxLookbackDays = 180,
): number {
  let streak = 0;
  // Permite que hoje ainda esteja em aberto sem zerar sequência até ontem
  let cursor = qualifiedDates.has(todayDate)
    ? todayDate
    : addDaysToLocalDate(todayDate, -1);

  for (let i = 0; i < maxLookbackDays; i++) {
    if (qualifiedDates.has(cursor)) {
      streak += 1;
    } else if (restDaysOfWeek.has(getLocalDayOfWeek(cursor))) {
      // Dia de descanso prescrito NÃO quebra a sequência nem exige treino extra
      cursor = addDaysToLocalDate(cursor, -1);
      continue;
    } else {
      break;
    }
    cursor = addDaysToLocalDate(cursor, -1);
  }
  return streak;
}

function computeLongestStreak(
  sortedAscDates: string[],
  restDaysOfWeek: Set<number> = new Set(),
): number {
  if (sortedAscDates.length === 0) return 0;
  const set = new Set(sortedAscDates);
  const first = sortedAscDates[0];
  const last = sortedAscDates[sortedAscDates.length - 1];

  let longest = 0;
  let current = 0;
  let cursor = first;

  for (let guard = 0; guard < 400; guard++) {
    if (set.has(cursor)) {
      current += 1;
      if (current > longest) longest = current;
    } else if (!restDaysOfWeek.has(getLocalDayOfWeek(cursor))) {
      current = 0;
    }
    if (cursor >= last) break;
    cursor = addDaysToLocalDate(cursor, 1);
  }
  return longest;
}

async function detectAnyPersonalRecord(studentId: string): Promise<boolean> {
  // PR de musculação: pelo menos 2 sessões concluídas do mesmo exercício com aumento de carga
  const sets = await db.setLog.findMany({
    where: {
      completed: true,
      loadKg: { gt: 0 },
      exerciseSession: {
        exerciseId: { not: null },
        session: {
          studentId,
          status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] },
        },
      },
    },
    orderBy: { completedAt: "asc" },
    select: {
      loadKg: true,
      exerciseSession: { select: { exerciseId: true, sessionId: true } },
    },
  });

  const bestByExercise = new Map<string, { load: number; sessionId: string }>();
  for (const s of sets) {
    const exId = s.exerciseSession.exerciseId;
    if (!exId) continue;
    const prev = bestByExercise.get(exId);
    if (!prev) {
      bestByExercise.set(exId, { load: s.loadKg, sessionId: s.exerciseSession.sessionId });
    } else if (s.loadKg > prev.load && s.exerciseSession.sessionId !== prev.sessionId) {
      return true;
    }
  }
  return false;
}

/**
 * Avalia integralmente o progresso real do aluno no backend:
 * - Concede XP idempotente (com teto diário para treinos e 1 evento/dia para água — sem premiar excessos)
 * - Verifica e desbloqueia medalhas reais sem duplicidade
 * - Atualiza desafios semanais e mensais individuais
 * - Dispara notificações deduplicadas
 */
export async function evaluateStudentGamification(
  studentId: string,
  options?: { notify?: boolean },
): Promise<StudentGamificationDashboardData> {
  const notify = options?.notify ?? true;
  const config = await ensureGamificationConfig();

  const [profile, activeLink] = await Promise.all([
    db.studentProfile.findUnique({
      where: { id: studentId },
      select: { id: true, userId: true, timezone: true },
    }),
    db.trainerStudent.findFirst({
      where: { studentId, status: "ACTIVE" },
      select: { trainerId: true },
    }),
  ]);

  if (!profile) {
    throw new Error("Perfil do aluno não encontrado para gamificação.");
  }

  const timezone = normalizeTimezone(profile.timezone);
  const todayDate = formatLocalDate(new Date(), timezone);
  const week = getWeekDateRange(todayDate);
  const month = getMonthDateRange(todayDate);
  const sinceDate = addDaysToLocalDate(todayDate, -180);
  const sinceObj = new Date(`${sinceDate}T00:00:00.000Z`);

  const [
    workoutSessions,
    runningSessions,
    runningPrescription,
    hydrationGoal,
    hydrationLogs,
    assessments,
    checkIns,
    routineItems,
    existingAchievements,
  ] = await Promise.all([
    db.workoutSession.findMany({
      where: { studentId, status: "COMPLETED" },
      orderBy: { startedAt: "asc" },
      select: { id: true, startedAt: true, finishedAt: true },
    }),
    db.runningSession.findMany({
      where: { studentId, status: "COMPLETED" },
      orderBy: { startedAt: "asc" },
      select: {
        id: true,
        localDate: true,
        distanceKm: true,
        durationSeconds: true,
        dataQualityFlag: true,
      },
    }),
    activeLink
      ? db.runningPrescription.findFirst({
          where: { studentId, trainerId: activeLink.trainerId, isActive: true },
          orderBy: { updatedAt: "desc" },
        })
      : Promise.resolve(null),
    db.hydrationGoal.findUnique({
      where: { studentId },
      select: { dailyTargetMl: true },
    }),
    db.hydrationLog.findMany({
      where: { studentId, deletedAt: null, localDate: { gte: sinceDate } },
      select: { localDate: true, volumeMl: true },
    }),
    db.physicalAssessment.findMany({
      where: { studentId, status: { in: ["PUBLISHED", "SUPERSEDED"] } },
      select: { id: true, assessmentDate: true },
    }),
    db.dailyCheckIn.findMany({
      where: { studentId, localDate: { gte: sinceDate } },
      select: { id: true, localDate: true },
    }),
    db.routineScheduledItem.findMany({
      where: { studentId, scheduledDate: { gte: sinceDate } },
      select: { id: true, scheduledDate: true, status: true },
    }),
    db.studentAchievement.findMany({
      where: { studentId },
    }),
  ]);

  const dailyWaterTarget = hydrationGoal?.dailyTargetMl ?? 2500;
  const hydrationTotalsByDate = new Map<string, number>();
  for (const log of hydrationLogs) {
    hydrationTotalsByDate.set(
      log.localDate,
      (hydrationTotalsByDate.get(log.localDate) ?? 0) + log.volumeMl,
    );
  }
  const hydrationMetDates = new Set<string>();
  for (const [dateStr, totalMl] of hydrationTotalsByDate.entries()) {
    if (totalMl >= dailyWaterTarget) {
      hydrationMetDates.add(dateStr);
    }
  }

  const workoutDates = new Set<string>();
  const workoutCountByDate = new Map<string, number>();
  for (const w of workoutSessions) {
    const dStr = formatLocalDate(w.finishedAt ?? w.startedAt, timezone);
    workoutDates.add(dStr);
    const seenToday = workoutCountByDate.get(dStr) ?? 0;
    // Anti-farm: respeita teto diário de eventos de XP de musculação
    if (seenToday < config.maxDailyWorkoutXpEvents) {
      workoutCountByDate.set(dStr, seenToday + 1);
      await awardXpIdempotent({
        studentId,
        sourceType: "WORKOUT",
        sourceId: w.id,
        xpAmount: config.xpPerWorkout,
        dedupeKey: `xp:workout:${w.id}`,
        description: "Treino de musculação concluído",
      });
    }
  }

  const runDates = new Set<string>();
  const runXpCountByDate = new Map<string, number>();
  const MAX_DAILY_RUN_XP_EVENTS = 2;
  let totalRunKm = 0;
  let hasComplete5k = false;
  let weekRunKm = 0;
  let monthRunKm = 0;
  for (const r of runningSessions) {
    runDates.add(r.localDate);
    totalRunKm += r.distanceKm;
    if (r.localDate >= week.startDate && r.localDate <= week.endDate) {
      weekRunKm += r.distanceKm;
    }
    if (r.localDate >= month.startDate && r.localDate <= month.endDate) {
      monthRunKm += r.distanceKm;
    }
    // Exige dados completos e duração plausível (>= 10 min para 5 km)
    if (r.distanceKm >= 5 && r.dataQualityFlag === "COMPLETE" && r.durationSeconds >= 600) {
      hasComplete5k = true;
    }
    const seenRunToday = runXpCountByDate.get(r.localDate) ?? 0;
    if (seenRunToday < MAX_DAILY_RUN_XP_EVENTS) {
      runXpCountByDate.set(r.localDate, seenRunToday + 1);
      await awardXpIdempotent({
        studentId,
        sourceType: "RUNNING",
        sourceId: r.id,
        xpAmount: config.xpPerRun,
        dedupeKey: `xp:run:${r.id}`,
        description: `Corrida registrada (${r.distanceKm.toFixed(1)} km)`,
      });
    }
  }

  // Hidratação: estritamente 1 prêmio por dia e sem premiar retroativamente dias antigos ao reduzir meta
  const minHydroAwardDate = addDaysToLocalDate(todayDate, -1);
  for (const dateStr of hydrationMetDates) {
    if (dateStr >= minHydroAwardDate && dateStr <= todayDate) {
      await awardXpIdempotent({
        studentId,
        sourceType: "HYDRATION",
        sourceId: dateStr,
        xpAmount: config.xpPerHydrationGoal,
        dedupeKey: `xp:hydration:${studentId}:${dateStr}`,
        description: `Meta diária de hidratação atingida (${dateStr})`,
      });
    }
  }

  // Check-ins diários (1 por dia)
  const checkInDates = new Set<string>();
  for (const ci of checkIns) {
    checkInDates.add(ci.localDate);
    await awardXpIdempotent({
      studentId,
      sourceType: "CHECK_IN",
      sourceId: ci.id,
      xpAmount: config.xpPerCheckIn,
      dedupeKey: `xp:checkin:${studentId}:${ci.localDate}`,
      description: `Check-in diário concluído (${ci.localDate})`,
    });
  }

  // Avaliações físicas publicadas
  for (const a of assessments) {
    await awardXpIdempotent({
      studentId,
      sourceType: "ASSESSMENT",
      sourceId: a.id,
      xpAmount: config.xpPerAssessment,
      dedupeKey: `xp:assessment:${a.id}`,
      description: "Avaliação física concluída",
    });
  }

  // Rotina completa do dia (todos itens agendados concluídos + água OU treino/corrida)
  const scheduledByDate = new Map<string, { total: number; done: number }>();
  for (const item of routineItems) {
    if (item.status === "CANCELLED") continue;
    const prev = scheduledByDate.get(item.scheduledDate) ?? { total: 0, done: 0 };
    prev.total += 1;
    if (item.status === "COMPLETED") prev.done += 1;
    scheduledByDate.set(item.scheduledDate, prev);
  }
  const routineCompletedDates = new Set<string>();
  const allCandidateDates = new Set<string>([
    ...workoutDates,
    ...runDates,
    ...hydrationMetDates,
    ...scheduledByDate.keys(),
  ]);
  for (const dStr of allCandidateDates) {
    const sched = scheduledByDate.get(dStr);
    const schedOk = !sched || sched.total === 0 || sched.done === sched.total;
    const hadCoreActivity = workoutDates.has(dStr) || runDates.has(dStr);
    if (schedOk && (hydrationMetDates.has(dStr) || hadCoreActivity) && ((sched && sched.total > 0) || (hydrationMetDates.has(dStr) && hadCoreActivity))) {
      routineCompletedDates.add(dStr);
      await awardXpIdempotent({
        studentId,
        sourceType: "ROUTINE",
        sourceId: dStr,
        xpAmount: config.xpPerRoutineComplete,
        dedupeKey: `xp:routine:${studentId}:${dStr}`,
        description: `Rotina diária concluída (${dStr})`,
      });
    }
  }

  const activeDates = new Set<string>([
    ...workoutDates,
    ...runDates,
    ...hydrationMetDates,
    ...checkInDates,
  ]);
  const restDays = new Set<number>(runningPrescription?.restDaysOfWeek ?? []);
  const sortedActive = Array.from(activeDates).sort();

  const workoutStreakDays = computeConsecutiveStreak(todayDate, workoutDates, restDays);
  const activeDaysStreak = computeConsecutiveStreak(todayDate, activeDates, restDays);
  const hydrationStreakDays = computeConsecutiveStreak(todayDate, hydrationMetDates);
  const routineStreakDays = computeConsecutiveStreak(todayDate, routineCompletedDates, restDays);
  const checkInStreakDays = computeConsecutiveStreak(todayDate, checkInDates);
  const longestStreakDays = computeLongestStreak(sortedActive, restDays);

  const hasWeeklyRunGoal = Boolean(
    runningPrescription &&
      runningPrescription.weeklyGoalKm > 0 &&
      weekRunKm >= runningPrescription.weeklyGoalKm,
  );
  const hasPr = await detectAnyPersonalRecord(studentId);

  const currentMetricValues: Record<string, number> = {
    FIRST_WORKOUT: workoutSessions.length,
    WORKOUTS_5: workoutSessions.length,
    WORKOUTS_10: workoutSessions.length,
    WORKOUTS_50: workoutSessions.length,
    FIRST_RUN: runningSessions.length,
    FIRST_5K: hasComplete5k ? 5 : Math.min(4.9, Number(runningSessions.reduce((m, r) => (r.dataQualityFlag === "COMPLETE" ? Math.max(m, r.distanceKm) : m), 0).toFixed(1))),
    WEEKLY_RUN_GOAL: hasWeeklyRunGoal ? 1 : 0,
    FIRST_PR: hasPr ? 1 : 0,
    HYDRATION_GOAL_FIRST: hydrationMetDates.size,
    HYDRATION_STREAK_7: hydrationStreakDays,
    ROUTINE_COMPLETE_DAY: routineCompletedDates.size,
    ACTIVE_STREAK_3: Math.max(activeDaysStreak, longestStreakDays),
    ACTIVE_STREAK_7: Math.max(activeDaysStreak, longestStreakDays),
    ACTIVE_STREAK_30: Math.max(activeDaysStreak, longestStreakDays),
    CHECKIN_STREAK_7: checkInStreakDays,
    FIRST_ASSESSMENT: assessments.length,
  };

  const unlockedMap = new Map(existingAchievements.map((a) => [a.code, a]));

  for (const def of ACHIEVEMENT_CATALOG) {
    const val = currentMetricValues[def.code] ?? 0;
    const isAlreadyUnlocked = unlockedMap.has(def.code);
    if (!isAlreadyUnlocked && val >= def.targetValue) {
      try {
        const created = await db.studentAchievement.create({
          data: {
            studentId,
            code: def.code,
            title: def.title,
            category: def.category,
            tier: def.tier,
            xpAwarded: def.xpReward,
          },
        });
        unlockedMap.set(def.code, created);
        await awardXpIdempotent({
          studentId,
          sourceType: "ACHIEVEMENT",
          sourceId: created.id,
          xpAmount: def.xpReward,
          dedupeKey: `xp:achievement:${studentId}:${def.code}`,
          description: `Medalha desbloqueada: ${def.title}`,
        });
        if (notify) {
          await createNotification({
            userId: profile.userId,
            trainerId: activeLink?.trainerId ?? null,
            type: "ACHIEVEMENT_UNLOCKED",
            title: `Conquista desbloqueada: ${def.title}`,
            body: `Você ganhou +${def.xpReward} XP! ${def.description}`,
            linkUrl: "/app/conquistas",
            dedupeKey: `notif:ach:${studentId}:${def.code}`,
            respectPreferences: true,
            timeZone: timezone,
          }).catch(() => undefined);
        }
      } catch {
        // Deduplicação em corrida concorrente
      }
    }
  }

  // Provisionamento e avaliação de desafios individuais semanais e mensais
  const weekWorkouts = workoutSessions.filter((w) => {
    const d = formatLocalDate(w.finishedAt ?? w.startedAt, timezone);
    return d >= week.startDate && d <= week.endDate;
  }).length;
  const monthWorkouts = workoutSessions.filter((w) => {
    const d = formatLocalDate(w.finishedAt ?? w.startedAt, timezone);
    return d >= month.startDate && d <= month.endDate;
  }).length;
  const weekHydrationDays = Array.from(hydrationMetDates).filter(
    (d) => d >= week.startDate && d <= week.endDate,
  ).length;
  const monthHydrationDays = Array.from(hydrationMetDates).filter(
    (d) => d >= month.startDate && d <= month.endDate,
  ).length;
  const weekRoutineDays = Array.from(routineCompletedDates).filter(
    (d) => d >= week.startDate && d <= week.endDate,
  ).length;

  const challengeSpecs: Array<{
    code: string;
    period: "WEEKLY" | "MONTHLY";
    title: string;
    description: string;
    metricType: "WORKOUTS" | "RUNNING_KM" | "HYDRATION_DAYS" | "ROUTINE_DAYS";
    targetValue: number;
    currentValue: number;
    startDate: string;
    endDate: string;
    xpReward: number;
  }> = [
    {
      code: "WK_WORKOUTS_3",
      period: "WEEKLY",
      title: "Semana de Treino",
      description: "Conclua 3 treinos programados nesta semana.",
      metricType: "WORKOUTS",
      targetValue: 3,
      currentValue: weekWorkouts,
      startDate: week.startDate,
      endDate: week.endDate,
      xpReward: 120,
    },
    {
      code: "WK_HYDRATION_5",
      period: "WEEKLY",
      title: "Hidratação Consistente",
      description: "Atinja sua meta diária de água em 5 dias desta semana.",
      metricType: "HYDRATION_DAYS",
      targetValue: 5,
      currentValue: weekHydrationDays,
      startDate: week.startDate,
      endDate: week.endDate,
      xpReward: 100,
    },
    {
      code: "WK_ROUTINE_4",
      period: "WEEKLY",
      title: "Rotina Blindada",
      description: "Complete toda a rotina planejada em 4 dias desta semana.",
      metricType: "ROUTINE_DAYS",
      targetValue: 4,
      currentValue: weekRoutineDays,
      startDate: week.startDate,
      endDate: week.endDate,
      xpReward: 110,
    },
    {
      code: "MO_WORKOUTS_12",
      period: "MONTHLY",
      title: "Mês de Consistência",
      description: "Complete 12 treinos de musculação neste mês.",
      metricType: "WORKOUTS",
      targetValue: 12,
      currentValue: monthWorkouts,
      startDate: month.startDate,
      endDate: month.endDate,
      xpReward: 300,
    },
    {
      code: "MO_HYDRATION_20",
      period: "MONTHLY",
      title: "Mês Hidratado",
      description: "Atinja a meta diária de hidratação em 20 dias do mês.",
      metricType: "HYDRATION_DAYS",
      targetValue: 20,
      currentValue: monthHydrationDays,
      startDate: month.startDate,
      endDate: month.endDate,
      xpReward: 260,
    },
  ];

  if (runningPrescription && runningPrescription.weeklyGoalKm > 0) {
    challengeSpecs.push({
      code: "WK_RUN_GOAL",
      period: "WEEKLY",
      title: "Meta de Corrida da Semana",
      description: `Cumpra ${runningPrescription.weeklyGoalKm.toFixed(1)} km prescritos nesta semana.`,
      metricType: "RUNNING_KM",
      targetValue: Number(runningPrescription.weeklyGoalKm.toFixed(1)),
      currentValue: Number(weekRunKm.toFixed(2)),
      startDate: week.startDate,
      endDate: week.endDate,
      xpReward: 150,
    });
    const monthlyTargetKm = Number((runningPrescription.weeklyGoalKm * 4).toFixed(1));
    challengeSpecs.push({
      code: "MO_RUN_GOAL",
      period: "MONTHLY",
      title: "Volume Mensal de Corrida",
      description: `Alcance ${monthlyTargetKm.toFixed(1)} km no mês conforme sua prescrição.`,
      metricType: "RUNNING_KM",
      targetValue: monthlyTargetKm,
      currentValue: Number(monthRunKm.toFixed(2)),
      startDate: month.startDate,
      endDate: month.endDate,
      xpReward: 320,
    });
  }

  for (const spec of challengeSpecs) {
    const reached = spec.currentValue >= spec.targetValue;
    const existingChallenge = await db.studentChallenge.findUnique({
      where: {
        studentId_code_startDate: {
          studentId,
          code: spec.code,
          startDate: spec.startDate,
        },
      },
      select: { completedAt: true },
    });
    const saved = await db.studentChallenge.upsert({
      where: {
        studentId_code_startDate: {
          studentId,
          code: spec.code,
          startDate: spec.startDate,
        },
      },
      update: {
        currentValue: spec.currentValue,
        targetValue: spec.targetValue,
        status: reached ? "COMPLETED" : "ACTIVE",
        ...(reached && !existingChallenge?.completedAt
          ? { completedAt: new Date() }
          : {}),
      },
      create: {
        studentId,
        trainerId: activeLink?.trainerId ?? null,
        scope: "INDIVIDUAL",
        period: spec.period,
        code: spec.code,
        title: spec.title,
        description: spec.description,
        metricType: spec.metricType,
        targetValue: spec.targetValue,
        currentValue: spec.currentValue,
        startDate: spec.startDate,
        endDate: spec.endDate,
        status: reached ? "COMPLETED" : "ACTIVE",
        xpReward: spec.xpReward,
        completedAt: reached ? new Date() : null,
      },
    });
    if (reached) {
      const awarded = await awardXpIdempotent({
        studentId,
        sourceType: "CHALLENGE",
        sourceId: saved.id,
        xpAmount: spec.xpReward,
        dedupeKey: `xp:challenge:${studentId}:${spec.code}:${spec.startDate}`,
        description: `Desafio concluído: ${spec.title}`,
      });
      if (awarded && notify) {
        await createNotification({
          userId: profile.userId,
          trainerId: activeLink?.trainerId ?? null,
          type: "DAILY_GOAL_COMPLETED",
          title: `Desafio concluído: ${spec.title}`,
          body: `Parabéns! +${spec.xpReward} XP adicionados ao seu perfil.`,
          linkUrl: "/app/conquistas",
          dedupeKey: `notif:challenge:${studentId}:${spec.code}:${spec.startDate}`,
          respectPreferences: true,
          timeZone: timezone,
        }).catch(() => undefined);
      }
    }
  }

  // Lê total consolidado de XP e desafios ativos/recentes
  const [xpAgg, recentXpRows, challengeRows] = await Promise.all([
    db.xpTransaction.aggregate({
      where: { studentId },
      _sum: { xpAmount: true },
    }),
    db.xpTransaction.findMany({
      where: { studentId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    db.studentChallenge.findMany({
      where: {
        studentId,
        endDate: { gte: month.startDate },
      },
      orderBy: [{ status: "asc" }, { period: "asc" }, { endDate: "asc" }],
    }),
  ]);

  const totalXp = xpAgg._sum.xpAmount ?? 0;
  const levelInfo = computeLevelFromXp(totalXp, config.xpPerLevelBase);

  const achievements: AchievementProgressDTO[] = ACHIEVEMENT_CATALOG.map((def) => {
    const unlockedRow = unlockedMap.get(def.code);
    const currentValue = Math.min(def.targetValue, currentMetricValues[def.code] ?? 0);
    const progressPercent = unlockedRow
      ? 100
      : Math.min(100, Math.round((currentValue / Math.max(1, def.targetValue)) * 100));
    return {
      ...def,
      unlocked: Boolean(unlockedRow),
      unlockedAt: unlockedRow ? unlockedRow.unlockedAt.toISOString() : null,
      currentValue,
      progressPercent,
    };
  });

  const nextBadges = achievements
    .filter((a) => !a.unlocked)
    .sort((a, b) => b.progressPercent - a.progressPercent)
    .slice(0, 3);

  const challenges: StudentChallengeDTO[] = challengeRows.map((c) => ({
    id: c.id,
    scope: c.scope,
    period: c.period,
    code: c.code,
    title: c.title,
    description: c.description,
    metricType: c.metricType,
    targetValue: c.targetValue,
    currentValue: c.currentValue,
    progressPercent: Math.min(
      100,
      Math.round((c.currentValue / Math.max(0.1, c.targetValue)) * 100),
    ),
    startDate: c.startDate,
    endDate: c.endDate,
    status: c.status,
    xpReward: c.xpReward,
    completedAt: c.completedAt ? c.completedAt.toISOString() : null,
  }));

  const streaks: GamificationStreakDTO = {
    workoutStreakDays,
    activeDaysStreak,
    hydrationStreakDays,
    routineStreakDays,
    checkInStreakDays,
    longestStreakDays: Math.max(longestStreakDays, activeDaysStreak),
    prescribedRestDaysNote:
      restDays.size > 0
        ? "Dias de descanso prescritos pelo treinador preservam suas sequências."
        : "Sua sequência respeita a rotina programada sem incentivar excesso de treino ou água.",
  };

  void sinceObj; // keep lint clean
  return {
    ...levelInfo,
    totalXp,
    config,
    streaks,
    unlockedCount: achievements.filter((a) => a.unlocked).length,
    totalCount: achievements.length,
    achievements,
    nextBadges,
    challenges,
    recentXp: recentXpRows.map((x) => ({
      id: x.id,
      sourceType: x.sourceType,
      xpAmount: x.xpAmount,
      description: x.description,
      createdAt: x.createdAt.toISOString(),
    })),
    stats: {
      completedWorkouts: workoutSessions.length,
      completedRuns: runningSessions.length,
      totalRunKm: Number(totalRunKm.toFixed(2)),
      hydrationDaysMet: hydrationMetDates.size,
      publishedAssessments: assessments.length,
      checkInsTotal: checkIns.length,
    },
    responsiblePlayNote:
      "Pontos e conquistas premiam constância saudável. Não há XP extra por ultrapassar metas de água ou esforço prescrito.",
  };
}

export async function getStudentGamificationSummary(studentId: string) {
  const data = await evaluateStudentGamification(studentId, { notify: false });
  const latestUnlocked = data.achievements
    .filter((a) => a.unlocked && a.unlockedAt)
    .sort((a, b) => (b.unlockedAt! > a.unlockedAt! ? 1 : -1))[0] ?? null;

  return {
    level: data.level,
    levelTitle: data.levelTitle,
    totalXp: data.totalXp,
    levelProgressPercent: data.levelProgressPercent,
    activeDaysStreak: data.streaks.activeDaysStreak,
    unlockedCount: data.unlockedCount,
    totalCount: data.totalCount,
    latestAchievement: latestUnlocked
      ? {
          code: latestUnlocked.code,
          title: latestUnlocked.title,
          tier: latestUnlocked.tier,
          unlockedAt: latestUnlocked.unlockedAt,
        }
      : null,
  };
}
