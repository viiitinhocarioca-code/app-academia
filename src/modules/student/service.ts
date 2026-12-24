import {getSubstitutionsForExercise} from "@/modules/biomechanics/substitution";
function alternativeStageCount(value:unknown) {
  if (!value || typeof value!=="object" || !("subSets" in value)) return 0;
  const n=Number(value.subSets);
  return Number.isInteger(n)&&n>=1&&n<=4?n:0;
}
import {alternative} from "@/modules/biomechanics/prescription";
import {
  type DifficultyRating,
  Prisma,
  type SessionStatus,
} from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import {
  autoCloseStaleSessions,
  getPendingAutoCloseReview,
} from "@/modules/workouts/auto-close";
import {
  formatActivityDistance,
  formatCalories,
  modalityLabel,
} from "@/modules/activities/contracts";
import { db } from "@/lib/db";
import { normalizeTimezone } from "@/lib/timezone";
import type {
  ExecutionCommand,
  ExecutionExerciseState,
  ExecutionMachineState,
  HybridCardioConfigDTO,
  PrescribedAlternativeDTO,
  RestTimerState,
  WorkoutExecutionState,
} from "@/modules/execution/contracts";
import {
  applyExecutionCommand,
  buildExecutionSummary,
  reconcileExecutionClock,
} from "@/modules/execution/engine";
import { resolveTrainingMode } from "@/modules/forca/readiness";
import { SHORT_WORKOUT, shortenLoad } from "@/modules/forca/engine";
import { createNotification } from "@/modules/notifications/service";
import { assertStudentOwnsSession, HttpError } from "@/modules/tenant/guard";
import {
  buildProtocolHistoryReport,
  type ProtocolHistoryFilters,
} from "@/modules/workouts/protocol-history";

type SessionWithExercises = Prisma.WorkoutSessionGetPayload<{
  include: {
    day: { select: { id: true; label: true; name: true } };
    plan: { select: { id: true; name: true } };
    exercises: {
      orderBy: { orderIndex: "asc" };
      include: {
        sets: { orderBy: { setNumber: "asc" } };
        exercise: {
          include: {
            media: {
              where: {
                isDistributable: true,
                reviewStatus: "APPROVED",
              };
              orderBy: { isPrimary: "desc" };
              take: 1;
            };
          };
        };
      };
    };
    feedback: true;
  };
}>;

function parseInstructions(jsonVal: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(jsonVal)) return [];
  return jsonVal.filter((item): item is string => typeof item === "string");
}

function parseRestState(jsonVal: Prisma.JsonValue | null | undefined): RestTimerState | null {
  if (!jsonVal || typeof jsonVal !== "object" || Array.isArray(jsonVal)) return null;
  const obj = jsonVal as Record<string, unknown>;
  if (
    typeof obj.exerciseSessionId !== "string" ||
    typeof obj.durationSeconds !== "number" ||
    typeof obj.startedAtMs !== "number" ||
    typeof obj.endsAtMs !== "number"
  ) {
    return null;
  }
  return {
    exerciseSessionId: obj.exerciseSessionId,
    exerciseName: typeof obj.exerciseName === "string" ? obj.exerciseName : "Exercício",
    durationSeconds: obj.durationSeconds,
    startedAtMs: obj.startedAtMs,
    endsAtMs: obj.endsAtMs,
    pausedAtMs: typeof obj.pausedAtMs === "number" ? obj.pausedAtMs : null,
    pausedRemainingSeconds:
      typeof obj.pausedRemainingSeconds === "number" ? obj.pausedRemainingSeconds : null,
  };
}

function normalizeMachineState(
  rawState: string,
  status: SessionStatus,
): ExecutionMachineState {
  if (status === "COMPLETED") return "COMPLETED";
  if (status === "PARTIALLY_COMPLETED") return "PARTIALLY_COMPLETED";
  // Treino não feito/encerrado sem finalização: tela de execução mostra como terminal
  if (status === "ABANDONED") return "PARTIALLY_COMPLETED";
  if (status === "PAUSED") return "PAUSED";

  const allowed: ExecutionMachineState[] = [
    "NOT_STARTED",
    "SET_IN_PROGRESS",
    "RESTING",
    "EXERCISE_COMPLETED",
    "PAUSED",
    "COMPLETED",
    "PARTIALLY_COMPLETED",
  ];
  if (allowed.includes(rawState as ExecutionMachineState)) {
    return rawState as ExecutionMachineState;
  }
  return "SET_IN_PROGRESS";
}

export function mapSessionToExecutionState(
  session: SessionWithExercises,
): WorkoutExecutionState {
  const snapObj =
    session.prescriptionSnapshot &&
    typeof session.prescriptionSnapshot === "object" &&
    !Array.isArray(session.prescriptionSnapshot)
      ? (session.prescriptionSnapshot as {
          hybridCardio?: HybridCardioConfigDTO | null;
          deferredExerciseIds?: string[];
          lastLoadContextBySessionExerciseId?: Record<
            string,
            { setNumber: number; reps: number; date: string }
          >;
          exercises?: Array<{
            exerciseId?: string;
            sessionExerciseId?: string;
            alternatives?: PrescribedAlternativeDTO[];
          }>;
        })
      : null;

  const deferredSet = new Set(
    Array.isArray(snapObj?.deferredExerciseIds) ? snapObj.deferredExerciseIds : [],
  );
  const lastLoadCtxMap = snapObj?.lastLoadContextBySessionExerciseId ?? {};

  const altByOriginalId = new Map<string, PrescribedAlternativeDTO[]>();
  for (const snapEx of snapObj?.exercises ?? []) {
    if (snapEx.exerciseId && Array.isArray(snapEx.alternatives)) {
      if (snapEx.sessionExerciseId) altByOriginalId.set(snapEx.sessionExerciseId, snapEx.alternatives);
    }
  }

  const exercises: ExecutionExerciseState[] = session.exercises.map((ex) => {
    const alternatives = ex.substitutedFromExerciseId ? [] : altByOriginalId.get(ex.id) ?? [];

    return {
      id: ex.id,
      exerciseId: ex.exerciseId,
      name: ex.exerciseNameSnapshot,
      englishName: ex.exercise?.nameEn ?? null,
      muscleGroup: ex.muscleGroupSnapshot,
      equipment: ex.equipmentSnapshot,
      orderIndex: ex.orderIndex,
      prescribedSets: ex.prescribedSets,
      prescribedReps: ex.prescribedReps,
      prescribedTargetLoadKg: ex.prescribedTargetLoadKg,
      lastLoadKg: ex.lastLoadKgSnapshot,
      lastLoadContext: lastLoadCtxMap[ex.id] ?? null,
      prescribedRestSeconds: ex.prescribedRestSeconds,
      instructions: (() => {
        const dbSteps = ex.exercise?.instructionStepsPt ?? [];
        const snapSteps = parseInstructions(ex.instructionsSnapshot);
        if (dbSteps.length > snapSteps.length && dbSteps.length >= 2) {
          return dbSteps;
        }
        if (snapSteps.length > 0) return snapSteps;
        if (dbSteps.length > 0) return dbSteps;
        return ex.exercise?.instructions ? [ex.exercise.instructions] : [];
      })(),
      trainerNotes: ex.notesSnapshot ?? ex.notes,
      mediaUrl: ex.exercise?.media[0]?.url ?? null,
      mediaType: ex.exercise?.media[0]?.type ?? null,
      prescribedAlternatives: alternatives,
      substitutedFromExerciseId: ex.substitutedFromExerciseId,
      substitutionReason: ex.substitutionReason,
      substitutionAuthType: ex.substitutionAuthType,
      trainingMethod: ex.trainingMethodSnapshot,
      blockId: ex.blockIdSnapshot,
      blockOrderLocked: ex.blockOrderLocked,
      allowReorder: ex.allowReorder,
      methodConfig:
        ex.methodConfigSnapshot && typeof ex.methodConfigSnapshot === "object"
          ? (ex.methodConfigSnapshot as Record<string, unknown>)
          : null,
      status:
        ex.status === "COMPLETED" ||
        ex.status === "PARTIAL" ||
        ex.status === "IN_PROGRESS" ||
        ex.status === "SKIPPED"
          ? ex.status
          : ex.sets.length >= ex.prescribedSets
            ? "COMPLETED"
            : ex.sets.length > 0
              ? "IN_PROGRESS"
              : "PENDING",
      deferred: deferredSet.has(ex.id),
      skippedReason: ex.skippedReason,
      completedAt: ex.completedAt ? ex.completedAt.toISOString() : null,
      sets: ex.sets.map((st) => ({
        id: st.id,
        setNumber: st.setNumber,
        reps: st.reps,
        subSetIndex:st.subSetIndex,
        stageLabel:st.stageLabel,
        loadKg: st.loadKg,
        completedAt: (st.completedAt ?? session.startedAt).toISOString(),
        restUsedSeconds: st.restUsedSeconds,
        notes: st.notes,
        clientMutationId: st.clientMutationId ?? `db_set_${st.id}`,
      })),
    };
  });

  const processedMutationIds = session.exercises.flatMap((ex) =>
    ex.sets
      .map((s) => s.clientMutationId)
      .filter((id): id is string => typeof id === "string"),
  );

  const rawState: WorkoutExecutionState = {
    sessionId: session.id,
    clientSessionUuid: session.clientSessionUuid ?? session.id,
    planId: session.planId,
    planName: session.planNameSnapshot ?? session.plan?.name ?? "Ficha de Treino",
    planVersion: session.planVersion,
    dayId: session.dayId,
    dayLabel:
      session.dayLabelSnapshot ??
      (session.day ? `${session.day.label} — ${session.day.name}` : "Treino"),
    hybridCardio: snapObj?.hybridCardio ?? null,
    machineState: normalizeMachineState(session.machineState, session.status),
    stateBeforePause: null,
    currentExerciseIndex: Math.min(
      Math.max(0, session.currentExerciseIndex),
      Math.max(0, exercises.length - 1),
    ),
    startedAtMs: session.startedAt.getTime(),
    pausedAtMs: session.pausedAt ? session.pausedAt.getTime() : null,
    finishedAtMs: session.finishedAt ? session.finishedAt.getTime() : null,
    rest: parseRestState(session.restStateJson),
    exercises,
    processedMutationIds,
    notes: session.notes,
  };

  return reconcileExecutionClock(rawState);
}

