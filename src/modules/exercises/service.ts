import type {
  Difficulty,
  MediaLicenseStatus,
  Prisma,
  UserRole,
} from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";
import { filterDistributableMedia } from "@/modules/exercises/media";
import { slugify } from "@/modules/exercises/translator";

export interface SearchExercisesParams {
  viewerRole: UserRole;
  viewerTrainerId: string | null;
  q?: string;
  muscleGroupId?: string;
  equipmentId?: string;
  scope?: "all" | "global" | "custom";
  mediaOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export async function searchExercises(params: SearchExercisesParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(60, Math.max(1, params.pageSize ?? 24));
  const q = params.q?.trim() ?? "";

  const scopeConditions: Prisma.ExerciseWhereInput[] = [];
  const shared:Prisma.ExerciseWhereInput={isCustom:true,organization:{isActive:true,members:{some:{
    role:{in:["OWNER","MANAGER","TRAINER"]},user:{trainerProfile:{id:params.viewerTrainerId??"none",approvalStatus:"APPROVED"}}
  }}}};
  if (params.scope === "global") {
    scopeConditions.push({ trainerId: null,isCustom:false,organizationId:null });
  } else if (params.scope === "custom") {
    if (!params.viewerTrainerId) {
      return {
        items: [],
        pagination: { page, pageSize, total: 0, totalPages: 0, hasMore: false },
      };
    }
    scopeConditions.push({ OR:[{trainerId:params.viewerTrainerId},shared] });
  } else {
    // Global + particulares apenas do próprio personal
    if (params.viewerRole === "ADMIN") {
      // Admin vê globais e biblioteca completa para revisão
    } else if (params.viewerTrainerId) {
      scopeConditions.push({
        OR: [{ trainerId: null,isCustom:false,organizationId:null }, { trainerId: params.viewerTrainerId },shared],
      });
    } else {
      scopeConditions.push({ trainerId: null,isCustom:false,organizationId:null });
    }
  }

  const authorizedMediaClause: Prisma.ExerciseWhereInput = {
    media: {
      some: {
        isDistributable: true,
        licenseStatus: {
          in: ["LICENSED", "ORIGINAL_AI"] as MediaLicenseStatus[],
        },
      },
    },
  };

  const baseWhere: Prisma.ExerciseWhereInput = {
    isActive: true,
    AND: [
      ...scopeConditions,
      ...(params.muscleGroupId ? [{ primaryMuscleId: params.muscleGroupId }] : []),
      ...(params.equipmentId ? [{ equipmentId: params.equipmentId }] : []),
      ...(params.mediaOnly ? [authorizedMediaClause] : []),
      ...(q
        ? [
            {
              OR: [
                { namePt: { contains: q, mode: "insensitive" as const } },
                { nameEn: { contains: q, mode: "insensitive" as const } },
                { targetMuscle: { contains: q, mode: "insensitive" as const } },
                { bodyPart: { contains: q, mode: "insensitive" as const } },
                { aliases: { has: q.toLowerCase() } },
              ],
            },
          ]
        : []),
    ],
  };

  const includeSpec = {
    primaryMuscle: true,
    equipment: true,
    media: {
      orderBy: [{ isPrimary: "desc" as const }, { createdAt: "desc" as const }],
    },
  };
  const orderBySpec = [{ trainerId: "desc" as const }, { namePt: "asc" as const }];
  const skip = (page - 1) * pageSize;

  let total = 0;
  let rows: Prisma.ExerciseGetPayload<{ include: typeof includeSpec }>[] = [];

  if (params.mediaOnly) {
    [total, rows] = await Promise.all([
      db.exercise.count({ where: baseWhere }),
      db.exercise.findMany({
        where: baseWhere,
        include: includeSpec,
        orderBy: orderBySpec,
        skip,
        take: pageSize,
      }),
    ]);
  } else {
    const withMediaWhere: Prisma.ExerciseWhereInput = {
      AND: [baseWhere, authorizedMediaClause],
    };
    const withoutMediaWhere: Prisma.ExerciseWhereInput = {
      AND: [baseWhere, { NOT: authorizedMediaClause }],
    };

    const [allCount, withMediaCount] = await Promise.all([
      db.exercise.count({ where: baseWhere }),
      db.exercise.count({ where: withMediaWhere }),
    ]);
    total = allCount;

    if (skip < withMediaCount) {
      const firstBucket = await db.exercise.findMany({
        where: withMediaWhere,
        include: includeSpec,
        orderBy: orderBySpec,
        skip,
        take: pageSize,
      });
      if (firstBucket.length < pageSize) {
        const secondBucket = await db.exercise.findMany({
          where: withoutMediaWhere,
          include: includeSpec,
          orderBy: orderBySpec,
          skip: 0,
          take: pageSize - firstBucket.length,
        });
        rows = [...firstBucket, ...secondBucket];
      } else {
        rows = firstBucket;
      }
    } else {
      rows = await db.exercise.findMany({
        where: withoutMediaWhere,
        include: includeSpec,
        orderBy: orderBySpec,
        skip: skip - withMediaCount,
        take: pageSize,
      });
    }
  }

  const items = rows.map((row) => {
    const distributableMedia = filterDistributableMedia(row.media);
    return {
      ...row,
      media: distributableMedia,
      hasAuthorizedMedia: distributableMedia.length > 0,
      externalMediaBlockedCount: row.media.filter((m) => !m.isDistributable).length,
    };
  });

  const totalPages = Math.ceil(total / pageSize);
  return {
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
      hasMore: page < totalPages,
    },
  };
}

