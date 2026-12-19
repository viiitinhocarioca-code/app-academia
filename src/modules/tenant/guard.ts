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

/**
 * Verifica papel primário OU perfil multiprofissional APROVADO.
 * Nunca concede acesso a perfis PENDING/SUSPENDED/INACTIVE.
 */
export function userHasApprovedRole(user: SessionUser, role: UserRole): boolean {
  if (role === "ADMIN") return user.role === "ADMIN";
  if (role === "TRAINER") {
    return Boolean(user.trainerId && user.trainerApproved !== false);
  }
  if (role === "NUTRITIONIST") {
    return Boolean(user.nutritionistId);
  }
  if (role === "MERCHANT") {
    return Boolean(user.merchantId);
  }
  if (role === "STUDENT") {
    return user.role === "STUDENT" || Boolean(user.studentId);
  }
  return user.role === role;
}

export function assertRole(user: SessionUser, allowedRoles: UserRole[]): void {
  const allowed = allowedRoles.some((role) => userHasApprovedRole(user, role));
  if (!allowed) {
    throw new HttpError(
      403,
      "FORBIDDEN_ROLE",
      "Você não possui permissão aprovada para executar esta operação.",
    );
  }
}

export function getTrainerScopeId(user: SessionUser): string {
  assertRole(user, ["TRAINER", "ADMIN"]);
  if (!user.trainerId) {
    throw new HttpError(
      403,
      "MISSING_TRAINER_PROFILE",
      "Perfil de personal trainer aprovado não encontrado para esta conta.",
    );
  }
  return user.trainerId;
}

export function getNutritionistScopeId(user: SessionUser): string {
  assertRole(user, ["NUTRITIONIST"]);
  if (!user.nutritionistId) {
    throw new HttpError(
      403,
      "MISSING_NUTRITIONIST_PROFILE",
      "Perfil de nutricionista aprovado não encontrado para esta conta.",
    );
  }
  return user.nutritionistId;
}

export function getMerchantScopeId(user: SessionUser): string {
  assertRole(user, ["MERCHANT"]);
  if (!user.merchantId) {
    throw new HttpError(
      403,
      "MISSING_MERCHANT_PROFILE",
      "Perfil de lojista aprovado não encontrado para esta conta.",
    );
  }
  return user.merchantId;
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
 * Garante isolamento multitenancy entre nutricionistas.
 */
export async function assertNutritionistOwnsPatient(
  nutritionistId: string,
  studentId: string,
  actorUserId?: string,
  ipAddress?: string | null,
) {
  const link = await db.nutritionistPatient.findUnique({
    where: {
      nutritionistId_studentId: {
        nutritionistId,
        studentId,
      },
    },
  });

  if (!link || link.status === "ARCHIVED") {
    await recordAuditLog({
      actorUserId: actorUserId ?? null,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "NutritionistPatient",
      entityId: studentId,
      metadata: {
        nutritionistId,
        reason: "Nutricionista não possui vínculo ativo com este paciente.",
      },
      ipAddress: ipAddress ?? null,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Acesso negado a paciente fora do seu ambiente.",
    );
  }

  return link;
}

/**
 * Garante isolamento multitenancy de produtos por lojista.
 */
export async function assertMerchantOwnsProduct(
  merchantId: string,
  productId: string,
  actorUserId?: string,
) {
  const product = await db.product.findUnique({
    where: { id: productId },
  });
  if (!product || product.merchantId !== merchantId) {
    await recordAuditLog({
      actorUserId: actorUserId ?? null,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "Product",
      entityId: productId,
      metadata: { merchantId, reason: "Produto pertence a outro lojista." },
    });
    throw new HttpError(
      403,
      "FORBIDDEN_MERCHANT_RESOURCE",
      "Acesso negado a produto de outra loja.",
    );
  }
  return product;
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
