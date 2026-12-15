import type { UserRole } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { getCurrentSessionUser, type SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";

export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await getCurrentSessionUser();
  if (!user) {
    throw new HttpError(401, "UNAUTHORIZED", "Autenticação necessária.");
  }
  return user;
}

export function assertRole(user: SessionUser, allowedRoles: UserRole[]): void {
  if (!allowedRoles.includes(user.role)) {
    throw new HttpError(
      403,
      "FORBIDDEN_ROLE",
      "Você não possui permissão para executar esta operação.",
    );
  }
}

export function getTrainerScopeId(user: SessionUser): string {
  assertRole(user, ["TRAINER", "ADMIN"]);
  if (!user.trainerId) {
    throw new HttpError(
      403,
      "MISSING_TRAINER_PROFILE",
      "Perfil de personal trainer não encontrado para esta conta.",
    );
  }
  return user.trainerId;
}

export function getStudentScopeId(user: SessionUser): string {
  assertRole(user, ["STUDENT"]);
  if (!user.studentId) {
    throw new HttpError(
      403,
      "MISSING_STUDENT_PROFILE",
      "Perfil de aluno não encontrado para esta conta.",
    );
  }
  return user.studentId;
}

/**
 * Garante isolamento multitenancy entre personais:
 * valida que o aluno pertence ao tenant do personal autenticado.
 */
export async function assertTrainerOwnsStudent(
  trainerId: string,
  studentId: string,
  actorUserId?: string,
  ipAddress?: string | null,
) {
  const link = await db.trainerStudent.findUnique({
    where: {
      trainerId_studentId: {
        trainerId,
        studentId,
      },
    },
  });

  if (!link || link.status === "ARCHIVED") {
    await recordAuditLog({
      actorUserId: actorUserId ?? null,
      trainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "StudentProfile",
      entityId: studentId,
      metadata: { reason: "Trainer não possui vínculo ativo com este aluno." },
      ipAddress: ipAddress ?? null,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Acesso negado a aluno fora do seu ambiente.",
    );
  }

  return link;
}

/**
 * Garante isolamento multitenancy para fichas de treino.
 */
export async function assertTrainerOwnsPlan(
  trainerId: string,
  planId: string,
  actorUserId?: string,
  ipAddress?: string | null,
) {
  const plan = await db.workoutPlan.findUnique({
    where: { id: planId },
  });

  if (!plan || plan.trainerId !== trainerId) {
    await recordAuditLog({
      actorUserId: actorUserId ?? null,
      trainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "WorkoutPlan",
      entityId: planId,
      metadata: { reason: "Ficha pertence a outro personal ou não existe." },
      ipAddress: ipAddress ?? null,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Acesso negado a ficha de treino de outro profissional.",
    );
  }

  return plan;
}

/**
 * Garante que o aluno só acessa suas próprias sessões executadas.
 */
export async function assertStudentOwnsSession(
  studentId: string,
  sessionId: string,
  actorUserId?: string,
  ipAddress?: string | null,
) {
  const session = await db.workoutSession.findUnique({
    where: { id: sessionId },
  });

  if (!session || session.studentId !== studentId) {
    await recordAuditLog({
      actorUserId: actorUserId ?? null,
      trainerId: session?.trainerId ?? null,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "WorkoutSession",
      entityId: sessionId,
      metadata: { reason: "Sessão pertence a outro aluno ou não existe." },
      ipAddress: ipAddress ?? null,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_STUDENT_RESOURCE",
      "Acesso negado a sessão de outro aluno.",
    );
  }

  return session;
}