export async function getExerciseFacets() {
  const [muscleGroups, equipments] = await Promise.all([
    db.muscleGroup.findMany({ orderBy: { namePt: "asc" } }),
    db.equipment.findMany({ orderBy: { namePt: "asc" } }),
  ]);
  return { muscleGroups, equipments };
}

export async function getExerciseDetail(params: {
  exerciseId: string;
  viewerRole: UserRole;
  viewerTrainerId: string | null;
  actorUserId?: string;
  ipAddress?: string | null;
}) {
  const exercise = await db.exercise.findUnique({
    where: { id: params.exerciseId },
    include: {
      primaryMuscle: true,
      equipment: true,
      media: {
        orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
      },
    },
  });

  if (!exercise) {
    throw new HttpError(404, "EXERCISE_NOT_FOUND", "Exercício não encontrado.");
  }

  if (
    (exercise.trainerId !== null || exercise.isCustom || exercise.organizationId !== null) &&
    params.viewerRole !== "ADMIN" &&
    (!params.viewerTrainerId || exercise.trainerId !== params.viewerTrainerId) &&
    !(params.viewerTrainerId && exercise.organizationId && await db.organizationMember.findFirst({where:{organizationId:exercise.organizationId,organization:{isActive:true},role:{in:["OWNER","MANAGER","TRAINER"]},user:{trainerProfile:{id:params.viewerTrainerId,approvalStatus:"APPROVED"}}}}))
  ) {
    await recordAuditLog({
      actorUserId: params.actorUserId ?? null,
      trainerId: params.viewerTrainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "Exercise",
      entityId: exercise.id,
      metadata: { reason: "Tentativa de visualizar exercício particular de outro personal." },
      ipAddress: params.ipAddress ?? null,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Acesso negado a exercício particular de outro profissional.",
    );
  }

  const distributableMedia = filterDistributableMedia(exercise.media);

  return {
    ...exercise,
    media: distributableMedia,
    distributableMedia,
    hasAuthorizedMedia: distributableMedia.length > 0,
    mediaComplianceNotes: exercise.media
      .filter((m) => !m.isDistributable)
      .map((m) => ({
        id: m.id,
        sourceName: m.sourceName,
        sourceLicense: m.sourceLicense,
        attribution: m.attribution,
        licenseStatus: m.licenseStatus,
      })),
  };
}

export async function createCustomExercise(params: {
  trainerId: string;
  actorUserId: string;
  namePt: string;
  muscleRegion?:string;
  movementPattern?:string;
  submitForGlobalReview?:boolean;
  organizationId?:string;
  nameEn?: string;
  description?: string;
  primaryMuscleId: string;
  equipmentId: string;
  instructions: string;
  tips?: string;
  aliases?: string[];
  difficulty?: Difficulty;
  ipAddress?: string | null;
}) {
  if(params.organizationId&&!await db.organizationMember.findFirst({where:{organizationId:params.organizationId,organization:{isActive:true},role:{in:["OWNER","MANAGER","TRAINER"]},userId:params.actorUserId}}))
    throw new HttpError(403,"FORBIDDEN_ORGANIZATION","Sem autorização para compartilhar com esta organização.");
  const baseSlug = slugify(params.namePt) || "exercicio-personal";
  const slug = `${baseSlug}-${params.trainerId.slice(-5)}-${Date.now().toString(36)}`;
  const steps = params.instructions
    .split(/\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const created = await db.exercise.create({
    data: {
      trainerId: params.trainerId,
      slug,
      organizationId:params.organizationId||null,
      isCustom:true,muscleRegion:params.muscleRegion||null,movementPattern:params.movementPattern||null,
      globalSubmissionStatus:params.submitForGlobalReview?"PENDING_REVIEW":null,
      namePt: params.namePt.trim(),
      nameEn: params.nameEn?.trim() || params.namePt.trim(),
      aliases: (params.aliases ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean),
      description: params.description?.trim() || null,
      primaryMuscleId: params.primaryMuscleId,
      equipmentId: params.equipmentId,
      instructions: params.instructions.trim(),
      instructionStepsPt: steps,
      tips: params.tips?.trim() || null,
      difficulty: params.difficulty ?? "INTERMEDIATE",
      translationReviewed: true,
      isActive: true,
    },
    include: {
      primaryMuscle: true,
      equipment: true,
      media: true,
    },
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "CUSTOM_EXERCISE_CREATED",
    entityType: "Exercise",
    entityId: created.id,
    metadata: { namePt: created.namePt },
    ipAddress: params.ipAddress ?? null,
  });

  return created;
}

export async function updateCustomExercise(params: {
  exerciseId: string;
  trainerId: string;
  actorUserId: string;
  namePt?: string;
  nameEn?: string;
  description?: string;
  primaryMuscleId?: string;
  equipmentId?: string;
  instructions?: string;
  tips?: string;
  aliases?: string[];
  ipAddress?: string | null;
}) {
  const existing = await db.exercise.findUnique({
    where: { id: params.exerciseId },
  });

  if (!existing || existing.trainerId !== params.trainerId) {
    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: params.trainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "Exercise",
      entityId: params.exerciseId,
      metadata: { reason: "Tentativa de editar exercício que não pertence ao personal." },
      ipAddress: params.ipAddress ?? null,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Você só pode editar exercícios particulares criados no seu ambiente.",
    );
  }

  const steps = params.instructions
    ? params.instructions
        .split(/\r?\n+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  const updated = await db.exercise.update({
    where: { id: existing.id },
    data: {
      isCustom:true,classificationStatus:"UNCLASSIFIED",classificationValidatedAt:null,classificationValidatedBy:null,
      globalSubmissionStatus:existing.globalSubmissionStatus?"PENDING_REVIEW":null,
      namePt: params.namePt?.trim() ?? existing.namePt,
      nameEn: params.nameEn?.trim() ?? existing.nameEn,
      description:
        params.description !== undefined ? params.description.trim() : existing.description,
      primaryMuscleId: params.primaryMuscleId ?? existing.primaryMuscleId,
      equipmentId: params.equipmentId ?? existing.equipmentId,
      instructions: params.instructions?.trim() ?? existing.instructions,
      instructionStepsPt: steps ?? existing.instructionStepsPt,
      tips: params.tips !== undefined ? params.tips.trim() : existing.tips,
      aliases: params.aliases
        ? params.aliases.map((a) => a.trim().toLowerCase()).filter(Boolean)
        : existing.aliases,
    },
    include: {
      primaryMuscle: true,
      equipment: true,
      media: true,
    },
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "CUSTOM_EXERCISE_UPDATED",
    entityType: "Exercise",
    entityId: updated.id,
    ipAddress: params.ipAddress ?? null,
  });

  return updated;
}

export async function deleteCustomExercise(params: {
  exerciseId: string;
  trainerId: string;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const existing = await db.exercise.findUnique({
    where: { id: params.exerciseId },
  });

  if (!existing || existing.trainerId !== params.trainerId) {
    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: params.trainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "Exercise",
      entityId: params.exerciseId,
      metadata: { reason: "Tentativa de remover exercício de outro personal ou global." },
      ipAddress: params.ipAddress ?? null,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Você só pode remover exercícios particulares criados no seu ambiente.",
    );
  }

  await db.exercise.delete({ where: { id: existing.id } });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "CUSTOM_EXERCISE_DELETED",
    entityType: "Exercise",
    entityId: existing.id,
    ipAddress: params.ipAddress ?? null,
  });

  return { deleted: true };
}