async function fetchFullSession(sessionId: string): Promise<SessionWithExercises> {
  return db.workoutSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: {
      day: { select: { id: true, label: true, name: true } },
      plan: { select: { id: true, name: true } },
      exercises: {
        orderBy: { orderIndex: "asc" },
        include: {
          sets: { orderBy: { setNumber: "asc" } },
          exercise: {
            include: {
              media: {
                where: {
                  isDistributable: true,
                  reviewStatus: "APPROVED",
                },
                orderBy: { isPrimary: "desc" },
                take: 1,
              },
            },
          },
        },
      },
      feedback: true,
    },
  });
}

// ─── Resumos Fase 2 para Tela Inicial ────────────────────────────

async function loadHomeFase2Summaries(studentId: string, userId: string) {
  try {
    const [
      { getStudentRoutine },
      { getStudentHydrationDashboard },
      { getStudentGamificationSummary },
      { getStudentBodyHomeCard },
      unreadCount,
      runningAgg,
    ] = await Promise.all([
      import("@/modules/routine/service"),
      import("@/modules/hydration/service"),
      import("@/modules/gamification/service"),
      import("@/modules/body-evolution/service"),
      db.notification.count({ where: { userId, readAt: null } }),
      db.runningPrescription.findFirst({
        where: { studentId, isActive: true },
        orderBy: { updatedAt: "desc" },
        select: { dailyGoalKm: true, weeklyGoalKm: true },
      }),
    ]);

    const [routine, hydration, gamification, bodyProgressSummary] = await Promise.all([
      getStudentRoutine(studentId).catch(() => null),
      getStudentHydrationDashboard(studentId).catch(() => null),
      getStudentGamificationSummary(studentId).catch(() => null),
      getStudentBodyHomeCard(studentId).catch(() => null),
    ]);

    let runningSummary: {
      dailyGoalKm: number;
      completedKm: number;
      percent: number;
    } | null = null;
    if (runningAgg && runningAgg.dailyGoalKm > 0 && hydration) {
      const runsToday = await db.runningSession.findMany({
        where: { studentId, localDate: hydration.todayDate, status: "COMPLETED" },
        select: { distanceKm: true },
      });
      const completedKm = runsToday.reduce((s, r) => s + r.distanceKm, 0);
      runningSummary = {
        dailyGoalKm: runningAgg.dailyGoalKm,
        completedKm: Number(completedKm.toFixed(2)),
        percent: Math.min(100, Math.round((completedKm / runningAgg.dailyGoalKm) * 100)),
      };
    }

    const nextPendingActivity =
      routine?.activities.find((a) => !a.completed && a.category !== "WORKOUT") ?? null;

    // Resumo real de refeições do dia (calculado diretamente do plano ativo válido + MealLogs)
    let nutritionSummary: {
      hasActivePlan: boolean;
      planName: string | null;
      completedCount: number;
      totalCount: number;
      remainingCount: number;
      percent: number;
    } = {
      hasActivePlan: false,
      planName: null,
      completedCount: 0,
      totalCount: 0,
      remainingCount: 0,
      percent: 0,
    };

    if (routine?.mealPlanSection) {
      const { planName, completedCount, totalCount } = routine.mealPlanSection;
      const remainingCount = Math.max(0, totalCount - completedCount);
      nutritionSummary = {
        hasActivePlan: true,
        planName,
        completedCount,
        totalCount,
        remainingCount,
        percent: totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0,
      };
    } else if (hydration) {
      const [activeMealPlan, todayMealLogs] = await Promise.all([
        db.mealPlan.findFirst({
          where: { studentId, status: "PUBLISHED" },
          orderBy: { publishedAt: "desc" },
          include: { meals: { select: { id: true } } },
        }),
        db.mealLog.findMany({
          where: { studentId, localDate: hydration.todayDate, isPartial: false },
          select: { mealPlanMealId: true },
        }),
      ]);
      const validForToday =
        Boolean(activeMealPlan) &&
        activeMealPlan!.meals.length > 0 &&
        (!activeMealPlan!.validFrom || hydration.todayDate >= activeMealPlan!.validFrom) &&
        (!activeMealPlan!.validUntil || hydration.todayDate <= activeMealPlan!.validUntil);
      if (validForToday && activeMealPlan) {
        const loggedIds = new Set(
          todayMealLogs.map((l) => l.mealPlanMealId).filter((v): v is string => Boolean(v)),
        );
        const totalCount = activeMealPlan.meals.length;
        const completedCount = activeMealPlan.meals.filter((m) => loggedIds.has(m.id)).length;
        const remainingCount = Math.max(0, totalCount - completedCount);
        nutritionSummary = {
          hasActivePlan: true,
          planName: activeMealPlan.name,
          completedCount,
          totalCount,
          remainingCount,
          percent: totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0,
        };
      }
    }

    return {
      unreadNotificationsCount: unreadCount,
      routineSummary: routine
        ? {
            percent: routine.dailyProgress.percent,
            completedCount: routine.dailyProgress.completedCount,
            totalCount: routine.dailyProgress.totalCount,
            checkInDoneToday: Boolean(routine.todayCheckIn),
            nextActivity: nextPendingActivity
              ? {
                  title: nextPendingActivity.title,
                  href: nextPendingActivity.href,
                }
              : null,
          }
        : null,
      hydrationSummary: hydration
        ? {
            todayTotalMl: hydration.todayTotalMl,
            dailyTargetMl: hydration.goal.dailyTargetMl,
            percent: hydration.todayPercent,
            remainingMl: hydration.remainingMl,
          }
        : null,
      nutritionSummary,
      runningSummary,
      gamificationSummary: gamification,
      bodyProgressSummary,
    };
  } catch (err) {
    console.warn("[HOME_FASE2_SUMMARY_WARNING]", err);
    return {
      unreadNotificationsCount: 0,
      routineSummary: null,
      hydrationSummary: null,
      nutritionSummary: null,
      runningSummary: null,
      gamificationSummary: null,
      bodyProgressSummary: null,
    };
  }
}

