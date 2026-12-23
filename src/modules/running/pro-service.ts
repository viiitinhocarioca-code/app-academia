import { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  addDaysToLocalDate,
  formatLocalDate,
  getMonthDateRange,
  getWeekDateRange,
} from "@/lib/timezone";
import { createNotification } from "@/modules/notifications/service";
import {
  assertNutritionistOwnsPatient,
  assertTrainerOwnsStudent,
  HttpError,
} from "@/modules/tenant/guard";
import {
  DIFFICULTY_LEVEL_META,
  computePaceSecPerKm,
  getRunningWorkoutTypeLabel,
  type RunningAlertDTO,
  type RunningDifficultyLevel,
  type RunningEnvironment,
  type RunningExternalImportInput,
  type RunningFeedbackDTO,
  type RunningGroupDTO,
  type RunningKmTargetSpec,
  type RunningMonthlyDashboardDTO,
  type RunningPeriodReportDTO,
  type RunningRaceGoalDTO,
  type RunningScheduledStatus,
  type RunningScheduledWorkoutDTO,
  type RunningStageSpec,
  type RunningWorkoutType,
} from "./contracts";
import {
  auditSessionDataIntegrity,
  calculatePrescriptionSummary,
  detectDuplicateExternalActivity,
} from "./pro-engine";
import { getStudentRunningContext, serializeFeedback, serializeSession } from "./service";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function daysBetweenDates(fromDate: string, toDate: string): number {
  const a = new Date(`${fromDate}T12:00:00Z`).getTime();
  const b = new Date(`${toDate}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

function difficultyScore(level: RunningDifficultyLevel): number {
  return DIFFICULTY_LEVEL_META.find((m) => m.value === level)?.score ?? 3;
}

function serializeScheduledWorkout(
  row: {
    id: string;
    trainerId: string;
    studentId: string;
    groupId: string | null;
    prescriptionId: string | null;
    templateId: string | null;
    cycleName: string | null;
    title: string;
    goal: string | null;
    scheduledDate: string;
    releaseAt: Date | null;
    lockedUntilDate: string | null;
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
    stagesJson: unknown;
    kmTargetsJson: unknown;
    notes: string | null;
    status: RunningScheduledStatus;
    isRestDay: boolean;
    createdAt: Date;
    updatedAt: Date;
    student?: { user: { name: string } };
    group?: { name: string } | null;
    sessions?: Array<{ id: string; status: string }>;
  },
  todayDate: string,
): RunningScheduledWorkoutDTO {
  const nowMs = Date.now();
  const lockedByRelease = row.releaseAt ? row.releaseAt.getTime() > nowMs : false;
  const lockedByDate = row.lockedUntilDate ? row.lockedUntilDate > todayDate : false;
  const completedSession = row.sessions?.find((s) => s.status === "COMPLETED") ?? null;

  return {
    id: row.id,
    trainerId: row.trainerId,
    studentId: row.studentId,
    studentName: row.student?.user.name,
    groupId: row.groupId,
    groupName: row.group?.name ?? null,
    prescriptionId: row.prescriptionId,
    templateId: row.templateId,
    cycleName: row.cycleName,
    title: row.title,
    goal: row.goal,
    scheduledDate: row.scheduledDate,
    releaseAt: row.releaseAt ? row.releaseAt.toISOString() : null,
    lockedUntilDate: row.lockedUntilDate,
    isLocked: lockedByRelease || lockedByDate || row.status === "LOCKED",
    rescheduleAllowed: row.rescheduleAllowed,
    rescheduledFromDate: row.rescheduledFromDate,
    workoutType: row.workoutType,
    allowedEnvironment: row.allowedEnvironment,
    targetDistanceKm: row.targetDistanceKm,
    estimatedDurationSec: row.estimatedDurationSec,
    targetPaceSecPerKm: row.targetPaceSecPerKm,
    paceMinSecPerKm: row.paceMinSecPerKm,
    paceMaxSecPerKm: row.paceMaxSecPerKm,
    intensityLabel: row.intensityLabel,
    targetRpe: row.targetRpe,
    stages: Array.isArray(row.stagesJson) ? (row.stagesJson as RunningStageSpec[]) : [],
    kmTargets: Array.isArray(row.kmTargetsJson)
      ? (row.kmTargetsJson as RunningKmTargetSpec[])
      : [],
    notes: row.notes,
    status: row.status,
    isRestDay: row.isRestDay,
    completedSessionId: completedSession?.id ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeRaceGoal(
  row: {
    id: string;
    trainerId: string;
    studentId: string;
    raceName: string;
    raceDate: string;
    distanceKm: number;
    category: string;
    objective: string | null;
    targetTimeSeconds: number | null;
    paceStrategyJson: unknown;
    prepStartDate: string | null;
    notes: string | null;
    isActive: boolean;
    approvedByTrainer: boolean;
    student?: { user: { name: string } };
  },
  todayDate: string,
): RunningRaceGoalDTO {
  return {
    id: row.id,
    trainerId: row.trainerId,
    studentId: row.studentId,
    studentName: row.student?.user.name,
    raceName: row.raceName,
    raceDate: row.raceDate,
    distanceKm: row.distanceKm,
    category: row.category,
    objective: row.objective,
    targetTimeSeconds: row.targetTimeSeconds,
    paceStrategy: Array.isArray(row.paceStrategyJson)
      ? (row.paceStrategyJson as RunningKmTargetSpec[])
      : [],
    prepStartDate: row.prepStartDate,
    notes: row.notes,
    isActive: row.isActive,
    approvedByTrainer: row.approvedByTrainer,
    daysRemaining: daysBetweenDates(todayDate, row.raceDate),
  };
}

function serializeAlert(row: {
  id: string;
  trainerId: string;
  studentId: string;
  sessionId: string | null;
  feedbackId: string | null;
  alertType: RunningAlertDTO["alertType"];
  severity: string;
  reason: string;
  resolvedAt: Date | null;
  createdAt: Date;
  student?: { user: { name: string } };
}): RunningAlertDTO {
  return {
    id: row.id,
    trainerId: row.trainerId,
    studentId: row.studentId,
    studentName: row.student?.user.name,
    sessionId: row.sessionId,
    feedbackId: row.feedbackId,
    alertType: row.alertType,
    severity: row.severity,
    reason: row.reason,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

// ─── Grupos de Corrida (Assessoria) ──────────────────────────────

export async function listRunningGroups(trainerId: string): Promise<RunningGroupDTO[]> {
  const rows = await db.runningGroup.findMany({
    where: { trainerId },
    orderBy: { updatedAt: "desc" },
    include: {
      members: {
        include: {
          student: {
            include: { user: { select: { name: true, email: true } } },
          },
        },
      },
    },
  });

  return rows.map((g) => ({
    id: g.id,
    trainerId: g.trainerId,
    name: g.name,
    description: g.description,
    targetLevel: g.targetLevel,
    defaultWeeklyKm: g.defaultWeeklyKm,
    members: g.members.map((m) => ({
      studentId: m.studentId,
      name: m.student.user.name,
      email: m.student.user.email,
    })),
    updatedAt: g.updatedAt.toISOString(),
  }));
}

export async function createRunningGroup(
  trainerId: string,
  actorUserId: string,
  input: {
    name: string;
    description?: string | null;
    targetLevel?: string | null;
    defaultWeeklyKm?: number | null;
    memberStudentIds?: string[];
  },
): Promise<RunningGroupDTO> {
  const memberIds = Array.from(new Set(input.memberStudentIds ?? []));
  for (const sid of memberIds) {
    await assertTrainerOwnsStudent(trainerId, sid, actorUserId);
  }

  const created = await db.runningGroup.create({
    data: {
      trainerId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      targetLevel: input.targetLevel?.trim() || null,
      defaultWeeklyKm: input.defaultWeeklyKm ?? null,
      members: {
        create: memberIds.map((studentId) => ({ studentId })),
      },
    },
    include: {
      members: {
        include: {
          student: { include: { user: { select: { name: true, email: true } } } },
        },
      },
    },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "RUNNING_GROUP_CREATED",
    entityType: "RunningGroup",
    entityId: created.id,
    metadata: { name: created.name, membersCount: memberIds.length },
  });

  return {
    id: created.id,
    trainerId: created.trainerId,
    name: created.name,
    description: created.description,
    targetLevel: created.targetLevel,
    defaultWeeklyKm: created.defaultWeeklyKm,
    members: created.members.map((m) => ({
      studentId: m.studentId,
      name: m.student.user.name,
      email: m.student.user.email,
    })),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function updateRunningGroupMembers(
  trainerId: string,
  groupId: string,
  actorUserId: string,
  input: {
    name?: string;
    description?: string | null;
    targetLevel?: string | null;
    defaultWeeklyKm?: number | null;
    memberStudentIds?: string[];
  },
) {
  const group = await db.runningGroup.findUnique({ where: { id: groupId } });
  if (!group || group.trainerId !== trainerId) {
    throw new HttpError(404, "RUNNING_GROUP_NOT_FOUND", "Grupo de corrida não encontrado.");
  }

  if (input.memberStudentIds) {
    for (const sid of Array.from(new Set(input.memberStudentIds))) {
      await assertTrainerOwnsStudent(trainerId, sid, actorUserId);
    }
  }

  const updated = await db.$transaction(async (tx) => {
    if (input.memberStudentIds) {
      await tx.runningGroupMember.deleteMany({ where: { groupId } });
      const uniqueIds = Array.from(new Set(input.memberStudentIds));
      if (uniqueIds.length > 0) {
        await tx.runningGroupMember.createMany({
          data: uniqueIds.map((studentId) => ({ groupId, studentId })),
        });
      }
    }
    return tx.runningGroup.update({
      where: { id: groupId },
      data: {
        name: input.name?.trim() ?? group.name,
        description:
          input.description !== undefined ? input.description?.trim() || null : group.description,
        targetLevel:
          input.targetLevel !== undefined ? input.targetLevel?.trim() || null : group.targetLevel,
        defaultWeeklyKm:
          input.defaultWeeklyKm !== undefined ? input.defaultWeeklyKm : group.defaultWeeklyKm,
      },
      include: {
        members: {
          include: {
            student: { include: { user: { select: { name: true, email: true } } } },
          },
        },
      },
    });
  });

  return {
    id: updated.id,
    trainerId: updated.trainerId,
    name: updated.name,
    description: updated.description,
    targetLevel: updated.targetLevel,
    defaultWeeklyKm: updated.defaultWeeklyKm,
    members: updated.members.map((m) => ({
      studentId: m.studentId,
      name: m.student.user.name,
      email: m.student.user.email,
    })),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deleteRunningGroup(trainerId: string, groupId: string) {
  const group = await db.runningGroup.findUnique({ where: { id: groupId } });
  if (!group || group.trainerId !== trainerId) {
    throw new HttpError(404, "RUNNING_GROUP_NOT_FOUND", "Grupo de corrida não encontrado.");
  }
  await db.runningGroup.delete({ where: { id: groupId } });
  return { deletedId: groupId };
}

// ─── Treinos Agendados & Calendário ──────────────────────────────

export async function createScheduledRunningWorkout(
  trainerId: string,
  actorUserId: string,
  input: {
    studentId?: string | null;
    groupId?: string | null;
    templateId?: string | null;
    cycleName?: string | null;
    title: string;
    goal?: string | null;
    scheduledDate: string;
    lockedUntilDate?: string | null;
    rescheduleAllowed?: boolean;
    workoutType: RunningWorkoutType;
    allowedEnvironment: RunningEnvironment;
    targetDistanceKm?: number | null;
    estimatedDurationSec?: number | null;
    targetPaceSecPerKm?: number | null;
    paceMinSecPerKm?: number | null;
    paceMaxSecPerKm?: number | null;
    intensityLabel?: string | null;
    targetRpe?: number | null;
    stages?: RunningStageSpec[];
    kmTargets?: RunningKmTargetSpec[];
    notes?: string | null;
    isRestDay?: boolean;
  },
) {
  if (!DATE_RE.test(input.scheduledDate)) {
    throw new HttpError(400, "INVALID_DATE", "Data de agendamento inválida (use AAAA-MM-DD).");
  }

  let targetStudentIds: string[] = [];
  if (input.groupId) {
    const group = await db.runningGroup.findUnique({
      where: { id: input.groupId },
      include: { members: true },
    });
    if (!group || group.trainerId !== trainerId) {
      throw new HttpError(404, "RUNNING_GROUP_NOT_FOUND", "Grupo não encontrado.");
    }
    targetStudentIds = group.members.map((m) => m.studentId);
  } else if (input.studentId) {
    await assertTrainerOwnsStudent(trainerId, input.studentId, actorUserId);
    targetStudentIds = [input.studentId];
  } else {
    throw new HttpError(400, "TARGET_REQUIRED", "Selecione um aluno ou um grupo de corrida.");
  }

  if (targetStudentIds.length === 0) {
    throw new HttpError(400, "EMPTY_GROUP", "O grupo selecionado não possui alunos.");
  }

  const stages = input.stages ?? [];
  const kmTargets = input.kmTargets ?? [];
  const summary =
    !input.isRestDay && stages.length > 0
      ? calculatePrescriptionSummary({
          stages,
          kmTargets,
          targetDistanceKm: input.targetDistanceKm,
          targetPaceSecPerKm: input.targetPaceSecPerKm,
        })
      : null;

  const finalDistanceKm = input.targetDistanceKm ?? summary?.totalDistanceKm ?? null;
  const finalDurationSec = input.estimatedDurationSec ?? summary?.totalDurationSec ?? null;
  const finalPaceSec = input.targetPaceSecPerKm ?? summary?.weightedAvgPaceSecPerKm ?? null;
  const todayDate = formatLocalDate(new Date(), "America/Sao_Paulo");
  const isLocked = Boolean(input.lockedUntilDate && input.lockedUntilDate > todayDate);

  const createdRows = [];
  for (const sid of targetStudentIds) {
    const created = await db.runningScheduledWorkout.create({
      data: {
        trainerId,
        studentId: sid,
        groupId: input.groupId ?? null,
        templateId: input.templateId ?? null,
        cycleName: input.cycleName?.trim() || null,
        title: input.title.trim(),
        goal: input.goal?.trim() || null,
        scheduledDate: input.scheduledDate,
        lockedUntilDate: input.lockedUntilDate?.trim() || null,
        rescheduleAllowed: input.rescheduleAllowed ?? true,
        workoutType: input.workoutType,
        allowedEnvironment: input.allowedEnvironment,
        targetDistanceKm: finalDistanceKm,
        estimatedDurationSec: finalDurationSec,
        targetPaceSecPerKm: finalPaceSec,
        paceMinSecPerKm: input.paceMinSecPerKm ?? null,
        paceMaxSecPerKm: input.paceMaxSecPerKm ?? null,
        intensityLabel: input.intensityLabel?.trim() || null,
        targetRpe: input.targetRpe ?? null,
        stagesJson: stages as unknown as Prisma.InputJsonValue,
        kmTargetsJson: kmTargets as unknown as Prisma.InputJsonValue,
        notes: input.notes?.trim() || null,
        status: input.isRestDay ? "REST" : isLocked ? "LOCKED" : "SCHEDULED",
        isRestDay: Boolean(input.isRestDay),
      },
      include: {
        student: { include: { user: { select: { name: true } } } },
        group: { select: { name: true } },
        sessions: { select: { id: true, status: true } },
      },
    });
    createdRows.push(serializeScheduledWorkout(created, todayDate));

    if (!input.isRestDay) {
      try {
        const st = await db.studentProfile.findUnique({
          where: { id: sid },
          select: { userId: true, timezone: true },
        });
        if (st) {
          await createNotification({
            userId: st.userId,
            trainerId,
            type: "RUNNING_SCHEDULED",
            title: "Novo treino de corrida agendado",
            body: `${created.title} programado para ${created.scheduledDate}.`,
            linkUrl: "/app/corrida",
            dedupeKey: `run-sched:${created.id}`,
            timeZone: st.timezone,
          });
        }
      } catch {
        // Silencia falha não crítica de notificação
      }
    }
  }

  return {
    workouts: createdRows,
    warnings: summary?.warnings ?? [],
  };
}

export async function listTrainerScheduledWorkouts(
  trainerId: string,
  params: { studentId?: string; startDate?: string; endDate?: string; cycleName?: string },
) {
  const todayDate = formatLocalDate(new Date(), "America/Sao_Paulo");
  const rows = await db.runningScheduledWorkout.findMany({
    where: {
      trainerId,
      ...(params.studentId ? { studentId: params.studentId } : {}),
      ...(params.cycleName ? { cycleName: params.cycleName } : {}),
      ...(params.startDate && params.endDate
        ? { scheduledDate: { gte: params.startDate, lte: params.endDate } }
        : {}),
    },
    include: {
      student: { include: { user: { select: { name: true } } } },
      group: { select: { name: true } },
      sessions: { select: { id: true, status: true } },
    },
    orderBy: [{ scheduledDate: "asc" }, { createdAt: "asc" }],
  });

  return rows.map((r) => serializeScheduledWorkout(r, todayDate));
}

export async function deleteScheduledWorkout(trainerId: string, workoutId: string) {
  const row = await db.runningScheduledWorkout.findUnique({ where: { id: workoutId } });
  if (!row || row.trainerId !== trainerId) {
    throw new HttpError(404, "WORKOUT_NOT_FOUND", "Treino agendado não encontrado.");
  }
  await db.runningScheduledWorkout.delete({ where: { id: workoutId } });
  return { deletedId: workoutId };
}

export async function getStudentRunningCalendar(
  studentId: string,
  params: { startDate?: string; endDate?: string; anchorDate?: string },
) {
  const { trainerId, timezone } = await getStudentRunningContext(studentId);
  const todayDate = formatLocalDate(new Date(), timezone);
  const monthAnchor =
    params.anchorDate && DATE_RE.test(params.anchorDate)
      ? params.anchorDate
      : todayDate;
  const month = getMonthDateRange(monthAnchor);
  const startDate =
    params.startDate && DATE_RE.test(params.startDate)
      ? params.startDate
      : month.startDate;
  const endDate =
    params.endDate && DATE_RE.test(params.endDate)
      ? params.endDate
      : month.endDate;

  const [scheduledRows, sessions, raceRows, pendingFeedbackRows, activePrescription] =
    await Promise.all([
      db.runningScheduledWorkout.findMany({
        where: {
          studentId,
          trainerId,
          scheduledDate: { gte: startDate, lte: endDate },
        },
        include: {
          group: { select: { name: true } },
          sessions: { select: { id: true, status: true } },
        },
        orderBy: [{ scheduledDate: "asc" }, { createdAt: "asc" }],
      }),
      db.runningSession.findMany({
        where: {
          studentId,
          localDate: { gte: startDate, lte: endDate },
          status: "COMPLETED",
        },
        include: { runningFeedback: true },
        orderBy: { startedAt: "desc" },
      }),
      db.runningRaceGoal.findMany({
        where: { studentId, trainerId, isActive: true },
        orderBy: { raceDate: "asc" },
      }),
      db.runningSession.findMany({
        where: {
          studentId,
          status: "COMPLETED",
          runningFeedback: null,
        },
        orderBy: { startedAt: "desc" },
        take: 5,
        select: {
          id: true,
          localDate: true,
          distanceKm: true,
          durationSeconds: true,
          workoutType: true,
        },
      }),
      db.runningPrescription.findFirst({
        where: { studentId, trainerId, isActive: true },
        orderBy: { updatedAt: "desc" },
        select: {
          title: true,
          dailyGoalKm: true,
          weeklyGoalKm: true,
          runDaysOfWeek: true,
          restDaysOfWeek: true,
        },
      }),
    ]);

  const periodCompletedKm = Number(
    sessions.reduce((acc, s) => acc + (s.distanceKm || 0), 0).toFixed(2),
  );

  return {
    todayDate,
    startDate,
    endDate,
    periodCompletedKm,
    prescriptionSummary: activePrescription
      ? {
          title: activePrescription.title,
          dailyGoalKm: activePrescription.dailyGoalKm,
          weeklyGoalKm: activePrescription.weeklyGoalKm,
          runDaysOfWeek: activePrescription.runDaysOfWeek,
          restDaysOfWeek: activePrescription.restDaysOfWeek,
        }
      : null,
    workouts: scheduledRows.map((r) => serializeScheduledWorkout(r, todayDate)),
    completedSessions: sessions.map(serializeSession),
    raceGoals: raceRows.map((r) => serializeRaceGoal(r, todayDate)),
    pendingFeedbackSessions: pendingFeedbackRows,
  };
}

export async function rescheduleStudentWorkout(
  studentId: string,
  workoutId: string,
  newDate: string,
) {
  if (!DATE_RE.test(newDate)) {
    throw new HttpError(400, "INVALID_DATE", "Data inválida.");
  }
  const row = await db.runningScheduledWorkout.findUnique({ where: { id: workoutId } });
  if (!row || row.studentId !== studentId) {
    throw new HttpError(404, "WORKOUT_NOT_FOUND", "Treino não encontrado.");
  }
  if (!row.rescheduleAllowed) {
    throw new HttpError(
      403,
      "RESCHEDULE_NOT_ALLOWED",
      "O treinador não autorizou reagendamento deste treino.",
    );
  }
  const updated = await db.runningScheduledWorkout.update({
    where: { id: workoutId },
    data: {
      rescheduledFromDate: row.rescheduledFromDate ?? row.scheduledDate,
      scheduledDate: newDate,
      status: "RESCHEDULED",
    },
    include: {
      group: { select: { name: true } },
      sessions: { select: { id: true, status: true } },
    },
  });
  const todayDate = formatLocalDate(new Date(), "America/Sao_Paulo");
  return serializeScheduledWorkout(updated, todayDate);
}

// ─── Duplicação de Ciclo (Revisão Profissional Obrigatória) ───────

export async function duplicateRunningCycle(
  trainerId: string,
  actorUserId: string,
  input: {
    studentId: string;
    sourceCycleName?: string | null;
    targetCycleName: string;
    shiftDays: number;
    lockUntilScheduledDate?: boolean;
  },
) {
  await assertTrainerOwnsStudent(trainerId, input.studentId, actorUserId);
  const shift = Math.max(-365, Math.min(365, Math.round(input.shiftDays)));

  const sourceWorkouts = await db.runningScheduledWorkout.findMany({
    where: {
      trainerId,
      studentId: input.studentId,
      ...(input.sourceCycleName ? { cycleName: input.sourceCycleName } : {}),
    },
    orderBy: { scheduledDate: "asc" },
    take: 60,
  });

  if (sourceWorkouts.length === 0) {
    throw new HttpError(
      404,
      "CYCLE_EMPTY",
      "Nenhum treino encontrado no ciclo selecionado para duplicar.",
    );
  }

  const todayDate = formatLocalDate(new Date(), "America/Sao_Paulo");
  const duplicated = [];
  for (const w of sourceWorkouts) {
    const newDate = addDaysToLocalDate(w.scheduledDate, shift);
    // Não altera automaticamente distância, velocidade ou intensidade — exige revisão do treinador
    const row = await db.runningScheduledWorkout.create({
      data: {
        trainerId,
        studentId: input.studentId,
        prescriptionId: w.prescriptionId,
        templateId: w.templateId,
        cycleName: input.targetCycleName.trim(),
        title: w.title,
        goal: w.goal,
        scheduledDate: newDate,
        lockedUntilDate: input.lockUntilScheduledDate ? newDate : null,
        rescheduleAllowed: w.rescheduleAllowed,
        workoutType: w.workoutType,
        allowedEnvironment: w.allowedEnvironment,
        targetDistanceKm: w.targetDistanceKm,
        estimatedDurationSec: w.estimatedDurationSec,
        targetPaceSecPerKm: w.targetPaceSecPerKm,
        paceMinSecPerKm: w.paceMinSecPerKm,
        paceMaxSecPerKm: w.paceMaxSecPerKm,
        intensityLabel: w.intensityLabel,
        targetRpe: w.targetRpe,
        stagesJson: w.stagesJson as Prisma.InputJsonValue,
        kmTargetsJson: w.kmTargetsJson as Prisma.InputJsonValue,
        notes: w.notes,
        status: w.isRestDay ? "REST" : input.lockUntilScheduledDate ? "LOCKED" : "SCHEDULED",
        isRestDay: w.isRestDay,
      },
      include: {
        group: { select: { name: true } },
        sessions: { select: { id: true, status: true } },
      },
    });
    duplicated.push(serializeScheduledWorkout(row, todayDate));
  }

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "RUNNING_CYCLE_DUPLICATED",
    entityType: "RunningScheduledWorkout",
    entityId: input.studentId,
    metadata: {
      targetCycleName: input.targetCycleName,
      shiftDays: shift,
      count: duplicated.length,
    },
  });

  return { duplicatedCount: duplicated.length, workouts: duplicated };
}

// ─── Provas e Objetivos ──────────────────────────────────────────

export async function listRaceGoals(
  trainerId: string,
  studentId?: string,
): Promise<RunningRaceGoalDTO[]> {
  const todayDate = formatLocalDate(new Date(), "America/Sao_Paulo");
  const rows = await db.runningRaceGoal.findMany({
    where: {
      trainerId,
      isActive: true,
      ...(studentId ? { studentId } : {}),
    },
    include: { student: { include: { user: { select: { name: true } } } } },
    orderBy: { raceDate: "asc" },
  });
  return rows.map((r) => serializeRaceGoal(r, todayDate));
}

export async function createRaceGoal(
  trainerId: string,
  actorUserId: string,
  input: {
    studentId: string;
    raceName: string;
    raceDate: string;
    distanceKm: number;
    category: string;
    objective?: string | null;
    targetTimeSeconds?: number | null;
    paceStrategy?: RunningKmTargetSpec[];
    prepStartDate?: string | null;
    notes?: string | null;
  },
): Promise<RunningRaceGoalDTO> {
  await assertTrainerOwnsStudent(trainerId, input.studentId, actorUserId);
  if (!DATE_RE.test(input.raceDate)) {
    throw new HttpError(400, "INVALID_DATE", "Data da prova inválida.");
  }
  const created = await db.runningRaceGoal.create({
    data: {
      trainerId,
      studentId: input.studentId,
      raceName: input.raceName.trim(),
      raceDate: input.raceDate,
      distanceKm: Number(Math.max(1, Math.min(250, input.distanceKm)).toFixed(2)),
      category: input.category.trim().toUpperCase(),
      objective: input.objective?.trim() || null,
      targetTimeSeconds: input.targetTimeSeconds ?? null,
      paceStrategyJson: (input.paceStrategy ?? []) as unknown as Prisma.InputJsonValue,
      prepStartDate: input.prepStartDate?.trim() || null,
      notes: input.notes?.trim() || null,
      approvedByTrainer: true,
    },
    include: { student: { include: { user: { select: { name: true } } } } },
  });
  const todayDate = formatLocalDate(new Date(), "America/Sao_Paulo");
  return serializeRaceGoal(created, todayDate);
}

export async function deleteRaceGoal(trainerId: string, raceId: string) {
  const row = await db.runningRaceGoal.findUnique({ where: { id: raceId } });
  if (!row || row.trainerId !== trainerId) {
    throw new HttpError(404, "RACE_NOT_FOUND", "Prova não encontrada.");
  }
  await db.runningRaceGoal.delete({ where: { id: raceId } });
  return { deletedId: raceId };
}

// ─── Feedback Pós-Treino (Termômetro 5 níveis) & Alertas ─────────

export async function submitRunningFeedback(
  studentId: string,
  sessionId: string,
  input: {
    difficultyLevel: RunningDifficultyLevel;
    rpe?: number | null;
    completedAsPlanned?: boolean | null;
    neededExtraWalk?: boolean | null;
    paceDifficulty?: boolean | null;
    feltDiscomfort?: boolean | null;
    wantsTrainerContact?: boolean | null;
    comment?: string | null;
  },
): Promise<{ feedback: RunningFeedbackDTO; alertsCreated: number }> {
  const session = await db.runningSession.findUnique({
    where: { id: sessionId },
    include: { runningFeedback: true },
  });
  if (!session || session.studentId !== studentId) {
    throw new HttpError(404, "RUNNING_SESSION_NOT_FOUND", "Sessão de corrida não encontrada.");
  }
  if (session.status !== "COMPLETED") {
    throw new HttpError(
      400,
      "SESSION_NOT_COMPLETED",
      "A corrida precisa ser concluída e salva antes de enviar o feedback.",
    );
  }

  const safeRpe =
    typeof input.rpe === "number" && input.rpe >= 0 && input.rpe <= 10
      ? Math.round(input.rpe)
      : null;

  const feedback = await db.runningSessionFeedback.upsert({
    where: { sessionId },
    create: {
      sessionId,
      studentId,
      trainerId: session.trainerId,
      difficultyLevel: input.difficultyLevel,
      rpe: safeRpe,
      completedAsPlanned: input.completedAsPlanned ?? null,
      neededExtraWalk: input.neededExtraWalk ?? null,
      paceDifficulty: input.paceDifficulty ?? null,
      feltDiscomfort: input.feltDiscomfort ?? null,
      wantsTrainerContact: input.wantsTrainerContact ?? null,
      comment: input.comment?.trim() || null,
    },
    update: {
      difficultyLevel: input.difficultyLevel,
      rpe: safeRpe,
      completedAsPlanned: input.completedAsPlanned ?? null,
      neededExtraWalk: input.neededExtraWalk ?? null,
      paceDifficulty: input.paceDifficulty ?? null,
      feltDiscomfort: input.feltDiscomfort ?? null,
      wantsTrainerContact: input.wantsTrainerContact ?? null,
      comment: input.comment?.trim() || null,
    },
    include: { student: { include: { user: { select: { name: true } } } } },
  });

  // Mantém rpe/comentário sincronizados na sessão para retrocompatibilidade
  await db.runningSession.update({
    where: { id: sessionId },
    data: {
      rpe: safeRpe ?? session.rpe,
      feedbackComment: input.comment?.trim() || session.feedbackComment,
    },
  });

  // Geração determinística de alertas para o treinador (sem diagnóstico médico)
  let alertsCreated = 0;
  const alertsToCreate: Array<{
    alertType: RunningAlertDTO["alertType"];
    severity: string;
    reason: string;
  }> = [];

  if (input.difficultyLevel === "VERY_HARD") {
    alertsToCreate.push({
      alertType: "VERY_HARD_RUN",
      severity: "HIGH",
      reason: `Treino de ${session.distanceKm.toFixed(2)} km classificado como "Muito difícil" no termômetro.`,
    });
  }

  if (input.difficultyLevel === "HARD" || input.difficultyLevel === "VERY_HARD") {
    const sinceDate = new Date(Date.now() - 14 * 86_400_000);
    const recentHardCount = await db.runningSessionFeedback.count({
      where: {
        studentId,
        difficultyLevel: { in: ["HARD", "VERY_HARD"] },
        createdAt: { gte: sinceDate },
      },
    });
    if (recentHardCount >= 2) {
      alertsToCreate.push({
        alertType: "REPEATED_HIGH_DIFFICULTY",
        severity: "WARNING",
        reason: `${recentHardCount} treinos classificados como Difícil/Muito difícil nos últimos 14 dias.`,
      });
    }
  }

  if (input.feltDiscomfort) {
    alertsToCreate.push({
      alertType: "DISCOMFORT_REPORTED",
      severity: "HIGH",
      reason: "Aluno relatou desconforto após a corrida (acompanhamento profissional recomendado).",
    });
  }

  if (input.wantsTrainerContact) {
    alertsToCreate.push({
      alertType: "CONTACT_REQUESTED",
      severity: "WARNING",
      reason: "Aluno solicitou conversar com o treinador no feedback pós-corrida.",
    });
  }

  for (const a of alertsToCreate) {
    await db.runningAlert.create({
      data: {
        trainerId: session.trainerId,
        studentId,
        sessionId,
        feedbackId: feedback.id,
        alertType: a.alertType,
        severity: a.severity,
        reason: a.reason,
      },
    });
    alertsCreated += 1;
  }

  if (alertsCreated > 0) {
    try {
      const trainer = await db.trainerProfile.findUnique({
        where: { id: session.trainerId },
        select: { userId: true },
      });
      if (trainer) {
        await createNotification({
          userId: trainer.userId,
          trainerId: session.trainerId,
          type: "FEEDBACK_RECEIVED",
          title: "Alerta de feedback na corrida",
          body: `${feedback.student?.user.name ?? "Corredor"}: ${alertsToCreate[0].reason}`,
          linkUrl: "/personal/corrida",
          dedupeKey: `run-fb-alert:${feedback.id}`,
        });
      }
    } catch {
      // Não bloqueia envio do feedback
    }
  }

  return { feedback: serializeFeedback(feedback), alertsCreated };
}

export async function replyToRunningFeedback(
  trainerId: string,
  feedbackId: string,
  actorUserId: string,
  replyText: string,
): Promise<RunningFeedbackDTO> {
  const existing = await db.runningSessionFeedback.findUnique({
    where: { id: feedbackId },
    include: { student: { include: { user: { select: { name: true, id: true } } } } },
  });
  if (!existing || existing.trainerId !== trainerId) {
    throw new HttpError(404, "FEEDBACK_NOT_FOUND", "Feedback não encontrado.");
  }

  const updated = await db.runningSessionFeedback.update({
    where: { id: feedbackId },
    data: {
      trainerReply: replyText.trim(),
      trainerRepliedAt: new Date(),
    },
    include: { student: { include: { user: { select: { name: true } } } } },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "RUNNING_FEEDBACK_REPLIED",
    entityType: "RunningSessionFeedback",
    entityId: feedbackId,
  });

  try {
    await createNotification({
      userId: existing.student.user.id,
      trainerId,
      type: "FEEDBACK_RECEIVED",
      title: "Resposta do treinador na corrida",
      body: replyText.trim().slice(0, 140),
      linkUrl: "/app/corrida",
      dedupeKey: `run-fb-reply:${feedbackId}:${Date.now()}`,
    });
  } catch {
    // Silencioso
  }

  return serializeFeedback(updated);
}

export async function resolveRunningAlert(
  trainerId: string,
  alertId: string,
  actorUserId: string,
) {
  const alert = await db.runningAlert.findUnique({ where: { id: alertId } });
  if (!alert || alert.trainerId !== trainerId) {
    throw new HttpError(404, "ALERT_NOT_FOUND", "Alerta não encontrado.");
  }
  const updated = await db.runningAlert.update({
    where: { id: alertId },
    data: { resolvedAt: new Date(), resolvedByUserId: actorUserId },
    include: { student: { include: { user: { select: { name: true } } } } },
  });
  return serializeAlert(updated);
}

// ─── Auditoria e Correção Autorizada de Anomalias ────────────────

export async function correctRunningSessionAnomaly(
  actorUserId: string,
  scope: { studentId?: string; trainerId?: string },
  sessionId: string,
  input: { distanceKm: number; durationSeconds: number; reason?: string | null },
) {
  const session = await db.runningSession.findUnique({
    where: { id: sessionId },
    include: { runningFeedback: true },
  });
  if (!session) {
    throw new HttpError(404, "RUNNING_SESSION_NOT_FOUND", "Sessão não encontrada.");
  }
  if (scope.studentId && session.studentId !== scope.studentId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado.");
  }
  if (scope.trainerId && session.trainerId !== scope.trainerId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado.");
  }

  const safeDistance = Number(Math.max(0.05, Math.min(250, input.distanceKm)).toFixed(2));
  const safeDuration = Math.max(10, Math.round(input.durationSeconds));
  const integrity = auditSessionDataIntegrity({
    distanceKm: safeDistance,
    durationSeconds: safeDuration,
  });

  const updated = await db.runningSession.update({
    where: { id: sessionId },
    data: {
      distanceKm: safeDistance,
      durationSeconds: safeDuration,
      activeDurationSeconds: safeDuration,
      movingDurationSeconds: safeDuration,
      dataReliabilityFlag: integrity.flag === "VERIFIED" ? "CORRECTED" : "ANOMALY_REVIEW",
      anomalyReason: integrity.reason,
      correctedByUserId: actorUserId,
      correctedAt: new Date(),
    },
    include: { runningFeedback: true },
  });

  await recordAuditLog({
    actorUserId,
    trainerId: session.trainerId,
    action: "RUNNING_SESSION_CORRECTED",
    entityType: "RunningSession",
    entityId: sessionId,
    metadata: {
      previousDistanceKm: session.distanceKm,
      previousDurationSec: session.durationSeconds,
      newDistanceKm: safeDistance,
      newDurationSec: safeDuration,
      reason: input.reason ?? null,
    },
  });

  return serializeSession(updated);
}

// ─── Dashboard Mensal do Corredor ────────────────────────────────

export async function getRunnerMonthlyDashboard(
  studentId: string,
  monthAnchor?: string,
): Promise<RunningMonthlyDashboardDTO> {
  const { timezone } = await getStudentRunningContext(studentId);
  const todayDate = formatLocalDate(new Date(), timezone);
  const safeAnchor =
    monthAnchor && /^\d{4}-\d{2}$/.test(monthAnchor)
      ? `${monthAnchor}-15`
      : monthAnchor && DATE_RE.test(monthAnchor)
        ? monthAnchor
        : todayDate;

  const currentRange = getMonthDateRange(safeAnchor);
  const prevAnchor = addDaysToLocalDate(currentRange.startDate, -10);
  const prevRange = getMonthDateRange(prevAnchor);
  const monthKey = currentRange.startDate.slice(0, 7);

  const [monthSessions, prevSessions, scheduledRows, allVerifiedSessions, pendingFb] =
    await Promise.all([
      db.runningSession.findMany({
        where: {
          studentId,
          status: "COMPLETED",
          localDate: { gte: currentRange.startDate, lte: currentRange.endDate },
        },
        include: { runningFeedback: { include: { student: { include: { user: { select: { name: true } } } } } } },
        orderBy: { startedAt: "desc" },
      }),
      db.runningSession.findMany({
        where: {
          studentId,
          status: "COMPLETED",
          localDate: { gte: prevRange.startDate, lte: prevRange.endDate },
        },
        select: { distanceKm: true },
      }),
      db.runningScheduledWorkout.findMany({
        where: {
          studentId,
          scheduledDate: { gte: currentRange.startDate, lte: currentRange.endDate },
          isRestDay: false,
        },
        select: { targetDistanceKm: true, status: true },
      }),
      db.runningSession.findMany({
        where: {
          studentId,
          status: "COMPLETED",
          dataQualityFlag: "COMPLETE",
          dataReliabilityFlag: { not: "ANOMALY_REVIEW" },
        },
        select: { distanceKm: true, durationSeconds: true, activeDurationSeconds: true },
      }),
      db.runningSession.findMany({
        where: { studentId, status: "COMPLETED", runningFeedback: null },
        orderBy: { startedAt: "desc" },
        take: 5,
        select: {
          id: true,
          localDate: true,
          distanceKm: true,
          durationSeconds: true,
          workoutType: true,
        },
      }),
    ]);

  const plannedKm = Number(
    scheduledRows.reduce((s, r) => s + (r.targetDistanceKm ?? 0), 0).toFixed(2),
  );
  const actualKm = Number(
    monthSessions.reduce((s, r) => s + r.distanceKm, 0).toFixed(2),
  );
  const prevKm = Number(prevSessions.reduce((s, r) => s + r.distanceKm, 0).toFixed(2));

  let totalActiveSeconds = 0;
  let paceDistSum = 0;
  let paceSecSum = 0;
  let anomaliesCount = 0;

  let caloriesSum = 0;
  let sessionsWithCalories = 0;
  let hrWeightedSum = 0;
  let sessionsWithHr = 0;

  const byWeek = new Map<string, { dist: number; sec: number; count: number }>();
  const byType = new Map<string, { count: number; km: number }>();
  const byDiff = new Map<RunningDifficultyLevel, number>();
  let diffSum = 0;
  let diffCount = 0;
  const recentFeedbacks: RunningFeedbackDTO[] = [];

  for (const s of monthSessions) {
    const activeSec = s.activeDurationSeconds > 0 ? s.activeDurationSeconds : s.durationSeconds;
    totalActiveSeconds += activeSec;
    if (s.dataReliabilityFlag === "ANOMALY_REVIEW") {
      anomaliesCount += 1;
    } else {
      paceDistSum += s.distanceKm;
      paceSecSum += activeSec;
    }

    const week = getWeekDateRange(s.localDate);
    const wkEntry = byWeek.get(week.startDate) ?? { dist: 0, sec: 0, count: 0 };
    wkEntry.dist += s.distanceKm;
    wkEntry.sec += activeSec;
    wkEntry.count += 1;
    byWeek.set(week.startDate, wkEntry);

    const tEntry = byType.get(s.workoutType) ?? { count: 0, km: 0 };
    tEntry.count += 1;
    tEntry.km += s.distanceKm;
    byType.set(s.workoutType, tEntry);

    if (s.physiologicalJson && typeof s.physiologicalJson === "object") {
      const phys = s.physiologicalJson as {
        caloriesTotal?: number | null;
        caloriesActive?: number | null;
        hrAvgBpm?: number | null;
      };
      const cal = phys.caloriesTotal ?? phys.caloriesActive ?? null;
      if (typeof cal === "number" && Number.isFinite(cal)) {
        caloriesSum += cal;
        sessionsWithCalories += 1;
      }
      if (typeof phys.hrAvgBpm === "number" && Number.isFinite(phys.hrAvgBpm)) {
        hrWeightedSum += phys.hrAvgBpm;
        sessionsWithHr += 1;
      }
    }

    if (s.runningFeedback) {
      const lvl = s.runningFeedback.difficultyLevel;
      byDiff.set(lvl, (byDiff.get(lvl) ?? 0) + 1);
      diffSum += difficultyScore(lvl);
      diffCount += 1;
      if (recentFeedbacks.length < 8) {
        recentFeedbacks.push(serializeFeedback(s.runningFeedback));
      }
    }
  }

  let longestDistanceKm: number | null = null;
  let bestPaceSecPerKm: number | null = null;
  let best5kSeconds: number | null = null;
  let best10kSeconds: number | null = null;

  for (const r of allVerifiedSessions) {
    const sec = r.activeDurationSeconds > 0 ? r.activeDurationSeconds : r.durationSeconds;
    if (longestDistanceKm === null || r.distanceKm > longestDistanceKm) {
      longestDistanceKm = Number(r.distanceKm.toFixed(2));
    }
    const p = computePaceSecPerKm(r.distanceKm, sec);
    if (p && (bestPaceSecPerKm === null || p < bestPaceSecPerKm)) {
      bestPaceSecPerKm = p;
    }
    if (r.distanceKm >= 5 && r.distanceKm <= 5.5 && (best5kSeconds === null || sec < best5kSeconds)) {
      best5kSeconds = sec;
    }
    if (r.distanceKm >= 10 && r.distanceKm <= 10.5 && (best10kSeconds === null || sec < best10kSeconds)) {
      best10kSeconds = sec;
    }
  }

  const weeklyPaceTrend = Array.from(byWeek.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([startDate, data]) => ({
      weekLabel: `${startDate.slice(8, 10)}/${startDate.slice(5, 7)}`,
      startDate,
      distanceKm: Number(data.dist.toFixed(2)),
      sessions: data.count,
      averagePaceSecPerKm: computePaceSecPerKm(data.dist, data.sec),
    }));

  return {
    month: monthKey,
    plannedKm,
    actualKm,
    completionPercent: plannedKm > 0 ? Math.min(200, Math.round((actualKm / plannedKm) * 100)) : null,
    totalSessions: monthSessions.length,
    totalActiveSeconds,
    averagePaceSecPerKm: computePaceSecPerKm(paceDistSum, paceSecSum),
    previousMonthKm: prevKm,
    deltaVsPreviousMonthKm: Number((actualKm - prevKm).toFixed(2)),
    weeklyPaceTrend,
    workoutTypeDistribution: Array.from(byType.entries()).map(([workoutType, d]) => ({
      workoutType,
      label: getRunningWorkoutTypeLabel(workoutType),
      count: d.count,
      distanceKm: Number(d.km.toFixed(2)),
    })),
    difficultyDistribution: DIFFICULTY_LEVEL_META.map((m) => ({
      level: m.value,
      label: m.label,
      color: m.color,
      count: byDiff.get(m.value) ?? 0,
    })),
    averageDifficultyScore: diffCount > 0 ? Number((diffSum / diffCount).toFixed(2)) : null,
    physiologicalSummary: {
      caloriesTotal: sessionsWithCalories > 0 ? Math.round(caloriesSum) : null,
      avgHeartRateBpm: sessionsWithHr > 0 ? Math.round(hrWeightedSum / sessionsWithHr) : null,
      sessionsWithHr,
      sessionsWithCalories,
    },
    verifiedRecords: {
      longestDistanceKm,
      bestPaceSecPerKm,
      best5kSeconds,
      best10kSeconds,
    },
    anomaliesCount,
    recentFeedbacks,
    pendingFeedbackSessions: pendingFb,
  };
}

// ─── Dashboard da Assessoria (Treinador) ──────────────────────────

export async function getRunningCoachingDashboard(trainerId: string) {
  const todayDate = formatLocalDate(new Date(), "America/Sao_Paulo");
  const week = getWeekDateRange(todayDate);
  const fourteenDaysAgo = addDaysToLocalDate(todayDate, -14);

  const [links, groups, scheduledWeek, sessionsWeek, recentSessions14d, races, alerts, feedbacks] =
    await Promise.all([
      db.trainerStudent.findMany({
        where: { trainerId, status: "ACTIVE" },
        include: { student: { include: { user: { select: { name: true, email: true } } } } },
      }),
      listRunningGroups(trainerId),
      db.runningScheduledWorkout.findMany({
        where: {
          trainerId,
          scheduledDate: { gte: week.startDate, lte: week.endDate },
          isRestDay: false,
        },
        include: {
          student: { include: { user: { select: { name: true } } } },
          group: { select: { name: true } },
          sessions: { select: { id: true, status: true } },
        },
      }),
      db.runningSession.findMany({
        where: {
          trainerId,
          status: "COMPLETED",
          localDate: { gte: week.startDate, lte: week.endDate },
        },
      }),
      db.runningSession.findMany({
        where: {
          trainerId,
          status: "COMPLETED",
          localDate: { gte: fourteenDaysAgo },
        },
        select: { studentId: true },
      }),
      listRaceGoals(trainerId),
      db.runningAlert.findMany({
        where: { trainerId, resolvedAt: null },
        include: { student: { include: { user: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      db.runningSessionFeedback.findMany({
        where: { trainerId },
        include: { student: { include: { user: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

  const activeRunnersSet = new Set(recentSessions14d.map((s) => s.studentId));
  const inactiveRunners = links
    .filter((l) => !activeRunnersSet.has(l.studentId))
    .map((l) => ({
      studentId: l.studentId,
      name: l.student.user.name,
      email: l.student.user.email,
    }));

  const weeklyKm = Number(sessionsWeek.reduce((s, r) => s + r.distanceKm, 0).toFixed(2));
  const completedScheduled = scheduledWeek.filter((w) => w.status === "COMPLETED").length;
  const adherencePercent =
    scheduledWeek.length > 0
      ? Math.round((completedScheduled / scheduledWeek.length) * 100)
      : null;

  return {
    todayDate,
    summary: {
      activeStudentsCount: links.length,
      groupsCount: groups.length,
      scheduledWorkoutsWeek: scheduledWeek.length,
      completedRunsWeek: sessionsWeek.length,
      weeklyKm,
      adherencePercent,
      openAlertsCount: alerts.length,
      upcomingRacesCount: races.filter((r) => r.daysRemaining >= 0).length,
    },
    students: links.map((l) => ({
      studentId: l.studentId,
      name: l.student.user.name,
      email: l.student.user.email,
      hasRecentRun14d: activeRunnersSet.has(l.studentId),
    })),
    inactiveRunners,
    groups,
    upcomingRaces: races.filter((r) => r.daysRemaining >= -1).slice(0, 10),
    openAlerts: alerts.map(serializeAlert),
    recentFeedbacks: feedbacks.map(serializeFeedback),
  };
}

// ─── Relatório Profissional por Período (Revisão / PDF) ──────────

export async function getTrainerPeriodReport(
  trainerId: string,
  studentId: string,
  actorUserId: string,
  params: {
    rangeType: RunningPeriodReportDTO["rangeType"];
    startDate?: string;
    endDate?: string;
    cycleName?: string;
  },
): Promise<RunningPeriodReportDTO> {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);

  const student = await db.studentProfile.findUniqueOrThrow({
    where: { id: studentId },
    include: { user: { select: { name: true, email: true } } },
  });

  const todayDate = formatLocalDate(new Date(), "America/Sao_Paulo");
  let startDate: string;
  let endDate: string;

  if (params.rangeType === "WEEKLY") {
    const wk = getWeekDateRange(todayDate);
    startDate = wk.startDate;
    endDate = wk.endDate;
  } else if (params.rangeType === "MONTHLY") {
    const mo = getMonthDateRange(todayDate);
    startDate = mo.startDate;
    endDate = mo.endDate;
  } else if (params.rangeType === "QUARTERLY") {
    startDate = addDaysToLocalDate(todayDate, -90);
    endDate = todayDate;
  } else if (params.rangeType === "ANNUAL") {
    startDate = `${todayDate.slice(0, 4)}-01-01`;
    endDate = `${todayDate.slice(0, 4)}-12-31`;
  } else if (params.startDate && params.endDate && DATE_RE.test(params.startDate) && DATE_RE.test(params.endDate)) {
    startDate = params.startDate;
    endDate = params.endDate;
  } else {
    const mo = getMonthDateRange(todayDate);
    startDate = mo.startDate;
    endDate = mo.endDate;
  }

  const [scheduledRows, sessionRows, feedbackRows, alertRows, raceRows] =
    await Promise.all([
      db.runningScheduledWorkout.findMany({
        where: {
          trainerId,
          studentId,
          ...(params.rangeType === "CYCLE" && params.cycleName
            ? { cycleName: params.cycleName }
            : { scheduledDate: { gte: startDate, lte: endDate } }),
          isRestDay: false,
        },
        include: {
          group: { select: { name: true } },
          sessions: { select: { id: true, status: true } },
        },
        orderBy: { scheduledDate: "asc" },
      }),
      db.runningSession.findMany({
        where: {
          trainerId,
          studentId,
          status: "COMPLETED",
          localDate: { gte: startDate, lte: endDate },
        },
        include: { runningFeedback: true },
        orderBy: { startedAt: "desc" },
      }),
      db.runningSessionFeedback.findMany({
        where: {
          trainerId,
          studentId,
          createdAt: {
            gte: new Date(`${startDate}T00:00:00Z`),
            lte: new Date(`${endDate}T23:59:59Z`),
          },
        },
        include: { student: { include: { user: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
      }),
      db.runningAlert.findMany({
        where: {
          trainerId,
          studentId,
          createdAt: {
            gte: new Date(`${startDate}T00:00:00Z`),
            lte: new Date(`${endDate}T23:59:59Z`),
          },
        },
        include: { student: { include: { user: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
      }),
      listRaceGoals(trainerId, studentId),
    ]);

  const plannedKm = Number(
    scheduledRows.reduce((s, r) => s + (r.targetDistanceKm ?? 0), 0).toFixed(2),
  );
  const actualKm = Number(
    sessionRows.reduce((s, r) => s + r.distanceKm, 0).toFixed(2),
  );
  let totalActiveSeconds = 0;
  let validDist = 0;
  let validSec = 0;

  const weekMap = new Map<
    string,
    { plannedKm: number; actualKm: number; sec: number; sessions: number }
  >();

  for (const w of scheduledRows) {
    const wk = getWeekDateRange(w.scheduledDate).startDate;
    const entry = weekMap.get(wk) ?? { plannedKm: 0, actualKm: 0, sec: 0, sessions: 0 };
    entry.plannedKm += w.targetDistanceKm ?? 0;
    weekMap.set(wk, entry);
  }
  for (const s of sessionRows) {
    const activeSec = s.activeDurationSeconds > 0 ? s.activeDurationSeconds : s.durationSeconds;
    totalActiveSeconds += activeSec;
    if (s.dataReliabilityFlag !== "ANOMALY_REVIEW") {
      validDist += s.distanceKm;
      validSec += activeSec;
    }
    const wk = getWeekDateRange(s.localDate).startDate;
    const entry = weekMap.get(wk) ?? { plannedKm: 0, actualKm: 0, sec: 0, sessions: 0 };
    entry.actualKm += s.distanceKm;
    entry.sec += activeSec;
    entry.sessions += 1;
    weekMap.set(wk, entry);
  }

  const completedWorkouts = scheduledRows.filter((w) => w.status === "COMPLETED").length;
  const partialWorkouts = scheduledRows.filter((w) => w.status === "PARTIAL").length;
  const missedWorkouts = scheduledRows.filter(
    (w) => w.status === "MISSED" || (w.status === "SCHEDULED" && w.scheduledDate < todayDate),
  ).length;

  const diffAvg =
    feedbackRows.length > 0
      ? Number(
          (
            feedbackRows.reduce((s, f) => s + difficultyScore(f.difficultyLevel), 0) /
            feedbackRows.length
          ).toFixed(2),
        )
      : null;

  const hardestRuns = sessionRows
    .filter(
      (s) =>
        s.runningFeedback &&
        (s.runningFeedback.difficultyLevel === "HARD" ||
          s.runningFeedback.difficultyLevel === "VERY_HARD"),
    )
    .slice(0, 8)
    .map(serializeSession);

  const incompleteWorkouts = scheduledRows
    .filter(
      (w) =>
        w.status === "PARTIAL" ||
        w.status === "MISSED" ||
        (w.status === "SCHEDULED" && w.scheduledDate < todayDate),
    )
    .map((r) => serializeScheduledWorkout(r, todayDate));

  return {
    student: {
      id: student.id,
      name: student.user.name,
      email: student.user.email,
      goal: student.goal,
    },
    rangeType: params.rangeType,
    startDate,
    endDate,
    cycleName: params.cycleName ?? null,
    summary: {
      plannedWorkouts: scheduledRows.length,
      completedWorkouts,
      partialWorkouts,
      missedWorkouts,
      plannedKm,
      actualKm,
      adherencePercent:
        plannedKm > 0 ? Math.round((actualKm / plannedKm) * 100) : null,
      totalActiveSeconds,
      averagePaceSecPerKm: computePaceSecPerKm(validDist, validSec),
      averageDifficultyScore: diffAvg,
    },
    weeklyVolume: Array.from(weekMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([weekStart, v]) => ({
        weekStart,
        label: `${weekStart.slice(8, 10)}/${weekStart.slice(5, 7)}`,
        plannedKm: Number(v.plannedKm.toFixed(2)),
        actualKm: Number(v.actualKm.toFixed(2)),
        sessions: v.sessions,
        averagePaceSecPerKm: computePaceSecPerKm(v.actualKm, v.sec),
      })),
    hardestRuns,
    incompleteWorkouts,
    feedbacks: feedbackRows.map(serializeFeedback),
    sessions: sessionRows.map((s) => {
      const dto = serializeSession(s);
      // Proteção de privacidade: oculta rota privada no relatório consolidado
      return dto.routePrivate ? { ...dto, routePoints: null } : dto;
    }),
    alerts: alertRows.map(serializeAlert),
    raceGoals: raceRows,
    dataNotes:
      "Relatório calculado exclusivamente sobre registros reais. Métricas fisiológicas/biomecânicas indisponíveis permanecem nulas (nunca convertidas para zero). Anomalias aguardando revisão são excluídas do pace médio.",
  };
}

// ─── Arquitetura Fase 5: Staging / Deduplicação Externa ──────────

export async function ingestExternalActivityFixture(
  studentId: string,
  input: RunningExternalImportInput,
) {
  const { trainerId, timezone } = await getStudentRunningContext(studentId);
  const startedAt = new Date(input.startedAt);
  if (Number.isNaN(startedAt.getTime())) {
    throw new HttpError(400, "INVALID_DATE", "startedAt inválido.");
  }

  const windowStart = new Date(startedAt.getTime() - 24 * 3_600_000);
  const windowEnd = new Date(startedAt.getTime() + 24 * 3_600_000);
  const candidates = await db.runningSession.findMany({
    where: {
      studentId,
      startedAt: { gte: windowStart, lte: windowEnd },
    },
  });

  const decision = detectDuplicateExternalActivity(
    input,
    candidates.map((c) => ({
      id: c.id,
      startedAt: c.startedAt,
      distanceKm: c.distanceKm,
      durationSeconds: c.durationSeconds,
      externalProvider: c.externalProvider,
      externalActivityId: c.externalActivityId,
      hasPhysiological: Boolean(c.physiologicalJson),
      hasBiomechanics: Boolean(c.biomechanicsJson),
    })),
  );

  let sessionId = decision.matchedSessionId;
  if (decision.action === "CREATE") {
    const localDate = formatLocalDate(startedAt, timezone);
    const activeSec = input.movingDurationSeconds ?? input.durationSeconds;
    const integrity = auditSessionDataIntegrity({
      distanceKm: input.distanceKm,
      durationSeconds: input.durationSeconds,
      activeDurationSeconds: activeSec,
    });
    const created = await db.runningSession.create({
      data: {
        trainerId,
        studentId,
        localDate,
        environment: input.environment ?? "STREET",
        workoutType: input.workoutType ?? "CONTINUOUS",
        dataSource: input.provider,
        status: "COMPLETED",
        distanceKm: Number(input.distanceKm.toFixed(2)),
        durationSeconds: Math.round(input.durationSeconds),
        activeDurationSeconds: Math.round(activeSec),
        movingDurationSeconds: Math.round(activeSec),
        startedAt,
        finishedAt: new Date(startedAt.getTime() + input.durationSeconds * 1000),
        elevationGainM: input.elevationGainM ?? null,
        splitsJson: (input.splits ?? []) as unknown as Prisma.InputJsonValue,
        physiologicalJson: input.physiological
          ? (input.physiological as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        biomechanicsJson: input.biomechanics
          ? (input.biomechanics as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        dataReliabilityFlag: integrity.flag,
        anomalyReason: integrity.reason,
        externalProvider: input.provider,
        externalActivityId: input.externalActivityId,
        externalDeviceName: input.deviceName ?? null,
        syncedAt: new Date(),
        importStatus: "IMPORTED",
        notes: input.isTestFixture
          ? "[FIXTURE DE TESTE — Arquitetura Fase 5]"
          : null,
      },
    });
    sessionId = created.id;
  } else if (decision.action === "RECONCILE" && decision.matchedSessionId) {
    const target = candidates.find((c) => c.id === decision.matchedSessionId);
    if (target) {
      await db.runningSession.update({
        where: { id: target.id },
        data: {
          physiologicalJson:
            !target.physiologicalJson && input.physiological
              ? (input.physiological as unknown as Prisma.InputJsonValue)
              : undefined,
          biomechanicsJson:
            !target.biomechanicsJson && input.biomechanics
              ? (input.biomechanics as unknown as Prisma.InputJsonValue)
              : undefined,
          externalProvider: target.externalProvider ?? input.provider,
          externalActivityId: target.externalActivityId ?? input.externalActivityId,
          externalDeviceName: target.externalDeviceName ?? input.deviceName ?? null,
          syncedAt: new Date(),
          importStatus: "RECONCILED",
        },
      });
    }
  }

  const audit = await db.runningExternalSyncAudit.create({
    data: {
      studentId,
      provider: input.provider,
      externalActivityId: input.externalActivityId,
      matchedSessionId: sessionId,
      action: decision.action,
      payloadSummaryJson: {
        distanceKm: input.distanceKm,
        durationSeconds: input.durationSeconds,
        reason: decision.reason,
      },
      isTestFixture: Boolean(input.isTestFixture),
    },
  });

  return { decision, sessionId, auditId: audit.id };
}

// ─── Consulta Read-Only do Nutricionista (respeita compartilhamento) ──

export async function getNutritionistPatientRunningSummary(
  nutritionistId: string,
  studentId: string,
  actorUserId: string,
) {
  await assertNutritionistOwnsPatient(nutritionistId, studentId, actorUserId);

  const month = getMonthDateRange(formatLocalDate(new Date(), "America/Sao_Paulo"));
  const sessions = await db.runningSession.findMany({
    where: {
      studentId,
      status: "COMPLETED",
      shareWithNutritionist: true,
      localDate: { gte: month.startDate, lte: month.endDate },
    },
    select: {
      id: true,
      localDate: true,
      distanceKm: true,
      durationSeconds: true,
      workoutType: true,
      physiologicalJson: true,
    },
    orderBy: { localDate: "desc" },
  });

  const totalKm = Number(sessions.reduce((s, r) => s + r.distanceKm, 0).toFixed(2));
  const totalMinutes = Math.round(
    sessions.reduce((s, r) => s + r.durationSeconds, 0) / 60,
  );
  let totalCalories = 0;
  let calSessions = 0;
  for (const s of sessions) {
    if (s.physiologicalJson && typeof s.physiologicalJson === "object") {
      const p = s.physiologicalJson as { caloriesTotal?: number | null; caloriesActive?: number | null };
      const c = p.caloriesTotal ?? p.caloriesActive ?? null;
      if (typeof c === "number" && Number.isFinite(c)) {
        totalCalories += c;
        calSessions += 1;
      }
    }
  }

  return {
    month: month.startDate.slice(0, 7),
    sessionsCount: sessions.length,
    totalKm,
    totalMinutes,
    caloriesEstimated: calSessions > 0 ? Math.round(totalCalories) : null,
    note: "Apenas corridas com compartilhamento autorizado pelo aluno. Coordenadas GPS e detalhes privados nunca são expostos ao nutricionista.",
  };
}