/**
 * Revisão e correção de tradução exclusiva do administrador.
 * Impede que re-importações futuras sobrescrevam o texto revisado.
 */
export async function reviewExerciseTranslation(params: {
  exerciseId: string;
  adminUserId: string;
  namePt?: string;
  description?: string;
  instructions?: string;
  instructionStepsPt?: string[];
  aliases?: string[];
  tips?: string;
  ipAddress?: string | null;
}) {
  const existing = await db.exercise.findUnique({
    where: { id: params.exerciseId },
  });
  if (!existing) {
    throw new HttpError(404, "EXERCISE_NOT_FOUND", "Exercício não encontrado.");
  }

  const steps =
    params.instructionStepsPt ??
    (params.instructions
      ? params.instructions
          .split(/\r?\n+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : existing.instructionStepsPt);

  const updated = await db.exercise.update({
    where: { id: existing.id },
    data: {
      namePt: params.namePt?.trim() ?? existing.namePt,
      description:
        params.description !== undefined ? params.description.trim() : existing.description,
      instructions:
        params.instructions !== undefined
          ? params.instructions.trim()
          : steps.join(" ") || existing.instructions,
      instructionStepsPt: steps,
      aliases: params.aliases
        ? params.aliases.map((a) => a.trim().toLowerCase()).filter(Boolean)
        : existing.aliases,
      tips: params.tips !== undefined ? params.tips.trim() : existing.tips,
      translationReviewed: true,
      translationReviewedAt: new Date(),
      translationReviewedBy: params.adminUserId,
    },
  });

  await recordAuditLog({
    actorUserId: params.adminUserId,
    action: "EXERCISE_TRANSLATION_REVIEWED",
    entityType: "Exercise",
    entityId: updated.id,
    metadata: { namePt: updated.namePt },
    ipAddress: params.ipAddress ?? null,
  });

  return updated;
}
