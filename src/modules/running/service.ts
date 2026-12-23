import { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  formatLocalDate,
  getLocalDayOfWeek,
  getMonthDateRange,
  getWeekDateRange,
  normalizeTimezone,
} from "@/lib/timezone";
import { assertTrainerOwnsStudent, HttpError } from "@/modules/tenant/guard";
import { createNotification } from "@/modules/notifications/service";
import {
  buildPrivacySafeSharedRoute,
  type FilteredRoutePoint,
  type KmSplitDTO,
} from "./gps-engine";
import {
  auditSessionDataIntegrity,
  comparePlannedVsActual,
  expandStages,
} from "./pro-engine";
import {
  computeLiveElapsedSeconds,
  computePaceSecPerKm,
  computeSpeedKmH,
  type ActivityDataSource,
  type RunningBiomechanicsMetrics,
  type RunningDifficultyLevel,
  type RunningEnvironment,
  type RunningExecutedStageInput,
  type RunningFeedbackDTO,
  type RunningImportStatus,
  type RunningKmTargetSpec,
  type RunningPhysiologicalMetrics,
  type RunningPrescriptionDTO,
  type RunningReportDTO,
  type RunningRouteMetadata,
  type RunningSessionDTO,
  type RunningSessionEnvironment,
  type RunningStageComparisonDTO,
  type RunningStageSpec,
  type RunningStageTimesBreakdown,
  type RunningTelemetryContract,
  type RunningWeekDayDTO,
  type RunningWorkoutTemplateDTO,
  type RunningWorkoutType,
  type StudentRunningDashboardData,
} from "./contracts";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function serializeFeedback(row: {
  id: string;
  sessionId: string;
  studentId: string;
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
  trainerRepliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  student?: { user: { name: string } };
}): RunningFeedbackDTO {
  return {
    id: row.id,
    sessionId: row.sessionId,
    studentId: row.studentId,
    studentName: row.student?.user.name,
    trainerId: row.trainerId,
    difficultyLevel: row.difficultyLevel,
    rpe: row.rpe,
    completedAsPlanned: row.completedAsPlanned,
    neededExtraWalk: row.neededExtraWalk,
    paceDifficulty: row.paceDifficulty,
    feltDiscomfort: row.feltDiscomfort,
    wantsTrainerContact: row.wantsTrainerContact,
    comment: row.comment,
    trainerReply: row.trainerReply,
    trainerRepliedAt: row.trainerRepliedAt ? row.trainerRepliedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializePrescription(row: {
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
  stagesJson: unknown;
  kmTargetsJson?: unknown;
  cycleName?: string | null;
  cycleStartDate?: string | null;
  cycleEndDate?: string | null;
  rescheduleAllowed?: boolean;
  releaseDaysAhead?: number;
  version: number;
  allowMultipleSessions: boolean;
  notes: string | null;
  updatedAt: Date;
}): RunningPrescriptionDTO {
  return {
    id: row.id,
    trainerId: row.trainerId,
    studentId: row.studentId,
    isActive: row.isActive,
    title: row.title,
    goal: row.goal,
    scheduledDate: row.scheduledDate,
    workoutType: row.workoutType,
    dailyGoalKm: row.dailyGoalKm,
    weeklyGoalKm: row.weeklyGoalKm,
    runDaysOfWeek: row.runDaysOfWeek,
    restDaysOfWeek: row.restDaysOfWeek,
    allowedEnvironment: row.allowedEnvironment,
    expectedDurationMin: row.expectedDurationMin,
    targetPaceSecPerKm: row.targetPaceSecPerKm,
    paceMinSecPerKm: row.paceMinSecPerKm,
    paceMaxSecPerKm: row.paceMaxSecPerKm,
    intensityLabel: row.intensityLabel,
    targetRpe: row.targetRpe,
    stages: Array.isArray(row.stagesJson)
      ? (row.stagesJson as RunningStageSpec[])
      : [],
    kmTargets: Array.isArray(row.kmTargetsJson)
      ? (row.kmTargetsJson as RunningKmTargetSpec[])
      : [],
    cycleName: row.cycleName ?? null,
    cycleStartDate: row.cycleStartDate ?? null,
    cycleEndDate: row.cycleEndDate ?? null,
    rescheduleAllowed: row.rescheduleAllowed ?? true,
    releaseDaysAhead: row.releaseDaysAhead ?? 0,
    version: row.version,
    allowMultipleSessions: row.allowMultipleSessions,
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeSession(row: {
  id: string;
  localDate: string;
  environment: RunningEnvironment;
  workoutType: RunningWorkoutType;
  dataSource: ActivityDataSource;
  status: "IN_PROGRESS" | "PAUSED" | "COMPLETED" | "CANCELLED";
  distanceKm: number;
  durationSeconds: number;
  activeDurationSeconds: number;
  movingDurationSeconds?: number | null;
  pausedDurationSeconds?: number | null;
  autoPausedSeconds: number;
  startedAt: Date;
  pausedAt: Date | null;
  accumulatedPauseSec: number;
  finishedAt: Date | null;
  treadmillSpeedKmH: number | null;
  treadmillInclinePct: number | null;
  elevationGainM: number | null;
  routePointsJson: unknown;
  splitsJson: unknown;
  routePrivate: boolean;
  hideStartEndOnShare: boolean;
  dataQualityFlag: string;
  dataReliabilityFlag?: string;
  anomalyReason?: string | null;
  rpe: number | null;
  feedbackComment: string | null;
  linkedWorkoutDayId: string | null;
  scheduledWorkoutId?: string | null;
  stageTimesJson?: unknown;
  plannedVsActualJson?: unknown;
  physiologicalJson?: unknown;
  biomechanicsJson?: unknown;
  routeMetaJson?: unknown;
  externalProvider?: string | null;
  externalActivityId?: string | null;
  externalDeviceName?: string | null;
  importStatus?: RunningImportStatus;
  isEstimatedMetricsJson?: unknown;
  shareWithNutritionist?: boolean;
  notes: string | null;
  telemetryContractJson: unknown;
  runningFeedback?: Parameters<typeof serializeFeedback>[0] | null;
}): RunningSessionDTO {
  return {
    id: row.id,
    localDate: row.localDate,
    environment: row.environment,
    workoutType: row.workoutType,
    dataSource: row.dataSource,
    status: row.status,
    distanceKm: Number(row.distanceKm.toFixed(2)),
    durationSeconds: row.durationSeconds,
    activeDurationSeconds: row.activeDurationSeconds,
    movingDurationSeconds: row.movingDurationSeconds ?? null,
    pausedDurationSeconds: row.pausedDurationSeconds ?? null,
    autoPausedSeconds: row.autoPausedSeconds,
    startedAt: row.startedAt.toISOString(),
    pausedAt: row.pausedAt ? row.pausedAt.toISOString() : null,
    accumulatedPauseSec: row.accumulatedPauseSec,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    treadmillSpeedKmH: row.treadmillSpeedKmH,
    treadmillInclinePct: row.treadmillInclinePct,
    elevationGainM: row.elevationGainM,
    routePoints: Array.isArray(row.routePointsJson)
      ? (row.routePointsJson as FilteredRoutePoint[])
      : null,
    splits: Array.isArray(row.splitsJson) ? (row.splitsJson as KmSplitDTO[]) : [],
    routePrivate: row.routePrivate,
    hideStartEndOnShare: row.hideStartEndOnShare,
    dataQualityFlag: row.dataQualityFlag,
    dataReliabilityFlag: row.dataReliabilityFlag ?? "VERIFIED",
    anomalyReason: row.anomalyReason ?? null,
    rpe: row.rpe,
    feedbackComment: row.feedbackComment,
    linkedWorkoutDayId: row.linkedWorkoutDayId,
    scheduledWorkoutId: row.scheduledWorkoutId ?? null,
    stageTimes:
      row.stageTimesJson && typeof row.stageTimesJson === "object"
        ? (row.stageTimesJson as RunningStageTimesBreakdown)
        : null,
    plannedVsActual: Array.isArray(row.plannedVsActualJson)
      ? (row.plannedVsActualJson as RunningStageComparisonDTO[])
      : null,
    physiological:
      row.physiologicalJson && typeof row.physiologicalJson === "object"
        ? (row.physiologicalJson as RunningPhysiologicalMetrics)
        : null,
    biomechanics:
      row.biomechanicsJson && typeof row.biomechanicsJson === "object"
        ? (row.biomechanicsJson as RunningBiomechanicsMetrics)
        : null,
    routeMeta:
      row.routeMetaJson && typeof row.routeMetaJson === "object"
        ? (row.routeMetaJson as RunningRouteMetadata)
        : null,
    externalProvider: row.externalProvider ?? null,
    externalActivityId: row.externalActivityId ?? null,
    externalDeviceName: row.externalDeviceName ?? null,
    importStatus: row.importStatus ?? "LOCAL",
    isEstimatedMetrics:
      row.isEstimatedMetricsJson && typeof row.isEstimatedMetricsJson === "object"
        ? (row.isEstimatedMetricsJson as Record<string, boolean>)
        : null,
    shareWithNutritionist: row.shareWithNutritionist ?? true,
    notes: row.notes,
    telemetry:
      row.telemetryContractJson && typeof row.telemetryContractJson === "object"
        ? (row.telemetryContractJson as RunningTelemetryContract)
        : null,
    feedback: row.runningFeedback ? serializeFeedback(row.runningFeedback) : null,
  };
}

export async function getTrainerStudentRunningOverview(
  trainerId: string,
  studentId: string,
  actorUserId?: string,
) {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);

  const [prescription, recentSessions] = await Promise.all([
    db.runningPrescription.findFirst({
      where: { trainerId, studentId, isActive: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.runningSession.findMany({
      where: { trainerId, studentId },
      include: { runningFeedback: true },
      orderBy: { startedAt: "desc" },
      take: 25,
    }),
  ]);

  return {
    prescription: prescription ? serializePrescription(prescription) : null,
    recentSessions: recentSessions.map((s) => {
      const dto = serializeSession(s);
      if (dto.routePrivate) {
        return { ...dto, routePoints: null };
      }
      if (dto.hideStartEndOnShare && dto.routePoints) {
        return {
          ...dto,
          routePoints: buildPrivacySafeSharedRoute(dto.routePoints).visiblePoints,
        };
      }
      return dto;
    }),
  };
}

export async function upsertStudentRunningPrescription(
  trainerId: string,
  studentId: string,
  actorUserId: string,
  input: {
    title?: string | null;
    goal?: string | null;
    scheduledDate?: string | null;
    workoutType?: RunningWorkoutType;
    dailyGoalKm: number;
    weeklyGoalKm: number;
    runDaysOfWeek: number[];
    restDaysOfWeek: number[];
    allowedEnvironment: RunningEnvironment;
    expectedDurationMin?: number | null;
    targetPaceSecPerKm?: number | null;
    paceMinSecPerKm?: number | null;
    paceMaxSecPerKm?: number | null;
    intensityLabel?: string | null;
    targetRpe?: number | null;
    stages?: RunningStageSpec[];
    kmTargets?: RunningKmTargetSpec[];
    cycleName?: string | null;
    cycleStartDate?: string | null;
    cycleEndDate?: string | null;
    rescheduleAllowed?: boolean;
    releaseDaysAhead?: number;
    allowMultipleSessions: boolean;
    notes?: string | null;
  },
): Promise<RunningPrescriptionDTO> {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);

  const cleanRunDays = Array.from(
    new Set(input.runDaysOfWeek.filter((d) => d >= 0 && d <= 6)),
  ).sort((a, b) => a - b);
  const cleanRestDays = Array.from(
    new Set(
      input.restDaysOfWeek.filter((d) => d >= 0 && d <= 6 && !cleanRunDays.includes(d)),
    ),
  ).sort((a, b) => a - b);

  const created = await db.$transaction(async (tx) => {
    const latestPrev = await tx.runningPrescription.findFirst({
      where: { trainerId, studentId },
      orderBy: { version: "desc" },
      select: { version: true },
    });

    await tx.runningPrescription.updateMany({
      where: { trainerId, studentId, isActive: true },
      data: { isActive: false },
    });

    return tx.runningPrescription.create({
      data: {
        trainerId,
        studentId,
        isActive: true,
        title: input.title?.trim() || null,
        goal: input.goal?.trim() || null,
        scheduledDate: input.scheduledDate?.trim() || null,
        workoutType: input.workoutType ?? "CONTINUOUS",
        dailyGoalKm: Number(Math.max(0.5, Math.min(100, input.dailyGoalKm)).toFixed(2)),
        weeklyGoalKm: Number(Math.max(0.5, Math.min(500, input.weeklyGoalKm)).toFixed(2)),
        runDaysOfWeek: cleanRunDays,
        restDaysOfWeek: cleanRestDays,
        allowedEnvironment: input.allowedEnvironment,
        expectedDurationMin: input.expectedDurationMin ?? null,
        targetPaceSecPerKm: input.targetPaceSecPerKm ?? null,
        paceMinSecPerKm: input.paceMinSecPerKm ?? null,
        paceMaxSecPerKm: input.paceMaxSecPerKm ?? null,
        intensityLabel: input.intensityLabel?.trim() || null,
        targetRpe: input.targetRpe ?? null,
        stagesJson: (input.stages ?? []) as unknown as Prisma.InputJsonValue,
        kmTargetsJson: (input.kmTargets ?? []) as unknown as Prisma.InputJsonValue,
        cycleName: input.cycleName?.trim() || null,
        cycleStartDate: input.cycleStartDate?.trim() || null,
        cycleEndDate: input.cycleEndDate?.trim() || null,
        rescheduleAllowed: input.rescheduleAllowed ?? true,
        releaseDaysAhead: input.releaseDaysAhead ?? 0,
        version: (latestPrev?.version ?? 0) + 1,
        allowMultipleSessions: input.allowMultipleSessions,
        notes: input.notes?.trim() || null,
      },
    });
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "RUNNING_PRESCRIPTION_UPSERTED",
    entityType: "RunningPrescription",
    entityId: created.id,
    metadata: {
      studentId,
      dailyGoalKm: created.dailyGoalKm,
      weeklyGoalKm: created.weeklyGoalKm,
      allowedEnvironment: created.allowedEnvironment,
    },
  });

  try {
    const student = await db.studentProfile.findUnique({
      where: { id: studentId },
      select: { userId: true, timezone: true },
    });
    if (student) {
      await createNotification({
        userId: student.userId,
        trainerId,
        type: "RUNNING_SCHEDULED",
        title: "Nova programação de corrida",
        body: `Meta diária de ${created.dailyGoalKm.toFixed(1)} km e semanal de ${created.weeklyGoalKm.toFixed(1)} km definida pelo seu personal.`,
        linkUrl: "/app/corrida",
        dedupeKey: `running-rx:${created.id}`,
        timeZone: student.timezone,
      });
    }
  } catch (notifyErr) {
    console.warn("[NOTIFY_RUNNING_RX_WARNING]", notifyErr);
  }

  return serializePrescription(created);
}

export async function getStudentRunningContext(studentId: string) {
  const link = await db.trainerStudent.findFirst({
    where: { studentId, status: "ACTIVE" },
    select: {
      trainerId: true,
      student: { select: { timezone: true } },
    },
  });

  if (!link) {
    throw new HttpError(
      403,
      "STUDENT_NOT_LINKED",
      "Nenhum vínculo ativo com personal trainer encontrado.",
    );
  }

  return {
    trainerId: link.trainerId,
    timezone: normalizeTimezone(link.student.timezone),
  };
}

export async function getStudentRunningDashboard(
  studentId: string,
  anchorDate?: string,
): Promise<StudentRunningDashboardData> {
  const { trainerId, timezone } = await getStudentRunningContext(studentId);
  const todayDate =
    anchorDate && DATE_PATTERN.test(anchorDate)
      ? anchorDate
      : formatLocalDate(new Date(), timezone);
  const week = getWeekDateRange(todayDate);

  const [prescription, activeSession, historyRows] = await Promise.all([
    db.runningPrescription.findFirst({
      where: { studentId, trainerId, isActive: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.runningSession.findFirst({
      where: {
        studentId,
        status: { in: ["IN_PROGRESS", "PAUSED"] },
      },
      include: { runningFeedback: true },
      orderBy: { startedAt: "desc" },
    }),
    db.runningSession.findMany({
      where: {
        studentId,
        status: "COMPLETED",
      },
      include: { runningFeedback: true },
      orderBy: { startedAt: "desc" },
      take: 40,
    }),
  ]);

  const completedByDate = new Map<string, { totalKm: number; count: number; maxKm: number }>();
  for (const row of historyRows) {
    const entry = completedByDate.get(row.localDate) ?? {
      totalKm: 0,
      count: 0,
      maxKm: 0,
    };
    entry.totalKm += row.distanceKm;
    entry.maxKm = Math.max(entry.maxKm, row.distanceKm);
    entry.count += 1;
    completedByDate.set(row.localDate, entry);
  }

  const allowMultiple = prescription ? prescription.allowMultipleSessions : true;
  const todayStats = completedByDate.get(todayDate) ?? { totalKm: 0, count: 0, maxKm: 0 };
  const todayCompletedKm = Number(
    (allowMultiple ? todayStats.totalKm : todayStats.maxKm).toFixed(2),
  );
  const todayTargetKm = prescription?.dailyGoalKm ?? 0;
  const todayRemainingKm = Number(Math.max(0, todayTargetKm - todayCompletedKm).toFixed(2));
  const todayProgressPercent =
    todayTargetKm > 0
      ? Math.min(100, Math.round((todayCompletedKm / todayTargetKm) * 100))
      : 0;

  let weeklyCompletedKm = 0;
  const runSet = new Set(prescription?.runDaysOfWeek ?? []);
  const restSet = new Set(prescription?.restDaysOfWeek ?? []);

  const weeklyCalendar: RunningWeekDayDTO[] = week.dates.map((dateStr) => {
    const stats = completedByDate.get(dateStr) ?? { totalKm: 0, count: 0, maxKm: 0 };
    const dayKm = Number((allowMultiple ? stats.totalKm : stats.maxKm).toFixed(2));
    weeklyCompletedKm += dayKm;
    const dow = getLocalDayOfWeek(dateStr);
    return {
      localDate: dateStr,
      dayOfWeek: dow,
      isRunDay: runSet.has(dow),
      isRestDay: restSet.has(dow),
      completedKm: dayKm,
      sessionsCount: stats.count,
    };
  });

  return {
    todayDate,
    timezone,
    prescription: prescription ? serializePrescription(prescription) : null,
    activeSession: activeSession ? serializeSession(activeSession) : null,
    todayCompletedKm,
    todayTargetKm,
    todayRemainingKm,
    todayProgressPercent,
    weeklyCompletedKm: Number(weeklyCompletedKm.toFixed(2)),
    weeklyTargetKm: prescription?.weeklyGoalKm ?? 0,
    weeklyCalendar,
    history: historyRows.map(serializeSession),
  };
}

function validateEnvironmentAgainstPrescription(
  chosen: RunningSessionEnvironment,
  allowed?: RunningEnvironment,
) {
  if (!allowed || allowed === "BOTH") return;
  if (allowed !== chosen) {
    throw new HttpError(
      400,
      "RUNNING_ENV_NOT_ALLOWED",
      allowed === "STREET"
        ? "Sua prescrição atual autoriza apenas corrida na rua."
        : "Sua prescrição atual autoriza apenas corrida na esteira.",
    );
  }
}

export async function startRunningSession(
  studentId: string,
  input: {
    environment: RunningSessionEnvironment;
    workoutType?: RunningWorkoutType;
    scheduledWorkoutId?: string | null;
    linkedWorkoutDayId?: string | null;
    clientSessionUuid?: string;
    notes?: string | null;
  },
): Promise<RunningSessionDTO> {
  if (input.clientSessionUuid) {
    const existingByUuid = await db.runningSession.findUnique({
      where: { clientSessionUuid: input.clientSessionUuid },
      include: { runningFeedback: true },
    });
    if (existingByUuid) {
      if (existingByUuid.studentId !== studentId) {
        throw new HttpError(403, "TENANT_FORBIDDEN", "Sessão pertence a outro aluno.");
      }
      return serializeSession(existingByUuid);
    }
  }

  const { trainerId, timezone } = await getStudentRunningContext(studentId);
  const todayDate = formatLocalDate(new Date(), timezone);

  let scheduledWorkout: {
    id: string;
    studentId: string;
    allowedEnvironment: RunningEnvironment;
    workoutType: RunningWorkoutType;
    releaseAt: Date | null;
    lockedUntilDate: string | null;
    isRestDay: boolean;
    prescriptionId: string | null;
  } | null = null;

  if (input.scheduledWorkoutId) {
    scheduledWorkout = await db.runningScheduledWorkout.findUnique({
      where: { id: input.scheduledWorkoutId },
      select: {
        id: true,
        studentId: true,
        allowedEnvironment: true,
        workoutType: true,
        releaseAt: true,
        lockedUntilDate: true,
        isRestDay: true,
        prescriptionId: true,
      },
    });
    if (!scheduledWorkout || scheduledWorkout.studentId !== studentId) {
      throw new HttpError(403, "TENANT_FORBIDDEN", "Treino agendado não pertence a este aluno.");
    }
    if (scheduledWorkout.isRestDay) {
      throw new HttpError(400, "WORKOUT_IS_REST_DAY", "Este dia está marcado como descanso.");
    }
    const now = new Date();
    const lockedByRelease =
      scheduledWorkout.releaseAt && scheduledWorkout.releaseAt.getTime() > now.getTime();
    const lockedByDate =
      scheduledWorkout.lockedUntilDate && scheduledWorkout.lockedUntilDate > todayDate;
    if (lockedByRelease || lockedByDate) {
      throw new HttpError(
        403,
        "WORKOUT_LOCKED",
        "Esta sessão ainda está bloqueada pelo treinador e será liberada na data prevista.",
      );
    }
  }

  const [prescription, existingInProgress, todayCompletedCount] = await Promise.all([
    db.runningPrescription.findFirst({
      where: { studentId, trainerId, isActive: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.runningSession.findFirst({
      where: { studentId, status: { in: ["IN_PROGRESS", "PAUSED"] } },
      include: { runningFeedback: true },
      orderBy: { startedAt: "desc" },
    }),
    db.runningSession.count({
      where: { studentId, localDate: todayDate, status: "COMPLETED" },
    }),
  ]);

  if (existingInProgress) {
    return serializeSession(existingInProgress);
  }

  validateEnvironmentAgainstPrescription(
    input.environment,
    scheduledWorkout?.allowedEnvironment ?? prescription?.allowedEnvironment,
  );

  if (
    !scheduledWorkout &&
    prescription &&
    !prescription.allowMultipleSessions &&
    todayCompletedCount > 0
  ) {
    throw new HttpError(
      409,
      "SINGLE_SESSION_ALREADY_DONE",
      "Sua prescrição atual permite apenas uma sessão diária (já concluída hoje).",
    );
  }

  const telemetry: RunningTelemetryContract = {
    source: "MANUAL_TIMER",
    deviceConnected: false,
    calculatedPaceSecPerKm: null,
    calculatedSpeedKmH: null,
    gpsPoints: null,
    elevationGainM: null,
    averageHeartRateBpm: null,
    cadenceSpm: null,
  };

  const created = await db.runningSession.create({
    data: {
      trainerId,
      studentId,
      prescriptionId: scheduledWorkout?.prescriptionId ?? prescription?.id ?? null,
      scheduledWorkoutId: scheduledWorkout?.id ?? null,
      localDate: todayDate,
      environment: input.environment,
      workoutType:
        input.workoutType ??
        scheduledWorkout?.workoutType ??
        (input.environment === "TREADMILL"
          ? "TREADMILL"
          : prescription?.workoutType ?? "CONTINUOUS"),
      dataSource: "APP_TIMER",
      status: "IN_PROGRESS",
      distanceKm: 0,
      durationSeconds: 0,
      startedAt: new Date(),
      accumulatedPauseSec: 0,
      linkedWorkoutDayId: input.linkedWorkoutDayId ?? null,
      notes: input.notes?.trim() || null,
      clientSessionUuid: input.clientSessionUuid ?? null,
      telemetryContractJson: telemetry as unknown as Prisma.InputJsonValue,
    },
    include: { runningFeedback: true },
  });

  return serializeSession(created);
}

export async function updateRunningSession(
  studentId: string,
  sessionId: string,
  action:
    | "PAUSE"
    | "RESUME"
    | "FINISH"
    | "CANCEL"
    | "UPDATE_PRIVACY"
    | "DELETE_LOCATION_HISTORY",
  payload?: {
    distanceKm?: number;
    durationSeconds?: number;
    activeDurationSeconds?: number;
    autoPausedSeconds?: number;
    treadmillSpeedKmH?: number | null;
    treadmillInclinePct?: number | null;
    elevationGainM?: number | null;
    routePoints?: FilteredRoutePoint[] | null;
    splits?: KmSplitDTO[];
    dataQualityFlag?: string;
    rpe?: number | null;
    feedbackComment?: string | null;
    routePrivate?: boolean;
    hideStartEndOnShare?: boolean;
    shareWithNutritionist?: boolean;
    stageTimes?: RunningStageTimesBreakdown | null;
    executedStages?: RunningExecutedStageInput[];
    physiological?: Partial<RunningPhysiologicalMetrics> | null;
    biomechanics?: Partial<RunningBiomechanicsMetrics> | null;
    routeMeta?: Partial<RunningRouteMetadata> | null;
    notes?: string | null;
  },
): Promise<RunningSessionDTO> {
  const session = await db.runningSession.findUnique({
    where: { id: sessionId },
    include: {
      runningFeedback: true,
      scheduledWorkout: true,
      prescription: true,
    },
  });
  if (!session) {
    throw new HttpError(404, "RUNNING_SESSION_NOT_FOUND", "Sessão de corrida não encontrada.");
  }
  if (session.studentId !== studentId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado à sessão de corrida.");
  }

  const now = new Date();

  if (action === "PAUSE") {
    if (session.status !== "IN_PROGRESS") {
      return serializeSession(session);
    }
    const elapsed = computeLiveElapsedSeconds({
      startedAt: session.startedAt,
      pausedAt: null,
      accumulatedPauseSec: session.accumulatedPauseSec,
      status: "IN_PROGRESS",
    });
    const updated = await db.runningSession.update({
      where: { id: sessionId },
      data: {
        status: "PAUSED",
        pausedAt: now,
        durationSeconds: elapsed,
      },
      include: { runningFeedback: true },
    });
    return serializeSession(updated);
  }

  if (action === "RESUME") {
    if (session.status !== "PAUSED") {
      return serializeSession(session);
    }
    const pausedMs = session.pausedAt ? now.getTime() - session.pausedAt.getTime() : 0;
    const extraPauseSec = Math.max(0, Math.floor(pausedMs / 1000));
    const updated = await db.runningSession.update({
      where: { id: sessionId },
      data: {
        status: "IN_PROGRESS",
        pausedAt: null,
        accumulatedPauseSec: session.accumulatedPauseSec + extraPauseSec,
      },
      include: { runningFeedback: true },
    });
    return serializeSession(updated);
  }

  if (action === "CANCEL") {
    const updated = await db.runningSession.update({
      where: { id: sessionId },
      data: {
        status: "CANCELLED",
        finishedAt: now,
      },
      include: { runningFeedback: true },
    });
    return serializeSession(updated);
  }

  if (action === "UPDATE_PRIVACY") {
    const updated = await db.runningSession.update({
      where: { id: sessionId },
      data: {
        routePrivate: payload?.routePrivate ?? session.routePrivate,
        hideStartEndOnShare:
          payload?.hideStartEndOnShare ?? session.hideStartEndOnShare,
        shareWithNutritionist:
          payload?.shareWithNutritionist ?? session.shareWithNutritionist,
      },
      include: { runningFeedback: true },
    });
    return serializeSession(updated);
  }

  if (action === "DELETE_LOCATION_HISTORY") {
    const updated = await db.runningSession.update({
      where: { id: sessionId },
      data: {
        routePointsJson: Prisma.JsonNull,
        elevationGainM: null,
      },
      include: { runningFeedback: true },
    });
    await recordAuditLog({
      trainerId: session.trainerId,
      action: "RUNNING_LOCATION_HISTORY_DELETED",
      entityType: "RunningSession",
      entityId: sessionId,
      metadata: { studentId },
    });
    return serializeSession(updated);
  }

  // FINISH
  const distanceKm = Number(payload?.distanceKm ?? session.distanceKm);
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    throw new HttpError(
      400,
      "RUNNING_DISTANCE_REQUIRED",
      "Informe a distância percorrida (km) para finalizar a corrida.",
    );
  }

  const computedDuration = computeLiveElapsedSeconds({
    startedAt: session.startedAt,
    pausedAt: session.pausedAt,
    accumulatedPauseSec: session.accumulatedPauseSec,
    finishedAt: now,
    status: session.status,
  });
  const finalDuration =
    payload?.durationSeconds !== undefined && payload.durationSeconds > 0
      ? Math.round(payload.durationSeconds)
      : Math.max(1, computedDuration);

  const isTreadmill = session.environment === "TREADMILL";
  const safeRoutePoints =
    !isTreadmill && Array.isArray(payload?.routePoints) && payload.routePoints.length > 0
      ? payload.routePoints
      : null;
  const safeElevationGain =
    !isTreadmill && payload?.elevationGainM !== undefined
      ? payload.elevationGainM
      : null;
  const safeActiveDuration =
    payload?.activeDurationSeconds !== undefined && payload.activeDurationSeconds > 0
      ? Math.round(payload.activeDurationSeconds)
      : finalDuration;
  const safeAutoPaused = Math.max(0, Math.round(payload?.autoPausedSeconds ?? 0));
  const pausedDurationSeconds = Math.max(
    0,
    session.accumulatedPauseSec + safeAutoPaused,
  );
  const dataSource: ActivityDataSource = safeRoutePoints ? "APP_GPS" : "APP_TIMER";

  const integrity = auditSessionDataIntegrity({
    distanceKm,
    durationSeconds: finalDuration,
    activeDurationSeconds: safeActiveDuration,
    treadmillSpeedKmH: isTreadmill ? payload?.treadmillSpeedKmH : null,
  });

  // Planejado vs Realizado por etapa
  let plannedVsActual: RunningStageComparisonDTO[] | null = null;
  const sourceStagesRaw =
    session.scheduledWorkout?.stagesJson ?? session.prescription?.stagesJson;
  if (
    Array.isArray(sourceStagesRaw) &&
    sourceStagesRaw.length > 0 &&
    Array.isArray(payload?.executedStages)
  ) {
    const expanded = expandStages(sourceStagesRaw as unknown as RunningStageSpec[]);
    plannedVsActual = comparePlannedVsActual(expanded, payload.executedStages);
  }

  const pace = computePaceSecPerKm(distanceKm, safeActiveDuration);
  const speed = computeSpeedKmH(distanceKm, safeActiveDuration);
  const telemetry: RunningTelemetryContract = {
    source: safeRoutePoints ? "APP_GPS" : "MANUAL_TIMER",
    deviceConnected: false,
    calculatedPaceSecPerKm: pace,
    calculatedSpeedKmH: speed,
    gpsPoints: null,
    elevationGainM: safeElevationGain,
    averageHeartRateBpm: null,
    cadenceSpm: null,
  };

  const updated = await db.runningSession.update({
    where: { id: sessionId },
    data: {
      status: "COMPLETED",
      dataSource,
      distanceKm: Number(distanceKm.toFixed(2)),
      durationSeconds: finalDuration,
      activeDurationSeconds: safeActiveDuration,
      movingDurationSeconds: safeActiveDuration,
      pausedDurationSeconds,
      autoPausedSeconds: safeAutoPaused,
      pausedAt: null,
      finishedAt: now,
      treadmillSpeedKmH: isTreadmill ? (payload?.treadmillSpeedKmH ?? null) : null,
      treadmillInclinePct: isTreadmill ? (payload?.treadmillInclinePct ?? null) : null,
      elevationGainM: safeElevationGain,
      routePointsJson: safeRoutePoints
        ? (safeRoutePoints as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      splitsJson: (payload?.splits ?? []) as unknown as Prisma.InputJsonValue,
      stageTimesJson: payload?.stageTimes
        ? (payload.stageTimes as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      plannedVsActualJson: plannedVsActual
        ? (plannedVsActual as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      physiologicalJson: payload?.physiological
        ? (payload.physiological as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      biomechanicsJson: payload?.biomechanics
        ? (payload.biomechanics as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      routeMetaJson: payload?.routeMeta
        ? (payload.routeMeta as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      dataQualityFlag: payload?.dataQualityFlag || "COMPLETE",
      dataReliabilityFlag: integrity.flag,
      anomalyReason: integrity.reason,
      rpe: payload?.rpe ?? null,
      feedbackComment: payload?.feedbackComment?.trim() || null,
      notes: payload?.notes !== undefined ? payload.notes?.trim() || null : session.notes,
      telemetryContractJson: telemetry as unknown as Prisma.InputJsonValue,
    },
    include: { runningFeedback: true },
  });

  // Atualiza status do treino agendado vinculado sem duplicar
  if (session.scheduledWorkoutId && session.scheduledWorkout) {
    const targetKm = session.scheduledWorkout.targetDistanceKm;
    const isPartial =
      (targetKm !== null && targetKm > 0 && distanceKm < targetKm * 0.85) ||
      (plannedVsActual?.some((s) => s.status === "SKIPPED" || s.status === "PARTIAL") ??
        false);

    await db.runningScheduledWorkout.update({
      where: { id: session.scheduledWorkoutId },
      data: { status: isPartial ? "PARTIAL" : "COMPLETED" },
    });

    if (isPartial) {
      await db.runningAlert.create({
        data: {
          trainerId: session.trainerId,
          studentId,
          sessionId: updated.id,
          alertType: "PARTIAL_RUN",
          severity: "WARNING",
          reason: `Treino "${session.scheduledWorkout.title}" concluído parcialmente (${distanceKm.toFixed(2)} km${targetKm ? ` de ${targetKm.toFixed(2)} km previstos` : ""}).`,
        },
      });
    } else if (
      targetKm !== null &&
      targetKm > 0 &&
      Math.abs(distanceKm - targetKm) / targetKm > 0.2
    ) {
      await db.runningAlert.create({
        data: {
          trainerId: session.trainerId,
          studentId,
          sessionId: updated.id,
          alertType: "DISTANCE_DEVIATION",
          severity: "INFO",
          reason: `Distância realizada (${distanceKm.toFixed(2)} km) divergiu da prescrita (${targetKm.toFixed(2)} km).`,
        },
      });
    }

    if (
      session.scheduledWorkout.paceMinSecPerKm &&
      session.scheduledWorkout.paceMaxSecPerKm &&
      pace !== null &&
      (pace < session.scheduledWorkout.paceMinSecPerKm ||
        pace > session.scheduledWorkout.paceMaxSecPerKm)
    ) {
      await db.runningAlert.create({
        data: {
          trainerId: session.trainerId,
          studentId,
          sessionId: updated.id,
          alertType: "PACE_OUT_OF_RANGE",
          severity: "INFO",
          reason: "Pace médio realizado ficou fora da faixa planejada pelo treinador.",
        },
      });
    }
  }

  await maybeNotifyDailyRunningGoalCompleted(
    studentId,
    updated.localDate,
    updated.prescriptionId,
    updated.trainerId,
  );

  return serializeSession(updated);
}

async function maybeNotifyDailyRunningGoalCompleted(
  studentId: string,
  localDate: string,
  prescriptionId: string | null,
  trainerId: string,
) {
  try {
    const prescription = prescriptionId
      ? await db.runningPrescription.findUnique({ where: { id: prescriptionId } })
      : await db.runningPrescription.findFirst({
          where: { studentId, trainerId, isActive: true },
          orderBy: { updatedAt: "desc" },
        });
    if (!prescription || prescription.dailyGoalKm <= 0) return;

    const completedRuns = await db.runningSession.findMany({
      where: { studentId, localDate, status: "COMPLETED" },
      select: { distanceKm: true },
    });
    const totalKm = completedRuns.reduce((acc, r) => acc + r.distanceKm, 0);
    if (totalKm < prescription.dailyGoalKm) return;

    const student = await db.studentProfile.findUnique({
      where: { id: studentId },
      select: { userId: true, timezone: true },
    });
    if (!student) return;

    await createNotification({
      userId: student.userId,
      trainerId,
      type: "RUNNING_GOAL_COMPLETED",
      title: "Meta de corrida concluída!",
      body: `Você completou ${totalKm.toFixed(2)} km hoje (meta diária de ${prescription.dailyGoalKm.toFixed(1)} km).`,
      linkUrl: "/app/corrida",
      dedupeKey: `running-goal:${studentId}:${localDate}`,
      timeZone: student.timezone,
    });
  } catch (notifyErr) {
    console.warn("[NOTIFY_RUNNING_GOAL_WARNING]", notifyErr);
  }

  try {
    const { evaluateStudentGamification } = await import(
      "@/modules/gamification/service"
    );
    await evaluateStudentGamification(studentId, { notify: true });
  } catch (gamErr) {
    console.warn("[GAMIFICATION_RUN_WARNING]", gamErr);
  }
}

export async function recordManualRunningSession(
  studentId: string,
  input: {
    environment: RunningSessionEnvironment;
    workoutType?: RunningWorkoutType;
    scheduledWorkoutId?: string | null;
    localDate?: string;
    distanceKm: number;
    durationSeconds: number;
    treadmillSpeedKmH?: number | null;
    treadmillInclinePct?: number | null;
    rpe?: number | null;
    feedbackComment?: string | null;
    linkedWorkoutDayId?: string | null;
    notes?: string | null;
    clientSessionUuid?: string;
  },
): Promise<RunningSessionDTO> {
  if (input.clientSessionUuid) {
    const existing = await db.runningSession.findUnique({
      where: { clientSessionUuid: input.clientSessionUuid },
      include: { runningFeedback: true },
    });
    if (existing) {
      if (existing.studentId !== studentId) {
        throw new HttpError(403, "TENANT_FORBIDDEN", "Sessão pertence a outro aluno.");
      }
      return serializeSession(existing);
    }
  }

  const { trainerId, timezone } = await getStudentRunningContext(studentId);
  const safeLocalDate =
    input.localDate && DATE_PATTERN.test(input.localDate)
      ? input.localDate
      : formatLocalDate(new Date(), timezone);

  const [prescription, existingTodayCount] = await Promise.all([
    db.runningPrescription.findFirst({
      where: { studentId, trainerId, isActive: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.runningSession.count({
      where: { studentId, localDate: safeLocalDate, status: "COMPLETED" },
    }),
  ]);

  validateEnvironmentAgainstPrescription(
    input.environment,
    prescription?.allowedEnvironment,
  );

  if (
    !input.scheduledWorkoutId &&
    prescription &&
    !prescription.allowMultipleSessions &&
    existingTodayCount > 0
  ) {
    throw new HttpError(
      409,
      "SINGLE_SESSION_ALREADY_DONE",
      "Sua prescrição atual permite apenas uma corrida diária (já registrada nesta data).",
    );
  }

  const safeDistance = Number(Math.max(0.05, Math.min(250, input.distanceKm)).toFixed(2));
  const safeDuration = Math.max(10, Math.round(input.durationSeconds));
  const now = new Date();
  const startedAt = new Date(now.getTime() - safeDuration * 1000);

  const integrity = auditSessionDataIntegrity({
    distanceKm: safeDistance,
    durationSeconds: safeDuration,
    treadmillSpeedKmH:
      input.environment === "TREADMILL" ? input.treadmillSpeedKmH : null,
  });

  const telemetry: RunningTelemetryContract = {
    source: "MANUAL_LOG",
    deviceConnected: false,
    calculatedPaceSecPerKm: computePaceSecPerKm(safeDistance, safeDuration),
    calculatedSpeedKmH: computeSpeedKmH(safeDistance, safeDuration),
    gpsPoints: null,
    elevationGainM: null,
    averageHeartRateBpm: null,
    cadenceSpm: null,
  };

  const created = await db.runningSession.create({
    data: {
      trainerId,
      studentId,
      prescriptionId: prescription?.id ?? null,
      scheduledWorkoutId: input.scheduledWorkoutId ?? null,
      localDate: safeLocalDate,
      environment: input.environment,
      workoutType:
        input.workoutType ??
        (input.environment === "TREADMILL"
          ? "TREADMILL"
          : prescription?.workoutType ?? "CONTINUOUS"),
      dataSource: "MANUAL_LOG",
      status: "COMPLETED",
      distanceKm: safeDistance,
      durationSeconds: safeDuration,
      activeDurationSeconds: safeDuration,
      movingDurationSeconds: safeDuration,
      startedAt,
      finishedAt: now,
      treadmillSpeedKmH:
        input.environment === "TREADMILL" ? (input.treadmillSpeedKmH ?? null) : null,
      treadmillInclinePct:
        input.environment === "TREADMILL" ? (input.treadmillInclinePct ?? null) : null,
      dataReliabilityFlag: integrity.flag,
      anomalyReason: integrity.reason,
      rpe: input.rpe ?? null,
      feedbackComment: input.feedbackComment?.trim() || null,
      linkedWorkoutDayId: input.linkedWorkoutDayId ?? null,
      notes: input.notes?.trim() || null,
      clientSessionUuid: input.clientSessionUuid ?? null,
      telemetryContractJson: telemetry as unknown as Prisma.InputJsonValue,
    },
    include: { runningFeedback: true },
  });

  if (input.scheduledWorkoutId) {
    const sched = await db.runningScheduledWorkout.findUnique({
      where: { id: input.scheduledWorkoutId },
    });
    if (sched && sched.studentId === studentId) {
      const isPartial =
        sched.targetDistanceKm !== null &&
        sched.targetDistanceKm > 0 &&
        safeDistance < sched.targetDistanceKm * 0.85;
      await db.runningScheduledWorkout.update({
        where: { id: sched.id },
        data: { status: isPartial ? "PARTIAL" : "COMPLETED" },
      });
    }
  }

  await maybeNotifyDailyRunningGoalCompleted(
    studentId,
    created.localDate,
    created.prescriptionId,
    created.trainerId,
  );

  return serializeSession(created);
}

// ─── Modelos Reutilizáveis de Corrida (Treinador) ────────────────

function serializeTemplate(row: {
  id: string;
  trainerId: string;
  name: string;
  description: string | null;
  workoutType: RunningWorkoutType;
  defaultEnvironment: RunningEnvironment;
  estimatedDistanceKm: number | null;
  estimatedDurationMin: number | null;
  stagesJson: unknown;
  updatedAt: Date;
}): RunningWorkoutTemplateDTO {
  return {
    id: row.id,
    trainerId: row.trainerId,
    name: row.name,
    description: row.description,
    workoutType: row.workoutType,
    defaultEnvironment: row.defaultEnvironment,
    estimatedDistanceKm: row.estimatedDistanceKm,
    estimatedDurationMin: row.estimatedDurationMin,
    stages: Array.isArray(row.stagesJson)
      ? (row.stagesJson as RunningStageSpec[])
      : [],
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listRunningTemplates(
  trainerId: string,
): Promise<RunningWorkoutTemplateDTO[]> {
  const rows = await db.runningWorkoutTemplate.findMany({
    where: { trainerId },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map(serializeTemplate);
}

export async function createRunningTemplate(
  trainerId: string,
  actorUserId: string,
  input: {
    name: string;
    description?: string | null;
    workoutType: RunningWorkoutType;
    defaultEnvironment: RunningEnvironment;
    estimatedDistanceKm?: number | null;
    estimatedDurationMin?: number | null;
    stages: RunningStageSpec[];
  },
): Promise<RunningWorkoutTemplateDTO> {
  const created = await db.runningWorkoutTemplate.create({
    data: {
      trainerId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      workoutType: input.workoutType,
      defaultEnvironment: input.defaultEnvironment,
      estimatedDistanceKm: input.estimatedDistanceKm ?? null,
      estimatedDurationMin: input.estimatedDurationMin ?? null,
      stagesJson: input.stages as unknown as Prisma.InputJsonValue,
    },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "RUNNING_TEMPLATE_CREATED",
    entityType: "RunningWorkoutTemplate",
    entityId: created.id,
    metadata: { name: created.name, workoutType: created.workoutType },
  });

  return serializeTemplate(created);
}

export async function deleteRunningTemplate(
  trainerId: string,
  templateId: string,
  actorUserId: string,
): Promise<{ deletedId: string }> {
  const existing = await db.runningWorkoutTemplate.findUnique({
    where: { id: templateId },
  });
  if (!existing) {
    throw new HttpError(404, "RUNNING_TEMPLATE_NOT_FOUND", "Modelo não encontrado.");
  }
  if (existing.trainerId !== trainerId) {
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Acesso negado ao modelo de outro profissional.",
    );
  }
  await db.runningWorkoutTemplate.delete({ where: { id: templateId } });
  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "RUNNING_TEMPLATE_DELETED",
    entityType: "RunningWorkoutTemplate",
    entityId: templateId,
  });
  return { deletedId: templateId };
}

// ─── Relatórios e Recordes Reais de Corrida ──────────────────────

export async function getStudentRunningReport(
  studentId: string,
): Promise<RunningReportDTO> {
  const { trainerId, timezone } = await getStudentRunningContext(studentId);
  const todayDate = formatLocalDate(new Date(), timezone);
  const week = getWeekDateRange(todayDate);
  const month = getMonthDateRange(todayDate);

  const [prescription, completedRows] = await Promise.all([
    db.runningPrescription.findFirst({
      where: { studentId, trainerId, isActive: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.runningSession.findMany({
      where: { studentId, status: "COMPLETED" },
      include: { runningFeedback: true },
      orderBy: { startedAt: "desc" },
      take: 120,
    }),
  ]);

  let weeklyKm = 0;
  let monthlyKm = 0;
  let completeQualitySessions = 0;
  let partialQualitySessions = 0;
  let totalDistComplete = 0;
  let totalSecComplete = 0;

  let longestDistanceKm: number | null = null;
  let bestPaceSecPerKm: number | null = null;
  let best5kSeconds: number | null = null;
  let best10kSeconds: number | null = null;

  for (const row of completedRows) {
    if (row.localDate >= week.startDate && row.localDate <= week.endDate) {
      weeklyKm += row.distanceKm;
    }
    if (row.localDate >= month.startDate && row.localDate <= month.endDate) {
      monthlyKm += row.distanceKm;
    }

    const activeSec =
      row.activeDurationSeconds > 0 ? row.activeDurationSeconds : row.durationSeconds;

    const isReliable =
      row.dataQualityFlag === "COMPLETE" &&
      row.dataReliabilityFlag !== "ANOMALY_REVIEW";

    if (isReliable) {
      completeQualitySessions += 1;
      totalDistComplete += row.distanceKm;
      totalSecComplete += activeSec;

      if (longestDistanceKm === null || row.distanceKm > longestDistanceKm) {
        longestDistanceKm = Number(row.distanceKm.toFixed(2));
      }
      const pace = computePaceSecPerKm(row.distanceKm, activeSec);
      if (pace && (bestPaceSecPerKm === null || pace < bestPaceSecPerKm)) {
        bestPaceSecPerKm = pace;
      }
      if (row.distanceKm >= 5 && row.distanceKm <= 5.5) {
        if (best5kSeconds === null || activeSec < best5kSeconds) {
          best5kSeconds = activeSec;
        }
      }
      if (row.distanceKm >= 10 && row.distanceKm <= 10.5) {
        if (best10kSeconds === null || activeSec < best10kSeconds) {
          best10kSeconds = activeSec;
        }
      }
    } else {
      partialQualitySessions += 1;
    }
  }

  const weeklyGoalKm = prescription?.weeklyGoalKm ?? 0;
  const roundedWeekly = Number(weeklyKm.toFixed(2));
  const adherencePercent =
    weeklyGoalKm > 0
      ? Math.round((roundedWeekly / weeklyGoalKm) * 100)
      : null;

  return {
    summary: {
      weeklyKm: roundedWeekly,
      monthlyKm: Number(monthlyKm.toFixed(2)),
      totalCompletedSessions: completedRows.length,
      completeQualitySessions,
      partialQualitySessions,
      averagePaceSecPerKm: computePaceSecPerKm(totalDistComplete, totalSecComplete),
    },
    prescribedVsActual: {
      weeklyGoalKm,
      weeklyCompletedKm: roundedWeekly,
      adherencePercent,
    },
    records: {
      longestDistanceKm,
      bestPaceSecPerKm,
      best5kSeconds,
      best10kSeconds,
      notes:
        partialQualitySessions > 0
          ? `${partialQualitySessions} corrida(s) com perda parcial de sinal ou sinalizadas para revisão de integridade foram excluídas dos recordes pessoais.`
          : "Recordes calculados exclusivamente sobre sessões completas e verificadas.",
    },
    recentSessions: completedRows.slice(0, 30).map(serializeSession),
  };
}
