import { recordAuditLog } from "@/lib/audit";
import { hashPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";

export async function listTrainersForAdmin() {
  const trainers = await db.trainerProfile.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { id: true, name: true, email: true, isActive: true, createdAt: true } },
      _count: {
        select: {
          studentLinks: { where: { status: "ACTIVE" } },
          workoutPlans: true,
        },
      },
    },
  });

  return trainers.map((t) => ({
    id: t.id,
    userId: t.user.id,
    name: t.user.name,
    email: t.user.email,
    isActive: t.user.isActive,
    cref: t.cref,
    brandName: t.brandName,
    activeStudentsCount: t._count.studentLinks,
    plansCount: t._count.workoutPlans,
    createdAt: t.createdAt,
  }));
}

export async function createTrainerByAdmin(params: {
  actorUserId: string;
  name: string;
  email: string;
  password: string;
  cref?: string | null;
  bio?: string | null;
  brandName?: string | null;
  ipAddress?: string | null;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = await db.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new HttpError(
      409,
      "EMAIL_ALREADY_EXISTS",
      "Já existe um usuário cadastrado com este e-mail.",
    );
  }

  const passwordHash = await hashPassword(params.password);

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: params.name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: "TRAINER",
        isActive: true,
      },
    });

    const trainerProfile = await tx.trainerProfile.create({
      data: {
        userId: user.id,
        cref: params.cref?.trim() || null,
        bio: params.bio?.trim() || null,
        brandName: params.brandName?.trim() || "ApexFit Personal",
      },
    });

    return { user, trainerProfile };
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: created.trainerProfile.id,
    action: "ADMIN_TRAINER_CREATED",
    entityType: "TrainerProfile",
    entityId: created.trainerProfile.id,
    metadata: {
      email: created.user.email,
      cref: created.trainerProfile.cref,
    },
    ipAddress: params.ipAddress ?? null,
  });

  return {
    id: created.trainerProfile.id,
    userId: created.user.id,
    name: created.user.name,
    email: created.user.email,
    cref: created.trainerProfile.cref,
    brandName: created.trainerProfile.brandName,
  };
}

export async function listReviewableMediaForAdmin(limit: number = 80) {
  const media = await db.exerciseMedia.findMany({
    where: {
      licenseStatus: { in: ["ORIGINAL_AI", "LICENSED", "PENDING"] },
    },
    orderBy: [{ reviewStatus: "asc" }, { createdAt: "desc" }],
    take: Math.min(200, Math.max(1, limit)),
    include: {
      exercise: {
        include: {
          primaryMuscle: { select: { namePt: true } },
          equipment: { select: { namePt: true } },
        },
      },
    },
  });

  return media.map((m) => ({
    id: m.id,
    exerciseId: m.exerciseId,
    exerciseNamePt: m.exercise.namePt,
    exerciseNameEn: m.exercise.nameEn,
    muscleGroup: m.exercise.primaryMuscle.namePt,
    equipment: m.exercise.equipment.namePt,
    type: m.type,
    url: m.url,
    format: m.format,
    fileSizeBytes: m.fileSizeBytes,
    width: m.width,
    height: m.height,
    sourceName: m.sourceName,
    licenseStatus: m.licenseStatus,
    reviewStatus: m.reviewStatus,
    isDistributable: m.isDistributable,
    isPrimary: m.isPrimary,
    referenceUrls: m.referenceUrls,
    createdAt: m.createdAt,
  }));
}

export async function reviewExerciseMediaByAdmin(params: {
  mediaId: string;
  adminUserId: string;
  decision: "APPROVED" | "REJECTED";
  setAsPrimary?: boolean;
  ipAddress?: string | null;
}) {
  const existing = await db.exerciseMedia.findUnique({
    where: { id: params.mediaId },
  });
  if (!existing) {
    throw new HttpError(404, "MEDIA_NOT_FOUND", "Mídia não encontrada.");
  }

  if (existing.licenseStatus === "UNAUTHORIZED") {
    throw new HttpError(
      400,
      "UNAUTHORIZED_MEDIA_LOCKED",
      "Mídias sem autorização de redistribuição não podem ser aprovadas para exibição.",
    );
  }

  const isApproved = params.decision === "APPROVED";

  const updated = await db.$transaction(async (tx) => {
    if (isApproved && params.setAsPrimary) {
      await tx.exerciseMedia.updateMany({
        where: { exerciseId: existing.exerciseId, id: { not: existing.id } },
        data: { isPrimary: false },
      });
    }

    return tx.exerciseMedia.update({
      where: { id: existing.id },
      data: {
        reviewStatus: params.decision,
        isDistributable: isApproved,
        isPrimary: isApproved ? Boolean(params.setAsPrimary ?? existing.isPrimary) : false,
      },
    });
  });

  await recordAuditLog({
    actorUserId: params.adminUserId,
    action: "ADMIN_MEDIA_REVIEWED",
    entityType: "ExerciseMedia",
    entityId: existing.id,
    metadata: {
      exerciseId: existing.exerciseId,
      decision: params.decision,
      setAsPrimary: Boolean(params.setAsPrimary),
    },
    ipAddress: params.ipAddress ?? null,
  });

  return updated;
}

export async function setUserActiveStatusByAdmin(params: {
  targetUserId: string;
  adminUserId: string;
  isActive: boolean;
  ipAddress?: string | null;
}) {
  if (params.targetUserId === params.adminUserId && !params.isActive) {
    throw new HttpError(
      400,
      "CANNOT_DISABLE_SELF",
      "Você não pode desativar sua própria conta administrativa.",
    );
  }

  const target = await db.user.findUnique({
    where: { id: params.targetUserId },
    select: { id: true, email: true, role: true, isActive: true },
  });
  if (!target) {
    throw new HttpError(404, "USER_NOT_FOUND", "Usuário não encontrado.");
  }

  const updated = await db.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: params.targetUserId },
      data: { isActive: params.isActive },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });

    if (!params.isActive) {
      await tx.session.deleteMany({
        where: { userId: params.targetUserId },
      });
    }

    return user;
  });

  await recordAuditLog({
    actorUserId: params.adminUserId,
    action: "ADMIN_USER_STATUS_UPDATED",
    entityType: "User",
    entityId: updated.id,
    metadata: {
      email: updated.email,
      role: updated.role,
      isActive: updated.isActive,
      sessionsRevoked: !params.isActive,
    },
    ipAddress: params.ipAddress ?? null,
  });

  return updated;
}