// ─── Home do Aluno ───────────────────────────────────────────────

export async function getStudentHomeData(studentId: string) {
  // Treino esquecido aberto de um dia anterior é encerrado antes de montar a home
  await autoCloseStaleSessions(studentId);
  const pendingAutoCloseReview = await getPendingAutoCloseReview(studentId);
  const recentActivities = await db.activitySession.findMany({
    where: { studentId, status: "ACTIVE" },
    orderBy: { startedAt: "desc" },
    take: 4,
    select: { id: true, modality: true, title: true, startedAt: true, durationSeconds: true, distanceM: true, calories: true },
  });
  const [
    student,
    activeLink,
    activePlans,
    inProgressSession,
    recentSessions,
    recentCompleted,
    evolution,
  ] =
    await Promise.all([
      db.studentProfile.findUniqueOrThrow({
        where: { id: studentId },
        include: { user: { select: { name: true, email: true } } },
      }),
      db.trainerStudent.findFirst({
        where: { studentId, status: "ACTIVE" },
        include: {
          trainer: {
            include: { user: { select: { name: true } } },
          },
        },
        orderBy: { startedAt: "desc" },
      }),
      db.workoutPlan.findMany({
        where: { studentId, status: "PUBLISHED", isActive: true },
        orderBy: { publishedAt: "desc" },
        include: {
          trainer: { include: { user: { select: { name: true } } } },
          days: {
            orderBy: { orderIndex: "asc" },
            include: {
              _count: { select: { exercises: true } },
            },
          },
        },
      }),
      db.workoutSession.findFirst({
        where: {
          studentId,
          status: { in: ["IN_PROGRESS", "PAUSED"] },
        },
        orderBy: { startedAt: "desc" },
        include: {
          day: { select: { id: true, label: true, name: true } },
          plan: { select: { id: true, name: true } },
          exercises: {
            include: { sets: true },
            orderBy: { orderIndex: "asc" },
          },
        },
      }),
      db.workoutSession.findMany({
        where: {
          studentId,
          status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] },
        },
        orderBy: { startedAt: "desc" },
        take: 6,
        include: {
          day: { select: { id: true, label: true, name: true } },
          plan: { select: { id: true, name: true } },
          exercises: { include: { sets: true } },
          feedback: true,
        },
      }),
      // Atividade recente da home: os 4 treinos CONCLUÍDOS mais recentes (histórico real).
      db.workoutSession.findMany({
        where: { studentId, status: "COMPLETED" },
        orderBy: [{ startedAt: "desc" }, { id: "desc" }],
        take: 4,
        select: {
          id: true,
          dayLabelSnapshot: true,
          day: { select: { label: true, name: true } },
          startedAt: true,
          durationSeconds: true,
          exercises: {
            orderBy: { orderIndex: "asc" },
            select: {
              muscleGroupSnapshot: true,
              _count: { select: { sets: { where: { completed: true } } } },
            },
          },
        },
      }),
      // Mesma série do módulo de evolução (exercício mais acompanhado, carga máxima por sessão).
      getStudentEvolution({ studentId, periodDays: 90 }),
    ]);

  const evolutionSeries = evolution.selectedSeries;
  const evolutionComparable =
    evolutionSeries !== null &&
    evolutionSeries.points.length >= 2 &&
    evolutionSeries.points.every((pt) => pt.maxLoadKg > 0);

  const primaryPlan = activePlans[0] ?? null;

  // Identifica o próximo dia de treino comparando com o último dia finalizado desta ficha
  let suggestedDay = primaryPlan?.days[0] ?? null;
  if (primaryPlan && primaryPlan.days.length > 0 && recentSessions.length > 0) {
    const lastPlanSession = recentSessions.find((s) => s.planId === primaryPlan.id);
    if (lastPlanSession?.dayId) {
      const idx = primaryPlan.days.findIndex((d) => d.id === lastPlanSession.dayId);
      if (idx !== -1) {
        suggestedDay = primaryPlan.days[(idx + 1) % primaryPlan.days.length] ?? suggestedDay;
      }
    }
  }

  return {
    student: {
      id: student.id,
      name: student.user.name,
      email: student.user.email,
      goal: student.goal,
    },
    ...(await loadHomeFase2Summaries(student.id, student.userId)),
    trainerName:
      activeLink?.trainer.user.name ??
      primaryPlan?.trainer.user.name ??
      "Personal Trainer",
    activePlan: primaryPlan
      ? {
          id: primaryPlan.id,
          name: primaryPlan.name,
          goal: primaryPlan.goal,
          version: primaryPlan.version,
          validUntil: primaryPlan.endsAt,
          days: primaryPlan.days.map((d) => ({
            id: d.id,
            label: d.label,
            name: d.name,
            exerciseCount: d._count.exercises,
          })),
        }
      : null,
    suggestedDay: suggestedDay
      ? {
          id: suggestedDay.id,
          label: suggestedDay.label,
          name: suggestedDay.name,
          exerciseCount: suggestedDay._count.exercises,
          planId: primaryPlan!.id,
          planName: primaryPlan!.name,
        }
      : null,
    inProgressSession: inProgressSession
      ? {
          id: inProgressSession.id,
          dayId: inProgressSession.dayId,
          planId: inProgressSession.planId,
          planName:
            inProgressSession.planNameSnapshot ??
            inProgressSession.plan?.name ??
            "Ficha Atual",
          dayLabel:
            inProgressSession.dayLabelSnapshot ??
            (inProgressSession.day
              ? `${inProgressSession.day.label} — ${inProgressSession.day.name}`
              : "Treino em andamento"),
          status: inProgressSession.status,
          startedAt: inProgressSession.startedAt,
          completedSets: inProgressSession.exercises.reduce(
            (sum, ex) => sum + ex.sets.length,
            0,
          ),
          prescribedSets: inProgressSession.exercises.reduce(
            (sum, ex) => sum + ex.prescribedSets,
            0,
          ),
        }
      : null,
    timeZone: normalizeTimezone(student.timezone),
    pendingAutoCloseReview,
    // Treinos concluídos e atividades livres (Treinos → Atividades) juntos, do mais novo ao mais antigo
    recentCompleted: [
      ...recentCompleted.map((s) => {
        const muscleGroups: string[] = [];
        for (const ex of s.exercises) {
          if (ex.muscleGroupSnapshot && !muscleGroups.includes(ex.muscleGroupSnapshot)) {
            muscleGroups.push(ex.muscleGroupSnapshot);
          }
        }
        return {
          kind: "WORKOUT" as const,
          id: s.id,
          href: `/app/historico/${s.id}?from=${encodeURIComponent("/app")}`,
          dayLabel:
            s.dayLabelSnapshot ?? (s.day ? `${s.day.label} — ${s.day.name}` : "Treino"),
          startedAt: s.startedAt,
          durationSeconds: s.durationSeconds ?? 0,
          completedSets: s.exercises.reduce((sum, ex) => sum + ex._count.sets, 0),
          muscleGroups,
          detail: null as string | null,
        };
      }),
      ...recentActivities.map((a) => ({
        kind: "ACTIVITY" as const,
        id: a.id,
        href: `/app/atividades/${a.id}`,
        dayLabel: a.title || modalityLabel(a.modality),
        startedAt: a.startedAt,
        durationSeconds: a.durationSeconds ?? 0,
        completedSets: 0,
        muscleGroups: [] as string[],
        detail:
          [
            a.distanceM ? formatActivityDistance(a.distanceM) : null,
            a.calories != null ? formatCalories(a.calories) : null,
          ]
            .filter(Boolean)
            .join(" · ") || null,
      })),
    ]
      .sort((x, y) => y.startedAt.getTime() - x.startedAt.getTime())
      .slice(0, 4),
    evolutionPreview:
      evolutionSeries && evolutionComparable
        ? {
            exerciseKey: evolutionSeries.exerciseKey,
            exerciseName: evolutionSeries.exerciseName,
            equipment: evolutionSeries.equipment,
            points: evolutionSeries.points
              .slice(-6)
              .map((pt) => ({ date: pt.date, maxLoadKg: pt.maxLoadKg })),
          }
        : null,
    recentSessions: recentSessions.map((s) => ({
      id: s.id,
      planName: s.planNameSnapshot ?? s.plan?.name ?? "Treino",
      dayLabel:
        s.dayLabelSnapshot ??
        (s.day ? `${s.day.label} — ${s.day.name}` : "Sessão"),
      status: s.status,
      startedAt: s.startedAt,
      finishedAt: s.finishedAt,
      durationSeconds: s.durationSeconds ?? 0,
      totalVolumeKg: s.totalVolumeKg ?? 0,
      completedSets: s.exercises.reduce((sum, ex) => sum + ex.sets.length, 0),
      difficultyRating: s.feedback?.difficultyRating ?? null,
    })),
  };
}

