import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import {
  generateOpaqueToken,
  hashPassword,
  sha256,
  verifyPassword,
} from "@/lib/crypto";
import {
  createSessionRecord,
  revokeAllUserSessions,
  type RequestMeta,
  type SessionUser,
} from "@/lib/auth";
import { db } from "@/lib/db";
import {
  assertStudentOwnsSession,
  assertTrainerOwnsPlan,
  assertTrainerOwnsStudent,
  HttpError,
} from "@/modules/tenant/guard";

// ─── Autenticação, Convite e Reset ───────────────────────────────

export async function authenticateUser(
  email: string,
  password: string,
  meta?: RequestMeta,
): Promise<{ user: SessionUser; rawToken: string; expiresAt: Date }> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await db.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      trainerProfile: { select: { id: true } },
      studentProfile: { select: { id: true } },
    },
  });

  if (!user || !user.isActive) {
    await recordAuditLog({
      action: "LOGIN_FAILED",
      entityType: "User",
      metadata: { email: normalizedEmail, reason: "user_not_found_or_inactive" },
      ipAddress: meta?.ipAddress ?? null,
    });
    throw new HttpError(401, "INVALID_CREDENTIALS", "E-mail ou senha inválidos.");
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    await recordAuditLog({
      actorUserId: user.id,
      trainerId: user.trainerProfile?.id ?? null,
      action: "LOGIN_FAILED",
      entityType: "User",
      entityId: user.id,
      metadata: { reason: "wrong_password" },
      ipAddress: meta?.ipAddress ?? null,
    });
    throw new HttpError(401, "INVALID_CREDENTIALS", "E-mail ou senha inválidos.");
  }

  const { rawToken, expiresAt } = await createSessionRecord(user.id, meta);

  await recordAuditLog({
    actorUserId: user.id,
    trainerId: user.trainerProfile?.id ?? null,
    action: "LOGIN_SUCCESS",
    entityType: "User",
    entityId: user.id,
    ipAddress: meta?.ipAddress ?? null,
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      isActive: user.isActive,
      trainerId: user.trainerProfile?.id ?? null,
      studentId: user.studentProfile?.id ?? null,
    },
    rawToken,
    expiresAt,
  };
}

export async function createStudentInvite(params: {
  trainerId: string;
  actorUserId: string;
  email: string;
  studentName: string;
  goal?: string;
  ipAddress?: string | null;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const rawToken = generateOpaqueToken(24);
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const invite = await db.studentInvite.create({
    data: {
      trainerId: params.trainerId,
      email: normalizedEmail,
      studentName: params.studentName.trim(),
      goal: params.goal?.trim() || null,
      tokenHash,
      expiresAt,
    },
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "STUDENT_INVITE_CREATED",
    entityType: "StudentInvite",
    entityId: invite.id,
    metadata: { email: normalizedEmail, studentName: invite.studentName },
    ipAddress: params.ipAddress ?? null,
  });

  return {
    inviteId: invite.id,
    email: invite.email,
    studentName: invite.studentName,
    expiresAt: invite.expiresAt,
    rawToken,
  };
}

export async function activateStudentAccount(params: {
  token: string;
  password: string;
  lgpdConsentAccepted: boolean;
  meta?: RequestMeta;
}) {
  if (!params.lgpdConsentAccepted) {
    throw new HttpError(
      400,
      "LGPD_CONSENT_REQUIRED",
      "É necessário aceitar os termos de privacidade (LGPD) para ativar a conta.",
    );
  }

  const tokenHash = sha256(params.token.trim());
  const invite = await db.studentInvite.findUnique({
    where: { tokenHash },
  });

  if (!invite || invite.acceptedAt || invite.expiresAt.getTime() <= Date.now()) {
    throw new HttpError(
      400,
      "INVALID_OR_EXPIRED_INVITE",
      "Convite inválido ou expirado.",
    );
  }

  const existingUser = await db.user.findUnique({
    where: { email: invite.email },
  });
  if (existingUser) {
    throw new HttpError(
      409,
      "EMAIL_ALREADY_ACTIVE",
      "Já existe uma conta cadastrada com este e-mail.",
    );
  }

  const passwordHash = await hashPassword(params.password);
  const now = new Date();

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: invite.email,
        passwordHash,
        name: invite.studentName,
        role: "STUDENT",
        isActive: true,
        lgpdConsentAt: now,
      },
    });

    const studentProfile = await tx.studentProfile.create({
      data: {
        userId: user.id,
        goal: invite.goal,
      },
    });

    await tx.trainerStudent.create({
      data: {
        trainerId: invite.trainerId,
        studentId: studentProfile.id,
        status: "ACTIVE",
      },
    });

    await tx.studentInvite.update({
      where: { id: invite.id },
      data: { acceptedAt: now },
    });

    return { user, studentProfile };
  });

  const session = await createSessionRecord(created.user.id, params.meta);

  await recordAuditLog({
    actorUserId: created.user.id,
    trainerId: invite.trainerId,
    action: "STUDENT_ACCOUNT_ACTIVATED",
    entityType: "User",
    entityId: created.user.id,
    metadata: { inviteId: invite.id },
    ipAddress: params.meta?.ipAddress ?? null,
  });

  return {
    user: {
      id: created.user.id,
      email: created.user.email,
      name: created.user.name,
      role: created.user.role,
      isActive: created.user.isActive,
      trainerId: null,
      studentId: created.studentProfile.id,
    } satisfies SessionUser,
    ...session,
  };
}

