import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  formatLocalDate,
  getLocalDayOfWeek,
  getWeekDateRange,
  normalizeTimezone,
} from "@/lib/timezone";
import { assertTrainerOwnsStudent, HttpError } from "@/modules/tenant/guard";
import { createNotification } from "@/modules/notifications/service";
import {
  computeLiveElapsedSeconds,
  computePaceSecPerKm,
  computeSpeedKmH,
  type RunningEnvironment,
  type RunningPrescriptionDTO,
  type RunningSessionDTO,
  type RunningSessionEnvironment,
  type RunningTelemetryContract,
  type RunningWeekDayDTO,
  type StudentRunningDashboardData,
} from "./contracts";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function serializePrescription(row: {
  id: string;
  trainerId: string;
  studentId: string;
  isActive: boolean;
  dailyGoalKm: number;
  weeklyGoalKm: number;
  runDaysOfWeek: number[];
  restDaysOfWeek: number[];
  allowedEnvironment: RunningEnvironment;
  expectedDurationMin: number | null;
  targetPaceSecPerKm: number | null;
  allowMultipleSessions: boolean;
  notes: string | null;
  updatedAt: Date;
}): RunningPrescriptionDTO {
  return {
    id: row.id,
    trainerId: row.trainerId,
    studentId: row.studentId,
    isActive: row.isActive,
    dailyGoalKm: row.dailyGoalKm,
    weeklyGoalKm: row.weeklyGoalKm,
    runDaysOfWeek: row.runDaysOfWeek,
    restDaysOfWeek: row.restDaysOfWeek,
    allowedEnvironment: row.allowedEnvironment,
    expectedDurationMin: row.expectedDurationMin,
    targetPaceSecPerKm: row.targetPaceSecPerKm,
    allowMultipleSessions: row.allowMultipleSessions,
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeSession(row: {
  id: string;
  localDate: string;
  environment: RunningEnvironment;
  status: "IN_PROGRESS" | "PAUSED" | "COMPLETED" | "CANCELLED";
  distanceKm: number;
  durationSeconds: number;
  startedAt: Date;
  pausedAt: Date | null;
  accumulatedPauseSec: number;
  finishedAt: Date | null;
  notes: string | null;
  telemetryContractJson: unknown;
}): RunningSessionDTO {
  return {
    id: row.id,
    localDate: row.localDate,
    environment: row.environment,
    status: row.status,
    distanceKm: Number(row.distanceKm.toFixed(2)),
    durationSeconds: row.durationSeconds,
    startedAt: row.startedAt.toISOString(),
    pausedAt: row.pausedAt ? row.pausedAt.toISOString() : null,
    accumulatedPauseSec: row.accumulatedPauseSec,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    notes: row.notes,
    telemetry:
      row.telemetryContractJson && typeof row.telemetryContractJson === "object"
        ? (row.telemetryContractJson as RunningTelemetryContract)
        : null,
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
      orderBy: { startedAt: "desc" },
      take: 25,
    }),
  ]);

  return {
    prescription: prescription ? serializePrescription(prescription) : null,
    recentSessions: recentSessions.map(serializeSession),
  };
}

