import crypto from "node:crypto";
import type { UserRole } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { generateOpaqueToken, hashPassword, sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import {
  assertCanAddActivePatient,
  assertCanAddActiveStudent,
} from "@/modules/billing/entitlements";
import { HttpError } from "@/modules/tenant/guard";

export type ProfessionalModality = "TRAINER" | "NUTRITIONIST" | "MERCHANT";

function generateInviteCode(prefix: string): string {
  // 48 bits de entropia (12 hex chars) contra enumeração/brute-force
  return `${prefix}-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
}

/**
 * Cadastro multiprofissional unificado (suporta todas as 7 combinações).
 * Todos os perfis iniciam como PENDING até verificação/aprovação do administrador.
 */
export async function registerProfessionalAccount(input: {
  name: string;
  email: string;
  password: string;
  modalities: ProfessionalModality[];
  cref?: string | null;
  crn?: string | null;
  brandName?: string | null;
  clinicName?: string | null;
  businessName?: string | null;
  documentNumber?: string | null;
  city?: string | null;
  state?: string | null;
  whatsapp?: string | null;
  lgpdConsent: boolean;
  ipAddress?: string | null;
}) {
  if (!input.lgpdConsent) {
    throw new HttpError(
      400,
      "LGPD_CONSENT_REQUIRED",
      "É necessário aceitar os termos de privacidade (LGPD) para criar a conta.",
    );
  }
  const uniqueModalities = Array.from(new Set(input.modalities));
  if (uniqueModalities.length === 0) {
    throw new HttpError(
      400,
      "MODALITY_REQUIRED",
      "Selecione pelo menos uma modalidade profissional.",
    );
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await db.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new HttpError(
      409,
      "EMAIL_ALREADY_EXISTS",
      "Já existe uma conta cadastrada com este e-mail.",
    );
  }

  const passwordHash = await hashPassword(input.password);
  const primaryRole: UserRole = uniqueModalities.includes("TRAINER")
    ? "TRAINER"
    : uniqueModalities.includes("NUTRITIONIST")
      ? "NUTRITIONIST"
      : "MERCHANT";

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: primaryRole,
        isActive: true,
        lgpdConsentAt: new Date(),
      },
    });

    const createdProfiles: string[] = [];
    if (uniqueModalities.includes("TRAINER")) {
      await tx.trainerProfile.create({
        data: {
          userId: user.id,
          cref: input.cref?.trim() || null,
          brandName: input.brandName?.trim() || `${input.name.trim()} Personal`,
          approvalStatus: "PENDING",
          enabledModules: ["TRAINING"],
        },
      });
      createdProfiles.push("TRAINER");
    }
    if (uniqueModalities.includes("NUTRITIONIST")) {
      await tx.nutritionistProfile.create({
        data: {
          userId: user.id,
          crn: input.crn?.trim() || null,
          clinicName: input.clinicName?.trim() || `${input.name.trim()} Nutrição`,
          approvalStatus: "PENDING",
          enabledModules: ["NUTRITION"],
        },
      });
      createdProfiles.push("NUTRITIONIST");
    }
    if (uniqueModalities.includes("MERCHANT")) {
      await tx.merchantProfile.create({
        data: {
          userId: user.id,
          businessName: input.businessName?.trim() || input.name.trim(),
          documentNumber: input.documentNumber?.trim() || null,
          city: input.city?.trim() || null,
          state: input.state?.trim() || null,
          whatsapp: input.whatsapp?.trim() || null,
          approvalStatus: "PENDING",
        },
      });
      createdProfiles.push("MERCHANT");
    }

    return { user, createdProfiles };
  });

  await recordAuditLog({
    actorUserId: created.user.id,
    action: "PROFESSIONAL_REGISTRATION_REQUESTED",
    entityType: "User",
    entityId: created.user.id,
    metadata: { modalities: created.createdProfiles, status: "PENDING" },
    ipAddress: input.ipAddress ?? null,
  });

  return {
    userId: created.user.id,
    email: created.user.email,
    name: created.user.name,
    primaryRole: created.user.role,
    requestedModalities: created.createdProfiles,
    approvalStatus: "PENDING",
  };
}

/**
 * Permite habilitar uma nova modalidade profissional na mesma conta existente (inicia PENDING).
 */
export async function requestAdditionalModality(params: {
  userId: string;
  modality: ProfessionalModality;
  cref?: string | null;
  crn?: string | null;
  businessName?: string | null;
  clinicName?: string | null;
  brandName?: string | null;
}) {
  if (params.modality === "TRAINER") {
    const exists = await db.trainerProfile.findUnique({ where: { userId: params.userId } });
    if (exists) {
      return { modality: "TRAINER", approvalStatus: exists.approvalStatus, alreadyExists: true };
    }
    const created = await db.trainerProfile.create({
      data: {
        userId: params.userId,
        cref: params.cref?.trim() || null,
        brandName: params.brandName?.trim() || null,
        approvalStatus: "PENDING",
      },
    });
    await recordAuditLog({
      actorUserId: params.userId,
      action: "ADDITIONAL_MODALITY_REQUESTED",
      entityType: "TrainerProfile",
      entityId: created.id,
    });
    return { modality: "TRAINER", approvalStatus: created.approvalStatus, alreadyExists: false };
  }

  if (params.modality === "NUTRITIONIST") {
    const exists = await db.nutritionistProfile.findUnique({ where: { userId: params.userId } });
    if (exists) {
      return {
        modality: "NUTRITIONIST",
        approvalStatus: exists.approvalStatus,
        alreadyExists: true,
      };
    }
    const created = await db.nutritionistProfile.create({
      data: {
        userId: params.userId,
        crn: params.crn?.trim() || null,
        clinicName: params.clinicName?.trim() || null,
        approvalStatus: "PENDING",
      },
    });
    await recordAuditLog({
      actorUserId: params.userId,
      action: "ADDITIONAL_MODALITY_REQUESTED",
      entityType: "NutritionistProfile",
      entityId: created.id,
    });
    return {
      modality: "NUTRITIONIST",
      approvalStatus: created.approvalStatus,
      alreadyExists: false,
    };
  }

  const exists = await db.merchantProfile.findUnique({ where: { userId: params.userId } });
  if (exists) {
    return { modality: "MERCHANT", approvalStatus: exists.approvalStatus, alreadyExists: true };
  }
  const created = await db.merchantProfile.create({
    data: {
      userId: params.userId,
      businessName: params.businessName?.trim() || "Minha Loja",
      approvalStatus: "PENDING",
    },
  });
  await recordAuditLog({
    actorUserId: params.userId,
    action: "ADDITIONAL_MODALITY_REQUESTED",
    entityType: "MerchantProfile",
    entityId: created.id,
  });
  return { modality: "MERCHANT", approvalStatus: created.approvalStatus, alreadyExists: false };
}

export async function createProfessionalStudentInvite(params: {
  actorUserId: string;
  modality: "TRAINER" | "NUTRITIONIST";
  trainerId?: string | null;
  nutritionistId?: string | null;
  email?: string | null;
}) {
  const prefix = params.modality === "NUTRITIONIST" ? "NUTRI" : "PERS";
  const inviteCode = generateInviteCode(prefix);
  const rawToken = generateOpaqueToken(24);
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const created = await db.professionalInvite.create({
    data: {
      modality: params.modality,
      trainerId: params.modality === "TRAINER" ? params.trainerId ?? null : null,
      nutritionistId:
        params.modality === "NUTRITIONIST" ? params.nutritionistId ?? null : null,
      email: params.email?.trim().toLowerCase() || null,
      inviteCode,
      tokenHash,
      expiresAt,
    },
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: created.trainerId,
    action: "PROFESSIONAL_INVITE_CREATED",
    entityType: "ProfessionalInvite",
    entityId: created.id,
    metadata: { modality: created.modality, inviteCode: created.inviteCode },
  });

  return {
    id: created.id,
    modality: created.modality,
    inviteCode: created.inviteCode,
    expiresAt: created.expiresAt.toISOString(),
  };
}

/**
 * Permite que um aluno já existente aceite vínculo com Personal ou Nutricionista via código.
 * O aluno pode manter vínculos simultâneos com Personal e Nutricionista na mesma conta.
 */
export async function acceptProfessionalInviteByStudent(params: {
  studentId: string;
  studentUserId: string;
  inviteCode: string;
}) {
  const code = params.inviteCode.trim().toUpperCase();
  const [invite, studentUser] = await Promise.all([
    db.professionalInvite.findUnique({
      where: { inviteCode: code },
    }),
    db.user.findUnique({
      where: { id: params.studentUserId },
      select: { email: true },
    }),
  ]);
  if (!invite || invite.acceptedAt) {
    throw new HttpError(404, "INVITE_INVALID", "Código de convite inválido ou já utilizado.");
  }
  if (invite.expiresAt.getTime() < Date.now()) {
    throw new HttpError(410, "INVITE_EXPIRED", "Este código de convite expirou.");
  }
  if (
    invite.email &&
    studentUser?.email &&
    invite.email.trim().toLowerCase() !== studentUser.email.trim().toLowerCase()
  ) {
    throw new HttpError(
      403,
      "INVITE_EMAIL_MISMATCH",
      "Este código de convite foi emitido para outro e-mail.",
    );
  }

  if (invite.modality === "TRAINER") {
    if (!invite.trainerId) {
      throw new HttpError(400, "INVITE_MALFORMED", "Convite sem profissional válido.");
    }
    const trainer = await db.trainerProfile.findUnique({
      where: { id: invite.trainerId },
      select: { approvalStatus: true },
    });
    if (trainer?.approvalStatus !== "APPROVED") {
      throw new HttpError(
        403,
        "PROFESSIONAL_NOT_APPROVED",
        "O personal trainer deste convite não está ativo.",
      );
    }
  } else if (invite.modality === "NUTRITIONIST") {
    if (!invite.nutritionistId) {
      throw new HttpError(400, "INVITE_MALFORMED", "Convite sem profissional válido.");
    }
    const nutritionist = await db.nutritionistProfile.findUnique({
      where: { id: invite.nutritionistId },
      select: { approvalStatus: true },
    });
    if (nutritionist?.approvalStatus !== "APPROVED") {
      throw new HttpError(
        403,
        "PROFESSIONAL_NOT_APPROVED",
        "O nutricionista deste convite não está ativo.",
      );
    }
  } else {
    throw new HttpError(400, "INVITE_MALFORMED", "Convite sem profissional válido.");
  }

  await db.$transaction(async (tx) => {
    // Reivindicação atômica evita que dois alunos consumam o mesmo código em paralelo
    const claimed = await tx.professionalInvite.updateMany({
      where: { id: invite.id, acceptedAt: null },
      data: { acceptedAt: new Date(), acceptedById: params.studentUserId },
    });
    if (claimed.count !== 1) {
      throw new HttpError(409, "INVITE_ALREADY_USED", "Este código de convite já foi utilizado.");
    }

    if (invite.modality === "TRAINER" && invite.trainerId) {
      const existingTrainerLink = await tx.trainerStudent.findUnique({
        where: {
          trainerId_studentId: {
            trainerId: invite.trainerId,
            studentId: params.studentId,
          },
        },
        select: { status: true },
      });
      if (existingTrainerLink?.status !== "ACTIVE") {
        await assertCanAddActiveStudent(invite.trainerId);
      }
      await tx.trainerStudent.upsert({
        where: {
          trainerId_studentId: {
            trainerId: invite.trainerId,
            studentId: params.studentId,
          },
        },
        update: { status: "ACTIVE", endedAt: null },
        create: {
          trainerId: invite.trainerId,
          studentId: params.studentId,
          status: "ACTIVE",
        },
      });
    } else if (invite.modality === "NUTRITIONIST" && invite.nutritionistId) {
      const existingNutriLink = await tx.nutritionistPatient.findUnique({
        where: {
          nutritionistId_studentId: {
            nutritionistId: invite.nutritionistId,
            studentId: params.studentId,
          },
        },
        select: { status: true },
      });
      if (existingNutriLink?.status !== "ACTIVE") {
        await assertCanAddActivePatient(invite.nutritionistId);
      }
      await tx.nutritionistPatient.upsert({
        where: {
          nutritionistId_studentId: {
            nutritionistId: invite.nutritionistId,
            studentId: params.studentId,
          },
        },
        update: { status: "ACTIVE", endedAt: null },
        create: {
          nutritionistId: invite.nutritionistId,
          studentId: params.studentId,
          status: "ACTIVE",
        },
      });
    }
  });

  await recordAuditLog({
    actorUserId: params.studentUserId,
    trainerId: invite.trainerId,
    action: "PROFESSIONAL_INVITE_ACCEPTED",
    entityType: "ProfessionalInvite",
    entityId: invite.id,
    metadata: { modality: invite.modality, studentId: params.studentId },
  });

  return { linked: true, modality: invite.modality };
}

export async function listStudentLinkedProfessionals(studentId: string) {
  const [trainers, nutritionists] = await Promise.all([
    db.trainerStudent.findMany({
      where: { studentId, status: { in: ["ACTIVE", "PAUSED"] } },
      include: {
        trainer: {
          include: { user: { select: { name: true, email: true } } },
        },
      },
    }),
    db.nutritionistPatient.findMany({
      where: { studentId, status: { in: ["ACTIVE", "PAUSED"] } },
      include: {
        nutritionist: {
          include: { user: { select: { name: true, email: true } } },
        },
      },
    }),
  ]);

  return {
    trainers: trainers.map((t) => ({
      linkId: t.id,
      trainerId: t.trainerId,
      name: t.trainer.user.name,
      email: t.trainer.user.email,
      brandName: t.trainer.brandName,
      cref: t.trainer.cref,
      status: t.status,
      startedAt: t.startedAt.toISOString(),
    })),
    nutritionists: nutritionists.map((n) => ({
      linkId: n.id,
      nutritionistId: n.nutritionistId,
      name: n.nutritionist.user.name,
      email: n.nutritionist.user.email,
      clinicName: n.nutritionist.clinicName,
      crn: n.nutritionist.crn,
      status: n.status,
      startedAt: n.startedAt.toISOString(),
    })),
  };
}

/**
 * Encerra vínculo preservando histórico conforme regras de acesso e privacidade.
 */
export async function terminateStudentProfessionalLink(params: {
  studentId: string;
  actorUserId: string;
  modality: "TRAINER" | "NUTRITIONIST";
  linkId: string;
}) {
  if (params.modality === "TRAINER") {
    const existing = await db.trainerStudent.findUnique({ where: { id: params.linkId } });
    if (!existing || existing.studentId !== params.studentId) {
      throw new HttpError(403, "FORBIDDEN_LINK", "Vínculo não encontrado.");
    }
    await db.trainerStudent.update({
      where: { id: existing.id },
      data: { status: "ARCHIVED", endedAt: new Date() },
    });
    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: existing.trainerId,
      action: "TRAINER_LINK_TERMINATED_BY_STUDENT",
      entityType: "TrainerStudent",
      entityId: existing.id,
    });
    return { terminated: true, modality: "TRAINER" };
  }

  const existing = await db.nutritionistPatient.findUnique({ where: { id: params.linkId } });
  if (!existing || existing.studentId !== params.studentId) {
    throw new HttpError(403, "FORBIDDEN_LINK", "Vínculo não encontrado.");
  }
  await db.nutritionistPatient.update({
    where: { id: existing.id },
    data: { status: "ARCHIVED", endedAt: new Date() },
  });
  await recordAuditLog({
    actorUserId: params.actorUserId,
    action: "NUTRITIONIST_LINK_TERMINATED_BY_STUDENT",
    entityType: "NutritionistPatient",
    entityId: existing.id,
  });
  return { terminated: true, modality: "NUTRITIONIST" };
}