export async function requestPasswordReset(
  email: string,
  ipAddress?: string | null,
): Promise<{ requested: boolean; rawToken?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await db.user.findUnique({
    where: { email: normalizedEmail },
    include: { trainerProfile: { select: { id: true } } },
  });

  if (!user || !user.isActive) {
    return { requested: true };
  }

  const rawToken = generateOpaqueToken(24);
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

  await db.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  await recordAuditLog({
    actorUserId: user.id,
    trainerId: user.trainerProfile?.id ?? null,
    action: "PASSWORD_RESET_REQUESTED",
    entityType: "User",
    entityId: user.id,
    ipAddress: ipAddress ?? null,
  });

  return { requested: true, rawToken };
}

export async function completePasswordReset(
  rawToken: string,
  newPassword: string,
  ipAddress?: string | null,
): Promise<void> {
  const tokenHash = sha256(rawToken.trim());
  const record = await db.passwordResetToken.findUnique({
    where: { tokenHash },
  });

  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
    throw new HttpError(
      400,
      "INVALID_OR_EXPIRED_TOKEN",
      "Token de recuperação inválido ou expirado.",
    );
  }

  const passwordHash = await hashPassword(newPassword);

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });
    await tx.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
  });

  await revokeAllUserSessions(record.userId);

  await recordAuditLog({
    actorUserId: record.userId,
    action: "PASSWORD_RESET_COMPLETED",
    entityType: "User",
    entityId: record.userId,
    ipAddress: ipAddress ?? null,
  });
}

// ─── Operações Multitenant do Personal ───────────────────────────

