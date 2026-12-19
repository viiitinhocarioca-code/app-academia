import type {
  ProductModerationStatus,
  ProfessionalApprovalStatus,
} from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";

export async function listAllProfessionalsForAdmin() {
  const [trainers, nutritionists, merchants] = await Promise.all([
    db.trainerProfile.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.nutritionistProfile.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.merchantProfile.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
        _count: { select: { products: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return { trainers, nutritionists, merchants };
}

export async function updateProfessionalApprovalByAdmin(params: {
  actorUserId: string;
  modality: "TRAINER" | "NUTRITIONIST" | "MERCHANT";
  profileId: string;
  approvalStatus: ProfessionalApprovalStatus;
  planTier?: string;
  maxQuota?: number;
}) {
  if (params.modality === "TRAINER") {
    const updated = await db.trainerProfile.update({
      where: { id: params.profileId },
      data: {
        approvalStatus: params.approvalStatus,
        ...(params.planTier ? { planTier: params.planTier } : {}),
        ...(params.maxQuota ? { maxClients: params.maxQuota } : {}),
      },
    });
    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: updated.id,
      action: "ADMIN_TRAINER_STATUS_UPDATED",
      entityType: "TrainerProfile",
      entityId: updated.id,
      metadata: { approvalStatus: params.approvalStatus, planTier: updated.planTier },
    });
    return updated;
  }

  if (params.modality === "NUTRITIONIST") {
    const updated = await db.nutritionistProfile.update({
      where: { id: params.profileId },
      data: {
        approvalStatus: params.approvalStatus,
        ...(params.planTier ? { planTier: params.planTier } : {}),
        ...(params.maxQuota ? { maxPatients: params.maxQuota } : {}),
      },
    });
    await recordAuditLog({
      actorUserId: params.actorUserId,
      action: "ADMIN_NUTRITIONIST_STATUS_UPDATED",
      entityType: "NutritionistProfile",
      entityId: updated.id,
      metadata: { approvalStatus: params.approvalStatus, planTier: updated.planTier },
    });
    return updated;
  }

  const updated = await db.merchantProfile.update({
    where: { id: params.profileId },
    data: {
      approvalStatus: params.approvalStatus,
      ...(params.planTier ? { planTier: params.planTier } : {}),
      ...(params.maxQuota ? { maxProducts: params.maxQuota } : {}),
    },
  });
  await recordAuditLog({
    actorUserId: params.actorUserId,
    action: "ADMIN_MERCHANT_STATUS_UPDATED",
    entityType: "MerchantProfile",
    entityId: updated.id,
    metadata: { approvalStatus: params.approvalStatus, planTier: updated.planTier },
  });
  return updated;
}

export async function listModerationQueueForAdmin() {
  const [reports, flaggedProducts] = await Promise.all([
    db.productReport.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        product: {
          include: { merchant: { select: { businessName: true } } },
        },
        reporter: { select: { name: true, email: true } },
      },
    }),
    db.product.findMany({
      where: { moderationStatus: { in: ["PENDING_REVIEW", "FLAGGED"] } },
      include: { merchant: { select: { businessName: true } } },
      take: 50,
    }),
  ]);
  return { reports, flaggedProducts };
}

export async function moderateProductByAdmin(params: {
  actorUserId: string;
  productId: string;
  status: ProductModerationStatus;
  reason?: string | null;
  reportId?: string | null;
}) {
  const product = await db.product.findUnique({ where: { id: params.productId } });
  if (!product) {
    throw new HttpError(404, "PRODUCT_NOT_FOUND", "Produto não encontrado.");
  }
  const updated = await db.product.update({
    where: { id: params.productId },
    data: {
      moderationStatus: params.status,
      moderationReason: params.reason?.trim() || null,
    },
  });
  if (params.reportId) {
    await db.productReport.update({
      where: { id: params.reportId },
      data: {
        status: "RESOLVED",
        resolution: `${params.status}${params.reason ? `: ${params.reason}` : ""}`,
      },
    });
  }
  await recordAuditLog({
    actorUserId: params.actorUserId,
    action: "ADMIN_PRODUCT_MODERATED",
    entityType: "Product",
    entityId: updated.id,
    metadata: { status: params.status, reason: params.reason ?? null },
  });
  return updated;
}

export async function getExerciseMediaPipelineDashboard(query?: string) {
  const [total, approvedImages, approvedAnimations, pendingReview, rejected, exercises] =
    await Promise.all([
      db.exercise.count({ where: { isActive: true } }),
      db.exercise.count({
        where: {
          isActive: true,
          media: {
            some: { type: "IMAGE", isDistributable: true, reviewStatus: "APPROVED" },
          },
        },
      }),
      db.exercise.count({
        where: {
          isActive: true,
          media: {
            some: { type: "ANIMATION", isDistributable: true, reviewStatus: "APPROVED" },
          },
        },
      }),
      db.exerciseMedia.count({
        where: { reviewStatus: "PENDING", licenseStatus: { in: ["ORIGINAL_AI", "LICENSED"] } },
      }),
      db.exerciseMedia.count({ where: { reviewStatus: "REJECTED" } }),
      db.exercise.findMany({
        where: {
          isActive: true,
          ...(query
            ? {
                OR: [
                  { namePt: { contains: query, mode: "insensitive" } },
                  { nameEn: { contains: query, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        orderBy: [{ mediaPriority: "asc" }, { namePt: "asc" }],
        take: 40,
        include: {
          primaryMuscle: { select: { namePt: true } },
          equipment: { select: { namePt: true } },
          media: {
            select: {
              id: true,
              type: true,
              url: true,
              licenseStatus: true,
              reviewStatus: true,
              isDistributable: true,
            },
          },
        },
      }),
    ]);

  const fullyCovered = approvedAnimations;
  const coveragePercent = total > 0 ? Number(((fullyCovered / total) * 100).toFixed(2)) : 0;

  return {
    summary: {
      totalExercises: total,
      withApprovedImage: approvedImages,
      withApprovedAnimation: approvedAnimations,
      fullyCovered,
      pendingGeneration: Math.max(0, total - approvedAnimations),
      pendingReview,
      rejected,
      coveragePercent,
    },
    exercises: exercises.map((ex) => ({
      id: ex.id,
      namePt: ex.namePt,
      nameEn: ex.nameEn,
      muscle: ex.primaryMuscle.namePt,
      equipment: ex.equipment.namePt,
      mediaPriority: ex.mediaPriority,
      hasApprovedImage: ex.media.some(
        (m) => m.type === "IMAGE" && m.isDistributable && m.reviewStatus === "APPROVED",
      ),
      hasApprovedAnimation: ex.media.some(
        (m) =>
          m.type === "ANIMATION" && m.isDistributable && m.reviewStatus === "APPROVED",
      ),
      media: ex.media,
    })),
  };
}