export async function upsertStudentRunningPrescription(
  trainerId: string,
  studentId: string,
  actorUserId: string,
  input: {
    dailyGoalKm: number;
    weeklyGoalKm: number;
    runDaysOfWeek: number[];
    restDaysOfWeek: number[];
    allowedEnvironment: RunningEnvironment;
    expectedDurationMin?: number | null;
    targetPaceSecPerKm?: number | null;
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
    await tx.runningPrescription.updateMany({
      where: { trainerId, studentId, isActive: true },
      data: { isActive: false },
    });

    return tx.runningPrescription.create({
      data: {
        trainerId,
        studentId,
        isActive: true,
        dailyGoalKm: Number(Math.max(0.5, Math.min(100, input.dailyGoalKm)).toFixed(2)),
        weeklyGoalKm: Number(Math.max(0.5, Math.min(500, input.weeklyGoalKm)).toFixed(2)),
        runDaysOfWeek: cleanRunDays,
        restDaysOfWeek: cleanRestDays,
        allowedEnvironment: input.allowedEnvironment,
        expectedDurationMin: input.expectedDurationMin ?? null,
        targetPaceSecPerKm: input.targetPaceSecPerKm ?? null,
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

async function getStudentRunningContext(studentId: string) {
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
      orderBy: { startedAt: "desc" },
    }),
    db.runningSession.findMany({
      where: {
        studentId,
        status: "COMPLETED",
      },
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
    clientSessionUuid?: string;
    notes?: string | null;
  },
): Promise<RunningSessionDTO> {
  if (input.clientSessionUuid) {
    const existingByUuid = await db.runningSession.findUnique({
      where: { clientSessionUuid: input.clientSessionUuid },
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

  const [prescription, existingInProgress, todayCompletedCount] = await Promise.all([
    db.runningPrescription.findFirst({
      where: { studentId, trainerId, isActive: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.runningSession.findFirst({
      where: { studentId, status: { in: ["IN_PROGRESS", "PAUSED"] } },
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
    prescription?.allowedEnvironment,
  );

  if (prescription && !prescription.allowMultipleSessions && todayCompletedCount > 0) {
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
      prescriptionId: prescription?.id ?? null,
      localDate: todayDate,
      environment: input.environment,
      status: "IN_PROGRESS",
      distanceKm: 0,
      durationSeconds: 0,
      startedAt: new Date(),
      accumulatedPauseSec: 0,
      notes: input.notes?.trim() || null,
      clientSessionUuid: input.clientSessionUuid ?? null,
      telemetryContractJson: telemetry as unknown as Prisma.InputJsonValue,
    },
  });

  return serializeSession(created);
}

export async function updateRunningSession(
  studentId: string,
  sessionId: string,
  action: "PAUSE" | "RESUME" | "FINISH" | "CANCEL",
  payload?: {
    distanceKm?: number;
    durationSeconds?: number;
    notes?: string | null;
  },
): Promise<RunningSessionDTO> {
  const session = await db.runningSession.findUnique({
    where: { id: sessionId },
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

  const pace = computePaceSecPerKm(distanceKm, finalDuration);
  const speed = computeSpeedKmH(distanceKm, finalDuration);
  const telemetry: RunningTelemetryContract = {
    source: "MANUAL_TIMER",
    deviceConnected: false,
    calculatedPaceSecPerKm: pace,
    calculatedSpeedKmH: speed,
    gpsPoints: null,
    elevationGainM: null,
    averageHeartRateBpm: null,
    cadenceSpm: null,
  };

  const updated = await db.runningSession.update({
    where: { id: sessionId },
    data: {
      status: "COMPLETED",
      distanceKm: Number(distanceKm.toFixed(2)),
      durationSeconds: finalDuration,
      pausedAt: null,
      finishedAt: now,
      notes: payload?.notes !== undefined ? payload.notes?.trim() || null : session.notes,
      telemetryContractJson: telemetry as unknown as Prisma.InputJsonValue,
    },
  });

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
}

export async function recordManualRunningSession(
  studentId: string,
  input: {
    environment: RunningSessionEnvironment;
    localDate?: string;
    distanceKm: number;
    durationSeconds: number;
    notes?: string | null;
    clientSessionUuid?: string;
  },
): Promise<RunningSessionDTO> {
  if (input.clientSessionUuid) {
    const existing = await db.runningSession.findUnique({
      where: { clientSessionUuid: input.clientSessionUuid },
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

  if (prescription && !prescription.allowMultipleSessions && existingTodayCount > 0) {
    throw new HttpError(
      409,
      "SINGLE_SESSION_ALREADY_DONE",
      "Sua prescrição atual permite apenas uma corrida diária (já registrada nesta data).",
    );
  }

  const safeDistance = Number(Math.max(0.05, Math.min(200, input.distanceKm)).toFixed(2));
  const safeDuration = Math.max(10, Math.round(input.durationSeconds));
  const now = new Date();
  const startedAt = new Date(now.getTime() - safeDuration * 1000);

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
      localDate: safeLocalDate,
      environment: input.environment,
      status: "COMPLETED",
      distanceKm: safeDistance,
      durationSeconds: safeDuration,
      startedAt,
      finishedAt: now,
      notes: input.notes?.trim() || null,
      clientSessionUuid: input.clientSessionUuid ?? null,
      telemetryContractJson: telemetry as unknown as Prisma.InputJsonValue,
    },
  });

  await maybeNotifyDailyRunningGoalCompleted(
    studentId,
    created.localDate,
    created.prescriptionId,
    created.trainerId,
  );

  return serializeSession(created);
}