export async function listTrainerStudents(trainerId: string) {
  return db.trainerStudent.findMany({
    where: {
      trainerId,
      status: { not: "ARCHIVED" },
    },
    include: {
      student: {
        include: {
          user: {
            select: { id: true, name: true, email: true, isActive: true },
          },
          workoutPlans: {
            where: { trainerId, isActive: true },
            select: { id: true, name: true, version: true },
            take: 1,
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getTrainerStudentDetail(params: {
  trainerId: string;
  studentId: string;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  await assertTrainerOwnsStudent(
    params.trainerId,
    params.studentId,
    params.actorUserId,
    params.ipAddress,
  );

  return db.studentProfile.findUnique({
    where: { id: params.studentId },
    include: {
      user: { select: { id: true, name: true, email: true, isActive: true } },
      workoutPlans: {
        where: { trainerId: params.trainerId },
        include: {
          days: {
            orderBy: { orderIndex: "asc" },
            include: {
              exercises: {
                orderBy: { orderIndex: "asc" },
                include: { exercise: true },
              },
            },
          },
        },
      },
      workoutSessions: {
        where: { trainerId: params.trainerId },
        orderBy: { startedAt: "desc" },
        take: 10,
      },
    },
  });
}

export interface CreateWorkoutPlanInput {
  trainerId: string;
  actorUserId: string;
  studentId: string;
  name: string;
  goal?: string;
  days: Array<{
    label: string;
    name: string;
    dayOfWeek?: string;
    notes?: string;
    exercises: Array<{
      exerciseId: string;
      sets: number;
      repsRange: string;
      targetLoadKg?: number | null;
      restSeconds?: number;
      rpeTarget?: number | null;
      notes?: string;
    }>;
  }>;
  ipAddress?: string | null;
}

export async function createWorkoutPlan(input: CreateWorkoutPlanInput) {
  await assertTrainerOwnsStudent(
    input.trainerId,
    input.studentId,
    input.actorUserId,
    input.ipAddress,
  );

  const plan = await db.workoutPlan.create({
    data: {
      trainerId: input.trainerId,
      studentId: input.studentId,
      name: input.name.trim(),
      goal: input.goal?.trim() || null,
      version: 1,
      isActive: true,
      days: {
        create: input.days.map((day, dayIndex) => ({
          label: day.label.trim(),
          name: day.name.trim(),
          dayOfWeek: day.dayOfWeek?.trim() || null,
          orderIndex: dayIndex,
          notes: day.notes?.trim() || null,
          exercises: {
            create: day.exercises.map((ex, exIndex) => ({
              exerciseId: ex.exerciseId,
              orderIndex: exIndex,
              sets: ex.sets,
              repsRange: ex.repsRange.trim(),
              targetLoadKg: ex.targetLoadKg ?? null,
              restSeconds: ex.restSeconds ?? 60,
              rpeTarget: ex.rpeTarget ?? null,
              notes: ex.notes?.trim() || null,
            })),
          },
        })),
      },
    },
    include: {
      days: {
        orderBy: { orderIndex: "asc" },
        include: {
          exercises: {
            orderBy: { orderIndex: "asc" },
            include: { exercise: true },
          },
        },
      },
    },
  });

  await recordAuditLog({
    actorUserId: input.actorUserId,
    trainerId: input.trainerId,
    action: "WORKOUT_PLAN_CREATED",
    entityType: "WorkoutPlan",
    entityId: plan.id,
    metadata: { studentId: input.studentId, version: plan.version },
    ipAddress: input.ipAddress ?? null,
  });

  return plan;
}

/**
 * Atualiza um exercício prescrito na ficha e incrementa a versão do plano,
 * garantindo que sessões já executadas mantenham seu snapshot intacto.
 */
export async function updatePrescribedExercise(params: {
  trainerId: string;
  actorUserId: string;
  planId: string;
  workoutExerciseId: string;
  sets?: number;
  repsRange?: string;
  targetLoadKg?: number | null;
  restSeconds?: number;
  notes?: string;
  ipAddress?: string | null;
}) {
  const plan = await assertTrainerOwnsPlan(
    params.trainerId,
    params.planId,
    params.actorUserId,
    params.ipAddress,
  );

  const workoutExercise = await db.workoutExercise.findUnique({
    where: { id: params.workoutExerciseId },
    include: { day: true },
  });

  if (!workoutExercise || workoutExercise.day.planId !== plan.id) {
    throw new HttpError(
      404,
      "WORKOUT_EXERCISE_NOT_FOUND",
      "Exercício da ficha não encontrado.",
    );
  }

  const updated = await db.$transaction(async (tx) => {
    const updatedEx = await tx.workoutExercise.update({
      where: { id: workoutExercise.id },
      data: {
        sets: params.sets ?? workoutExercise.sets,
        repsRange: params.repsRange ?? workoutExercise.repsRange,
        targetLoadKg:
          params.targetLoadKg !== undefined
            ? params.targetLoadKg
            : workoutExercise.targetLoadKg,
        restSeconds: params.restSeconds ?? workoutExercise.restSeconds,
        notes: params.notes !== undefined ? params.notes : workoutExercise.notes,
      },
    });

    const updatedPlan = await tx.workoutPlan.update({
      where: { id: plan.id },
      data: { version: { increment: 1 },approvedForScheduledPublish:false,scheduledPublishAt:null },
    });

    return { updatedEx, updatedPlan };
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "WORKOUT_PLAN_VERSION_BUMPED",
    entityType: "WorkoutPlan",
    entityId: plan.id,
    metadata: {
      newVersion: updated.updatedPlan.version,
      workoutExerciseId: workoutExercise.id,
    },
    ipAddress: params.ipAddress ?? null,
  });

  return updated;
}

// ─── Execução de Treino do Aluno (Snapshot Imutável) ─────────────

export async function startWorkoutSessionFromDay(params: {
  studentId: string;
  actorUserId: string;
  dayId: string;
  ipAddress?: string | null;
}) {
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
      metadata: { reason: "Tentativa de iniciar ficha de outro aluno." },
      ipAddress: params.ipAddress ?? null,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_WORKOUT_DAY",
      "Você não tem permissão para iniciar esta ficha.",
    );
  }

  const snapshot = {
    planId: day.plan.id,
    planName: day.plan.name,
    planVersion: day.plan.version,
    dayId: day.id,
    dayLabel: day.label,
    dayName: day.name,
    capturedAt: new Date().toISOString(),
    exercises: day.exercises.map((item) => ({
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
    })),
  };

  const session = await db.workoutSession.create({
    data: {
      trainerId: day.plan.trainerId,
      studentId: params.studentId,
      planId: day.plan.id,
      dayId: day.id,
      planVersion: day.plan.version,
      prescriptionSnapshot: snapshot as Prisma.InputJsonValue,
      status: "IN_PROGRESS",
      exercises: {
        create: day.exercises.map((item) => ({
          exerciseId: item.exerciseId,
          exerciseNameSnapshot: item.exercise.namePt,
          muscleGroupSnapshot: item.exercise.primaryMuscle.namePt,
          equipmentSnapshot: item.exercise.equipment.namePt,
          orderIndex: item.orderIndex,
          prescribedSets: item.sets,
          prescribedReps: item.repsRange,
          prescribedTargetLoadKg: item.targetLoadKg,
          prescribedRestSeconds: item.restSeconds,
          status: "PENDING",
          notes: item.notes,
        })),
      },
    },
    include: {
      exercises: {
        orderBy: { orderIndex: "asc" },
        include: { sets: true },
      },
    },
  });

  return session;
}

export async function getStudentSessionDetail(params: {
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

  return db.workoutSession.findUnique({
    where: { id: params.sessionId },
    include: {
      exercises: {
        orderBy: { orderIndex: "asc" },
        include: { sets: { orderBy: { setNumber: "asc" } } },
      },
      feedback: true,
    },
  });
}