// ─── Fichas do Aluno ─────────────────────────────────────────────

export async function getStudentPlansData(studentId: string) {
  await autoCloseStaleSessions(studentId);
  const [plans, activeSessions] = await Promise.all([
    db.workoutPlan.findMany({
      where: { studentId, status: "PUBLISHED" },
      orderBy: [{ isActive: "desc" }, { publishedAt: "desc" }],
      include: {
        trainer: { include: { user: { select: { name: true } } } },
        days: {
          orderBy: { orderIndex: "asc" },
          include: {
            exercises: {
              orderBy: { orderIndex: "asc" },
              include: {
                exercise: {
                  include: {
                    primaryMuscle: true,
                    equipment: true,
                    media: {
                      where: { isDistributable: true, reviewStatus: "APPROVED" },
                      orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
                      take: 1,
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
    db.workoutSession.findMany({
      where: {
        studentId,
        status: { in: ["IN_PROGRESS", "PAUSED"] },
      },
      orderBy: { startedAt: "desc" },
    }),
  ]);

  return {
    plans: plans.map((p) => ({
      id: p.id,
      name: p.name,
      goal: p.goal,
      version: p.version,
      isActive: p.isActive,
      publishedAt: p.publishedAt,
      validUntil: p.endsAt,
      trainerName: p.trainer.user.name,
      days: p.days.map((d) => ({
        id: d.id,
        label: d.label,
        name: d.name,
        notes: d.notes,
        activeSessionId:
          activeSessions.find((s) => s.dayId === d.id)?.id ?? null,
        exercises: d.exercises.map((ex) => ({
          id: ex.id,
          exerciseId: ex.exerciseId,
          name: ex.exercise.namePt,
          englishName: ex.exercise.nameEn,
          muscleGroup: ex.exercise.primaryMuscle.namePt,
          equipment: ex.exercise.equipment.namePt,
          sets: ex.sets,
          repsRange: ex.repsRange,
          targetLoadKg: ex.targetLoadKg,
          restSeconds: ex.restSeconds,
          notes: ex.notes,
          instructions:
            ex.exercise.instructionStepsPt.length > 0
              ? ex.exercise.instructionStepsPt
              : ex.exercise.instructions
                ? [ex.exercise.instructions]
                : [],
          hasAuthorizedMedia: ex.exercise.media.length > 0,
          mediaUrl: ex.exercise.media[0]?.url ?? null,
        })),
      })),
    })),
  };
}

// ─── Iniciar ou Retomar Sessão ───────────────────────────────────

export async function startOrResumeStudentSession(params: {
  studentId: string;
  actorUserId: string;
  dayId: string;
  clientSessionUuid?: string;
  forceNew?: boolean;
  ipAddress?: string | null;
}) {
  // Não retoma treino de um dia anterior: encerra antes e começa sessão nova
  await autoCloseStaleSessions(params.studentId);
  // Se o cliente enviou UUID idempotente, retorna a sessão já criada
  if (params.clientSessionUuid) {
    const existingByUuid = await db.workoutSession.findUnique({
      where: { clientSessionUuid: params.clientSessionUuid },
    });
    if (existingByUuid) {
      if (existingByUuid.studentId !== params.studentId) {
        throw new HttpError(403, "FORBIDDEN_SESSION", "Sessão pertence a outro aluno.");
      }
      const full = await fetchFullSession(existingByUuid.id);
      return { session: full, executionState: mapSessionToExecutionState(full), resumed: true };
    }
  }

  const day = await db.workoutDay.findUnique({
    where: { id: params.dayId },
    include: {
      plan: true,
      exercises: {
        orderBy: { orderIndex: "asc" },
        include: {
          exercise: {
            include: {
              primaryMuscle: true,
              equipment: true,
            },
          },
        },
      },
    },
  });

  if (!day || day.plan.studentId !== params.studentId) {
    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: day?.plan.trainerId ?? null,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "WorkoutDay",
      entityId: params.dayId,
      metadata: { reason: "Tentativa de iniciar divisão de treino de outro aluno." },
      ipAddress: params.ipAddress ?? null,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_WORKOUT_DAY",
      "Você não tem permissão para iniciar esta ficha.",
    );
  }

  if (day.plan.status !== "PUBLISHED") {
    throw new HttpError(
      400,
      "PLAN_NOT_PUBLISHED",
      "Esta ficha ainda está em rascunho e não foi publicada pelo personal.",
    );
  }

  // Retoma sessão aberta existente deste dia, se houver e não foi forçada nova sessão
  if (!params.forceNew) {
    const openSession = await db.workoutSession.findFirst({
      where: {
        studentId: params.studentId,
        dayId: day.id,
        status: { in: ["IN_PROGRESS", "PAUSED"] },
      },
      orderBy: { startedAt: "desc" },
    });
    if (openSession) {
      const full = await fetchFullSession(openSession.id);
      return {
        session: full,
        executionState: mapSessionToExecutionState(full),
        resumed: true,
      };
    }
  }

  // Quem participa do módulo Força responde "como você está hoje?" antes de começar.
  const sessionMode = await resolveTrainingMode(params.studentId);
  const isShort = sessionMode === "SHORT";
  if (isShort) {
    day.exercises = day.exercises
      .slice(0, SHORT_WORKOUT.exercises)
      .map((e) => ({ ...e, sets: Math.min(e.sets, SHORT_WORKOUT.sets) }));
  }

  // Busca última carga realizada para cada exerciseId deste aluno (apenas histórico real)
  const exerciseIds = day.exercises.map((e) => e.exerciseId);
  const previousExerciseSessions = await db.exerciseSession.findMany({
    where: {
      exerciseId: { in: exerciseIds },
      session: {
        studentId: params.studentId,
        status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] },
      },
      sets: { some: { completed: true } },
    },
    orderBy: { session: { startedAt: "desc" } },
    include: {
      sets: {
        where: { completed: true },
        orderBy: { setNumber: "desc" },
        take: 1,
      },
    },
  });

  const lastLoadMap = new Map<string, number>();
  const lastLoadContextByExId = new Map<
    string,
    { setNumber: number; reps: number; date: string }
  >();
  for (const prev of previousExerciseSessions) {
    if (prev.exerciseId && !lastLoadMap.has(prev.exerciseId) && prev.sets[0]) {
      lastLoadMap.set(prev.exerciseId, prev.sets[0].loadKg);
      lastLoadContextByExId.set(prev.exerciseId, {
        setNumber: prev.sets[0].setNumber,
        reps: prev.sets[0].reps,
        date: (prev.sets[0].completedAt ?? new Date()).toISOString().slice(0, 10),
      });
    }
  }

  if (isShort) {
    for (const e of day.exercises) {
      e.targetLoadKg = shortenLoad(lastLoadMap.get(e.exerciseId) ?? e.targetLoadKg);
    }
    // Sem "última carga", a tela sugere direto a carga reduzida.
    lastLoadMap.clear();
    lastLoadContextByExId.clear();
  }

  const altIds = Array.from(
    new Set(day.exercises.flatMap((e) => e.alternativeExerciseIds ?? [])),
  );
  const altExercises =
    altIds.length > 0
      ? await db.exercise.findMany({
          where: { id: { in: altIds } },
          include: {
            primaryMuscle: true,
            equipment: true,
            media: {
              where: { isDistributable: true, reviewStatus: "APPROVED" },
              orderBy: { isPrimary: "desc" },
              take: 1,
            },
          },
        })
      : [];
  const altMap = new Map<string, PrescribedAlternativeDTO>();
  for (const alt of altExercises) {
    altMap.set(alt.id, {
      exerciseId: alt.id,
      name: alt.namePt,
      muscleGroup: alt.primaryMuscle.namePt,
      equipment: alt.equipment.namePt,
      instructions:
        alt.instructionStepsPt.length > 0
          ? alt.instructionStepsPt
          : alt.instructions
            ? [alt.instructions]
            : [],
      mediaUrl: alt.media[0]?.url ?? null,
    });
  }

  const profile = await db.studentProfile.findUniqueOrThrow({where:{id:params.studentId},select:{activeGymId:true,primaryGymId:true,travelModeActive:true,travelEnvironmentType:true}});
  const gymId = profile.activeGymId ?? (profile.travelModeActive ? null : profile.primaryGymId);
  const travelEnvironmentMatches = !profile.travelModeActive || Boolean(
    gymId && profile.travelEnvironmentType && await db.gymFacility.findFirst({
      where:{id:gymId,environmentType:profile.travelEnvironmentType,studentLinks:{some:{studentId:params.studentId}}},
      select:{id:true},
    })
  );
  const sessionExerciseIds = day.exercises.map(()=>crypto.randomUUID());
  const alternatives = await Promise.all(day.exercises.map(async item=>{
    if (!item.allowSubstitution || item.trainingMethod!=="TRADITIONAL" || !item.alternativeExerciseIds.length ||
        !travelEnvironmentMatches) return [];
    const configs = alternative.array().safeParse(item.alternativeConfigsJson);
    if (!configs.success) return [];
    const matches = await getSubstitutionsForExercise({
      sourceExerciseId:item.exerciseId,trainerId:day.plan.trainerId,studentId:params.studentId,
      gymId,blockedAlternativeIds:item.blockedAlternativeIds,prescriptionUpdatedAt:day.plan.updatedAt,
      prescribedConfigs:configs.data.filter(a=>item.alternativeExerciseIds.includes(a.exerciseId)),
    });
    return matches.flatMap(m=>{
      const details = altMap.get(m.candidateExerciseId);
      if (m.level!=="AUTHORIZED_DIRECT" || !m.prescribedConfig || !details) return [];
      return [{...details,...m.prescribedConfig,lastLoadKg:m.lastLoadKg,authorizationType:"TRAINER_PRESCRIBED"}];
    });
  }));
  const lastLoadContextBySessionExerciseId: Record<
    string,
    { setNumber: number; reps: number; date: string }
  > = {};
  day.exercises.forEach((item, index) => {
    const ctx = lastLoadContextByExId.get(item.exerciseId);
    if (ctx) {
      lastLoadContextBySessionExerciseId[sessionExerciseIds[index]] = ctx;
    }
  });

  const snapshot = {
    gymId,
    planId: day.plan.id,
    planName: day.plan.name,
    planVersion: day.plan.version,
    dayId: day.id,
    dayLabel: day.label,
    dayName: day.name,
    hybridCardio: day.cardioConfigJson ?? null,
    deferredExerciseIds: [] as string[],
    lastLoadContextBySessionExerciseId,
    capturedAt: new Date().toISOString(),
    exercises: day.exercises.map((item,index) => ({
      sessionExerciseId: sessionExerciseIds[index],
      workoutExerciseId: item.id,
      exerciseId: item.exerciseId,
      namePt: item.exercise.namePt,
      muscleGroup: item.exercise.primaryMuscle.namePt,
      equipment: item.exercise.equipment.namePt,
      orderIndex: item.orderIndex,
      sets: item.sets,
      repsRange: item.repsRange,
      targetLoadKg: item.targetLoadKg,
      restSeconds: item.restSeconds,
      notes: item.notes,
      instructionStepsPt: item.exercise.instructionStepsPt,
      alternatives: alternatives[index],
    })),
  };

  const created = await db.workoutSession.create({
    data: {
      trainerId: day.plan.trainerId,
      studentId: params.studentId,
      planId: day.plan.id,
      dayId: day.id,
      planVersion: day.plan.version,
      planNameSnapshot: day.plan.name,
      dayLabelSnapshot: `${day.label} — ${day.name}${isShort ? " (treino curto)" : ""}`,
      sessionMode,
      prescriptionSnapshot: snapshot as unknown as Prisma.InputJsonValue,
      status: "IN_PROGRESS",
      machineState: "SET_IN_PROGRESS",
      currentExerciseIndex: 0,
      clientSessionUuid: params.clientSessionUuid ?? null,
      lastSyncedAt: new Date(),
      exercises: {
        create: day.exercises.map((item,index) => ({
          id: sessionExerciseIds[index],
          exerciseId: item.exerciseId,
          exerciseNameSnapshot: item.exercise.namePt,
          muscleGroupSnapshot: item.exercise.primaryMuscle.namePt,
          equipmentSnapshot: item.exercise.equipment.namePt,
          orderIndex: item.orderIndex,
          prescribedSets: item.sets * (["DROP_SET","REST_PAUSE"].includes(item.trainingMethod)
            ? 1+(alternativeStageCount(item.methodConfigJson)) : 1),
          prescribedReps: item.repsRange,
          prescribedTargetLoadKg: item.targetLoadKg,
          lastLoadKgSnapshot: lastLoadMap.get(item.exerciseId) ?? null,
          prescribedRestSeconds: item.restSeconds,
          instructionsSnapshot: (
            item.exercise.instructionStepsPt.length > 0
              ? item.exercise.instructionStepsPt
              : item.exercise.instructions
                ? [item.exercise.instructions]
                : []
          ) as Prisma.InputJsonValue,
          notesSnapshot: item.notes,
          trainingMethodSnapshot: item.trainingMethod,
          blockIdSnapshot: item.blockId,
          blockOrderLocked: item.blockOrderLocked,
          allowReorder: item.allowReorder,
          methodConfigSnapshot: (item.methodConfigJson ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
          status: "PENDING",
          notes: item.notes,
        })),
      },
    },
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: day.plan.trainerId,
    action: "WORKOUT_SESSION_STARTED",
    entityType: "WorkoutSession",
    entityId: created.id,
    metadata: {
      dayId: day.id,
      planId: day.plan.id,
      planVersion: day.plan.version,
    },
    ipAddress: params.ipAddress ?? null,
  });

  const full = await fetchFullSession(created.id);
  return {
    session: full,
    executionState: mapSessionToExecutionState(full),
    resumed: false,
  };
}

export async function getStudentExecutionSession(params: {
  studentId: string;
  sessionId: string;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  await assertStudentOwnsSession(
    params.studentId,
    params.sessionId,
    params.actorUserId,
    params.ipAddress,
  );
  await autoCloseStaleSessions(params.studentId);
  const full = await fetchFullSession(params.sessionId);
  const executionState = mapSessionToExecutionState(full);
  const summary = buildExecutionSummary(executionState);
  return { session: full, executionState, summary };
}

// ─── Motor de Execução no Servidor (Idempotente + Conflito Seguro) ────────

export async function applyServerExecutionBatch(params: {
  studentId: string;
  sessionId: string;
  actorUserId: string;
  commands: ExecutionCommand[];
  ipAddress?: string | null;
}) {
  await assertStudentOwnsSession(
    params.studentId,
    params.sessionId,
    params.actorUserId,
    params.ipAddress,
  );

  await autoCloseStaleSessions(params.studentId);
  const existing = await fetchFullSession(params.sessionId);
  if (existing.autoClosedAt) {
    // Treino encerrado automaticamente: comandos atrasados não reabrem a sessão
    const executionState = mapSessionToExecutionState(existing);
    const rejectedClosed = params.commands.map((c) => ({
      clientMutationId: c.clientMutationId,
      reason: "Treino encerrado automaticamente após 23:59:59.",
    }));
    return {
      executionState,
      summary: buildExecutionSummary(executionState),
      processedIds: [] as string[],
      rejectedIds: rejectedClosed.map((r) => r.clientMutationId),
      rejected: rejectedClosed,
    };
  }
  let state = mapSessionToExecutionState(existing);

  const processedIds: string[] = [];
  const rejected: Array<{ clientMutationId: string; reason: string }> = [];
  const serverNowMs = Date.now();
  const maxSkewMs = 7 * 24 * 60 * 60 * 1000;

  for (const cmd of params.commands) {
    const rawNow = typeof cmd.nowMs === "number" ? cmd.nowMs : serverNowMs;
    const boundedNowMs =
      Math.abs(serverNowMs - rawNow) <= maxSkewMs ? rawNow : serverNowMs;

    const res = applyExecutionCommand(state, { ...cmd, nowMs: boundedNowMs });
    state = res.state;
    if (res.applied) {
      processedIds.push(cmd.clientMutationId);
    } else if (
      state.processedMutationIds.includes(cmd.clientMutationId) ||
      res.reason?.includes("já processada")
    ) {
      // Idempotência: cliente pode remover da fila local
      processedIds.push(cmd.clientMutationId);
    } else {
      rejected.push({
        clientMutationId: cmd.clientMutationId,
        reason: res.reason ?? "Comando recusado.",
      });
    }
  }

  const summary = buildExecutionSummary(state);

  let dbStatus: SessionStatus = "IN_PROGRESS";
  if (state.machineState === "COMPLETED") dbStatus = "COMPLETED";
  else if (state.machineState === "PARTIALLY_COMPLETED") dbStatus = "PARTIALLY_COMPLETED";
  else if (state.machineState === "PAUSED") dbStatus = "PAUSED";

  const baseSnapshot =
    existing.prescriptionSnapshot &&
    typeof existing.prescriptionSnapshot === "object" &&
    !Array.isArray(existing.prescriptionSnapshot)
      ? (existing.prescriptionSnapshot as Record<string, unknown>)
      : {};
  const deferredExerciseIds = state.exercises
    .filter(
      (ex) =>
        ex.deferred &&
        ex.status !== "COMPLETED" &&
        ex.status !== "PARTIAL" &&
        ex.status !== "SKIPPED",
    )
    .map((ex) => ex.id);

  await db.$transaction(async (tx) => {
    await tx.workoutSession.update({
      where: { id: state.sessionId, lastSyncedAt: existing.lastSyncedAt },
      data: {
        status: dbStatus,
        machineState: state.machineState,
        currentExerciseIndex: state.currentExerciseIndex,
        prescriptionSnapshot: {
          ...baseSnapshot,
          deferredExerciseIds,
        } as unknown as Prisma.InputJsonValue,
        restStateJson: state.rest
          ? (state.rest as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        pausedAt: state.pausedAtMs ? new Date(state.pausedAtMs) : null,
        finishedAt: state.finishedAtMs ? new Date(state.finishedAtMs) : null,
        durationSeconds:
          state.machineState === "COMPLETED" ||
          state.machineState === "PARTIALLY_COMPLETED"
            ? summary.durationSeconds
            : null,
        totalVolumeKg: summary.totalVolumeKg,
        notes: state.notes,
        lastSyncedAt: new Date(),
      },
    });

    for (const ex of state.exercises) {
      await tx.exerciseSession.update({
        where: { id: ex.id },
        data: {
          orderIndex: ex.orderIndex,
          exerciseId: ex.exerciseId,
          exerciseNameSnapshot: ex.name,
          muscleGroupSnapshot: ex.muscleGroup,
          equipmentSnapshot: ex.equipment,
          prescribedSets: ex.prescribedSets,
          prescribedReps: ex.prescribedReps,
          prescribedRestSeconds: ex.prescribedRestSeconds,
          prescribedTargetLoadKg: ex.prescribedTargetLoadKg,
          lastLoadKgSnapshot: ex.lastLoadKg,
          instructionsSnapshot: ex.instructions,
          notesSnapshot: ex.trainerNotes,
          notes: ex.trainerNotes,
          trainingMethodSnapshot: ex.trainingMethod ?? "TRADITIONAL",
          substitutedFromExerciseId: ex.substitutedFromExerciseId ?? null,
          substitutionReason: ex.substitutionReason ?? null,
          substitutionAuthType: ex.substitutionAuthType ?? null,
          status: ex.status,
          skippedReason: ex.skippedReason,
          completedAt: ex.completedAt ? new Date(ex.completedAt) : null,
        },
      });

      if (ex.substitutedFromExerciseId && ex.exerciseId) {
        const where = {sessionId:state.sessionId,exerciseSessionId:ex.id,studentId:params.studentId};
        const summary = {
          setsCompleted:ex.sets.length,
          repsSummary:ex.sets.map(set=>set.reps+" × "+set.loadKg+" kg").join(", "),
          loadUsedKg:ex.sets.at(-1)?.loadKg ?? null,
        };
        const result = await tx.exerciseSubstitutionLog.updateMany({where,data:summary});
        if (!result.count) await tx.exerciseSubstitutionLog.create({data:{
          ...where,...summary,trainerId:existing.trainerId,originalExerciseId:ex.substitutedFromExerciseId,
          executedExerciseId:ex.exerciseId,originalName:existing.exercises.find(e=>e.id===ex.id)!.exerciseNameSnapshot,
          executedName:ex.name,reason:ex.substitutionReason ?? "Aparelho ocupado",
          authorizationType:ex.substitutionAuthType ?? "TRAINER_PRESCRIBED",
        }});
      }
      // Upsert estável preservando SetLog.id quando a série já existe
      const existingSets = await tx.setLog.findMany({
        where: { exerciseSessionId: ex.id },
      });
      const existingByNumber = new Map(existingSets.map((s) => [s.setNumber, s]));
      const existingByMutation = new Map(
        existingSets
          .filter((s) => Boolean(s.clientMutationId))
          .map((s) => [s.clientMutationId as string, s]),
      );
      const keepIds = new Set<string>();

      for (const st of ex.sets) {
        const match =
          existingByMutation.get(st.clientMutationId) ??
          existingByNumber.get(st.setNumber);
        if (match) {
          keepIds.add(match.id);
          await tx.setLog.update({
            where: { id: match.id },
            data: {
              setNumber: st.setNumber,
              reps: st.reps,
              loadKg: st.loadKg,
              rir: st.rir ?? null,
              subSetIndex: st.subSetIndex ?? 0,
              stageLabel: st.stageLabel ?? null,
              durationSeconds: st.durationSeconds ?? null,
              completed: true,
              restUsedSeconds: st.restUsedSeconds ?? null,
              notes: st.notes ?? null,
              completedAt: new Date(st.completedAt),
            },
          });
        } else {
          const createdSet = await tx.setLog.create({
            data: {
              exerciseSessionId: ex.id,
              setNumber: st.setNumber,
              reps: st.reps,
              loadKg: st.loadKg,
              rir: st.rir ?? null,
              subSetIndex: st.subSetIndex ?? 0,
              stageLabel: st.stageLabel ?? null,
              durationSeconds: st.durationSeconds ?? null,
              completed: true,
              restUsedSeconds: st.restUsedSeconds ?? null,
              notes: st.notes ?? null,
              clientMutationId: st.clientMutationId,
              completedAt: new Date(st.completedAt),
            },
          });
          keepIds.add(createdSet.id);
        }
      }

      const toDeleteIds = existingSets
        .filter((s) => !keepIds.has(s.id))
        .map((s) => s.id);
      if (toDeleteIds.length > 0) {
        await tx.setLog.deleteMany({
          where: { id: { in: toDeleteIds } },
        });
      }
    }
  });

  if (
    state.machineState === "COMPLETED" ||
    state.machineState === "PARTIALLY_COMPLETED"
  ) {
    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: existing.trainerId,
      action:
        state.machineState === "COMPLETED"
          ? "WORKOUT_SESSION_COMPLETED"
          : "WORKOUT_SESSION_PARTIAL_COMPLETED",
      entityType: "WorkoutSession",
      entityId: existing.id,
      metadata: {
        durationSeconds: summary.durationSeconds,
        totalVolumeKg: summary.totalVolumeKg,
        completedExercises: summary.completedExercises,
        skippedExercises: summary.skippedExercises,
      },
      ipAddress: params.ipAddress ?? null,
    });

    try {
      const [trainer, student] = await Promise.all([
        db.trainerProfile.findUnique({
          where: { id: existing.trainerId },
          select: { userId: true },
        }),
        db.studentProfile.findUnique({
          where: { id: params.studentId },
          select: { user: { select: { name: true } } },
        }),
      ]);
      if (trainer) {
        const studentName = student?.user.name ?? "Aluno";
        await createNotification({
          userId: trainer.userId,
          trainerId: existing.trainerId,
          type: "WORKOUT_COMPLETED",
          title: `Treino finalizado: ${studentName}`,
          body: `${studentName} concluiu "${state.dayLabel}" (${summary.completedExercises}/${summary.totalExercises} exercícios · ${Math.round(summary.totalVolumeKg)} kg).`,
          linkUrl: `/personal/alunos/${params.studentId}`,
          dedupeKey: `workout-done:${existing.id}`,
        });
      }
    } catch (notifyErr) {
      console.warn("[NOTIFY_WORKOUT_COMPLETED_WARNING]", notifyErr);
    }
    try {
      const { evaluateStudentGamification } = await import(
        "@/modules/gamification/service"
      );
      await evaluateStudentGamification(params.studentId, { notify: true });
    } catch (gamErr) {
      console.warn("[GAMIFICATION_WORKOUT_WARNING]", gamErr);
    }
  }

  const updated = await fetchFullSession(params.sessionId);
  const updatedState = mapSessionToExecutionState(updated);

  return {
    executionState: updatedState,
    summary: buildExecutionSummary(updatedState),
    processedIds,
    rejectedIds: rejected.map((r) => r.clientMutationId),
    rejected,
  };
}

// ─── Feedback pós-treino ─────────────────────────────────────────

const DIFFICULTY_MAP: Record<
  DifficultyRating,
  { effort: number; mood: string; label: string }
> = {
  TOO_EASY: { effort: 3, mood: "Muito fácil", label: "Muito fácil" },
  ADEQUATE: { effort: 6, mood: "Adequado", label: "Adequado" },
  TOO_HARD: { effort: 9, mood: "Muito difícil", label: "Muito difícil" },
};

export async function saveStudentWorkoutFeedback(params: {
  studentId: string;
  sessionId: string;
  actorUserId: string;
  difficultyRating: DifficultyRating;
  painReported?: boolean;
  comment?: string | null;
  ipAddress?: string | null;
}) {
  const owned = await assertStudentOwnsSession(
    params.studentId,
    params.sessionId,
    params.actorUserId,
    params.ipAddress,
  );

  const mapped = DIFFICULTY_MAP[params.difficultyRating];

  const feedback = await db.workoutFeedback.upsert({
    where: { sessionId: owned.id },
    create: {
      sessionId: owned.id,
      trainerId: owned.trainerId,
      studentId: owned.studentId,
      difficultyRating: params.difficultyRating,
      perceivedEffort: mapped.effort,
      mood: mapped.mood,
      painReported: Boolean(params.painReported),
      comment: params.comment?.trim() || null,
    },
    update: {
      difficultyRating: params.difficultyRating,
      perceivedEffort: mapped.effort,
      mood: mapped.mood,
      painReported: Boolean(params.painReported),
      comment: params.comment?.trim() || null,
    },
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: owned.trainerId,
    action: "WORKOUT_FEEDBACK_SUBMITTED",
    entityType: "WorkoutFeedback",
    entityId: feedback.id,
    metadata: {
      sessionId: owned.id,
      difficultyRating: params.difficultyRating,
      painReported: Boolean(params.painReported),
    },
    ipAddress: params.ipAddress ?? null,
  });

  try {
    const [trainer, student] = await Promise.all([
      db.trainerProfile.findUnique({
        where: { id: owned.trainerId },
        select: { userId: true },
      }),
      db.studentProfile.findUnique({
        where: { id: owned.studentId },
        select: { user: { select: { name: true } } },
      }),
    ]);
    if (trainer) {
      const studentName = student?.user.name ?? "Aluno";
      await createNotification({
        userId: trainer.userId,
        trainerId: owned.trainerId,
        type: "FEEDBACK_RECEIVED",
        title: `Novo feedback: ${studentName}`,
        body: `${studentName} avaliou o treino como "${mapped.label}"${params.painReported ? " (dor relatada)" : ""}.`,
        linkUrl: `/personal/alunos/${owned.studentId}`,
        dedupeKey: `feedback:${feedback.id}`,
      });
    }
  } catch (notifyErr) {
    console.warn("[NOTIFY_FEEDBACK_WARNING]", notifyErr);
  }

  return feedback;
}

// ─── Histórico Real do Aluno (Fase 07) ───────────────────────────

export async function getStudentHistoryReport(
  studentId: string,
  filters?: ProtocolHistoryFilters,
) {
  const [studentProfile, plans, sessions] = await Promise.all([
    db.studentProfile.findUnique({
      where: { id: studentId },
      select: { timezone: true },
    }),
    db.workoutPlan.findMany({
      where: { studentId, status: { in: ["PUBLISHED", "ARCHIVED"] } },
      orderBy: [{ isActive: "desc" }, { publishedAt: "desc" }],
      include: {
        days: {
          orderBy: { orderIndex: "asc" },
          select: { id: true, label: true, name: true },
        },
      },
    }),
    db.workoutSession.findMany({
      // studentId sempre vem da sessão autenticada; o ID da sessão pedido pelo
      // cliente só restringe dentro dos registros do próprio aluno.
      where: {
        studentId,
        ...(filters?.sessionId ? { id: filters.sessionId } : {}),
        status: { in: ["COMPLETED", "PARTIALLY_COMPLETED", "IN_PROGRESS", "PAUSED"] },
      },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      include: {
        plan: { select: { id: true, name: true } },
        day: { select: { id: true, label: true, name: true, backgroundAssetId: true } },
        exercises: {
          orderBy: { orderIndex: "asc" },
          include: {
            sets: { orderBy: { setNumber: "asc" } },
          },
        },
        feedback: true,
      },
    }),
  ]);

  return buildProtocolHistoryReport({
    plans: plans.map((p) => ({
      id: p.id,
      name: p.name,
      goal: p.goal,
      version: p.version,
      status: p.status,
      isActive: p.isActive,
      startsAt: p.startsAt,
      publishedAt: p.publishedAt,
      endsAt: p.endsAt,
      days: p.days,
    })),
    sessions: sessions.map((s) => ({
      id: s.id,
      dayId: s.dayId,
      backgroundAssetId: s.day?.backgroundAssetId ?? null,
      planId: s.planId,
      planName: s.planNameSnapshot ?? s.plan?.name ?? "Ficha de Treino",
      planVersion: s.planVersion,
      dayLabel:
        s.dayLabelSnapshot ??
        (s.day ? `${s.day.label} — ${s.day.name}` : "Treino"),
      status: s.status,
      startedAt: s.startedAt,
      finishedAt: s.finishedAt,
      durationSeconds: s.durationSeconds ?? 0,
      totalVolumeKg: s.totalVolumeKg ?? 0,
      feedback: s.feedback
        ? {
            difficultyRating: s.feedback.difficultyRating,
            mood: s.feedback.mood,
            comment: s.feedback.comment,
            painReported: s.feedback.painReported,
          }
        : null,
      exercises: s.exercises.map((ex) => ({
        id: ex.id,
        exerciseId: ex.exerciseId,
        name: ex.exerciseNameSnapshot,
        muscleGroup: ex.muscleGroupSnapshot,
        equipment: ex.equipmentSnapshot,
        status: ex.status,
        prescribedSets: ex.prescribedSets,
        prescribedReps: ex.prescribedReps,
        prescribedTargetLoadKg: ex.prescribedTargetLoadKg,
        skippedReason: ex.skippedReason,
        sets: ex.sets.map((st) => ({
          id: st.id,
          setNumber: st.setNumber,
          reps: st.reps,
          loadKg: st.loadKg,
          notes: st.notes,
          stageLabel: st.stageLabel,
          durationSeconds: st.durationSeconds,
          completed: st.completed,
          completedAt: st.completedAt,
        })),
      })),
    })),
    filters,
    timeZone: studentProfile?.timezone,
  });
}

export async function getStudentHistory(
  studentId: string,
  filters?: ProtocolHistoryFilters,
) {
  const report = await getStudentHistoryReport(studentId, filters);
  return report.sessions;
}

// ─── Evolução Real e Estrita do Aluno (Fase 07) ─────────────────

export async function getStudentEvolution(params: {
  studentId: string;
  exerciseKey?: string;
  periodDays?: number;
}) {
  const periodDays = params.periodDays ?? 90;
  const since =
    periodDays > 0 ? new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000) : null;

  const sessions = await db.workoutSession.findMany({
    where: {
      studentId: params.studentId,
      status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] },
      ...(since ? { startedAt: { gte: since } } : {}),
    },
    orderBy: { startedAt: "asc" },
    include: {
      exercises: {
        orderBy: { orderIndex: "asc" },
        include: {
          sets: {
            where: { completed: true },
            orderBy: { setNumber: "asc" },
          },
        },
      },
    },
  });

  // Agrupa estritamente por exerciseId + equipamento para nunca comparar unidades ou aparelhos incompatíveis
  const exerciseSeriesMap = new Map<
    string,
    {
      exerciseKey: string;
      exerciseId: string | null;
      exerciseName: string;
      equipment: string;
      muscleGroup: string;
      unit: "kg";
      points: Array<{
        sessionId: string;
        date: string;
        maxLoadKg: number;
        totalReps: number;
        avgReps: number;
        volumeKg: number;
        setsCount: number;
      }>;
    }
  >();

  // Frequência semanal ISO (segunda a domingo)
  const weeklyFrequencyMap = new Map<string, { weekLabel: string; count: number }>();

  let completedWorkouts = 0;
  let partialWorkouts = 0;
  let totalSetsCompleted = 0;
  let totalVolumeKg = 0;

  for (const sess of sessions) {
    if (sess.status === "COMPLETED") completedWorkouts += 1;
    else if (sess.status === "PARTIALLY_COMPLETED") partialWorkouts += 1;

    const dt = sess.finishedAt ?? sess.startedAt;
    const dateStr = dt.toISOString().slice(0, 10);

    // Calcula início da semana (segunda-feira) para agrupamento real de frequência
    const weekStart = new Date(dt);
    const dayOfWeek = weekStart.getUTCDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    weekStart.setUTCDate(weekStart.getUTCDate() + diffToMonday);
    const weekKey = weekStart.toISOString().slice(0, 10);
    const weekLabel = `${weekKey.slice(8, 10)}/${weekKey.slice(5, 7)}`;
    const weekEntry = weeklyFrequencyMap.get(weekKey) ?? { weekLabel, count: 0 };
    weekEntry.count += 1;
    weeklyFrequencyMap.set(weekKey, weekEntry);

    for (const ex of sess.exercises) {
      if (ex.status === "SKIPPED" || ex.sets.length === 0) continue;

      const maxLoadKg = Math.max(...ex.sets.map((s) => s.loadKg));
      const totalReps = ex.sets.reduce((acc, s) => acc + s.reps, 0);
      const avgReps = Number((totalReps / ex.sets.length).toFixed(1));
      const volumeKg = Number(
        ex.sets.reduce((acc, s) => acc + s.loadKg * s.reps, 0).toFixed(2),
      );

      totalSetsCompleted += ex.sets.length;
      totalVolumeKg += volumeKg;

      const key = `${ex.exerciseId ?? ex.exerciseNameSnapshot}::${ex.equipmentSnapshot}`;
      const existing = exerciseSeriesMap.get(key) ?? {
        exerciseKey: key,
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseNameSnapshot,
        equipment: ex.equipmentSnapshot,
        muscleGroup: ex.muscleGroupSnapshot,
        unit: "kg",
        points: [],
      };
      existing.points.push({
        sessionId: sess.id,
        date: dateStr,
        maxLoadKg,
        totalReps,
        avgReps,
        volumeKg,
        setsCount: ex.sets.length,
      });
      exerciseSeriesMap.set(key, existing);
    }
  }

  const trackedExercises = Array.from(exerciseSeriesMap.values()).sort(
    (a, b) => b.points.length - a.points.length,
  );

  const selected =
    (params.exerciseKey
      ? trackedExercises.find((e) => e.exerciseKey === params.exerciseKey)
      : trackedExercises[0]) ?? null;

  return {
    periodDays,
    summary: {
      totalCompletedAndPartial: completedWorkouts + partialWorkouts,
      completedWorkouts,
      partialWorkouts,
      totalSetsCompleted,
      totalVolumeKg: Number(totalVolumeKg.toFixed(2)),
    },
    weeklyFrequency: Array.from(weeklyFrequencyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([weekStart, data]) => ({
        weekStart,
        ...data,
      })),
    trackedExercises: trackedExercises.map((e) => ({
      exerciseKey: e.exerciseKey,
      exerciseName: e.exerciseName,
      equipment: e.equipment,
      muscleGroup: e.muscleGroup,
      unit: e.unit,
      sessionsCount: e.points.length,
      hasEnoughData: e.points.length >= 2,
      latestLoadKg: e.points[e.points.length - 1]?.maxLoadKg ?? null,
    })),
    selectedSeries: selected
      ? {
          ...selected,
          hasEnoughData: selected.points.length >= 2,
        }
      : null,
  };
}

// ─── Perfil do Aluno ─────────────────────────────────────────────

export async function getStudentProfileData(studentId: string) {
  const [student, activeLink, completedCount, partialCount, feedbackCount] =
    await Promise.all([
      db.studentProfile.findUniqueOrThrow({
        where: { id: studentId },
        include: { user: { select: { name: true, email: true, createdAt: true } } },
      }),
      db.trainerStudent.findFirst({
        where: { studentId, status: "ACTIVE" },
        include: {
          trainer: {
            include: { user: { select: { name: true, email: true } } },
          },
        },
      }),
      db.workoutSession.count({
        where: { studentId, status: "COMPLETED" },
      }),
      db.workoutSession.count({
        where: { studentId, status: "PARTIALLY_COMPLETED" },
      }),
      db.workoutFeedback.count({
        where: { studentId },
      }),
    ]);

  return {
    student: {
      id: student.id,
      name: student.user.name,
      email: student.user.email,
      goal: student.goal,
      notes: student.notes,
      memberSince: student.user.createdAt,
    },
    trainer: activeLink
      ? {
          name: activeLink.trainer.user.name,
          email: activeLink.trainer.user.email,
          brandName: activeLink.trainer.brandName,
          cref: activeLink.trainer.cref,
        }
      : null,
    stats: {
      completedWorkouts: completedCount,
      partialWorkouts: partialCount,
      feedbackCount,
    },
  };
}
