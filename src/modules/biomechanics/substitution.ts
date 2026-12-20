import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { createNotification } from "@/modules/notifications/service";
import { assertOrgMemberAccess } from "@/modules/organizations/service";
import { HttpError } from "@/modules/tenant/guard";

export type SubstitutionLevel =
  | "AUTHORIZED_DIRECT"
  | "REQUIRES_PROFESSIONAL_APPROVAL"
  | "INCOMPATIBLE";

export interface AlternativeConfigDTO {
  exerciseId: string;
  sets?: number;
  repsRange?: string;
  targetLoadKg?: number | null;
  restSeconds?: number;
  trainingMethod?: string;
  notes?: string | null;
  restrictionsReviewed?: boolean;
}

export interface SubstitutionEvaluation {
  candidateExerciseId: string;
  namePt: string;
  nameEn: string;
  equipmentName: string;
  equipmentId: string;
  muscleRegion: string | null;
  movementPattern: string | null;
  executionAngle: string | null;
  classificationStatus: string;
  level: SubstitutionLevel;
  reasons: string[];
  hasGymEquipment: boolean;
  prescribedConfig: AlternativeConfigDTO | null;
  lastLoadKg: number | null;
}

export interface ExerciseBiomechanicsSnapshot {
  executionModality?: string | null;
  laterality?: string | null;
  id: string;
  primaryMuscleId: string;
  muscleRegion: string | null;
  movementPattern: string | null;
  executionAngle: string | null;
  classificationStatus: string;
}

/**
 * Avaliação pura e determinística entre dois exercícios (zero IA generativa).
 * Garante que exercícios com ênfases distintas (ex.: peitoral clavicular vs esternocostal)
 * NUNCA sejam tratados como equivalentes automáticos.
 */
export function evaluateExerciseSubstitutionPair(params: {
  source: ExerciseBiomechanicsSnapshot;
  candidate: ExerciseBiomechanicsSnapshot & { equipmentId: string };
  allowSubstitution: boolean;
  authorizedIds: Set<string>;
  blockedIds: Set<string>;
  curatedRuleLevel?: SubstitutionLevel | null;
  availableGymEquipmentIds?: Set<string> | null;
}): { level: SubstitutionLevel; reasons: string[]; hasGymEquipment: boolean } {
  const reasons: string[] = [];
  const hasGymEquipment = params.availableGymEquipmentIds
    ? params.availableGymEquipmentIds.has(params.candidate.equipmentId)
    : true;

  if (params.source.id === params.candidate.id) {
    return { level: "INCOMPATIBLE", reasons: ["Mesmo exercício de origem."], hasGymEquipment };
  }
  if (!params.allowSubstitution) {
    return {
      level: "INCOMPATIBLE",
      reasons: ["O personal bloqueou substituições para este exercício."],
      hasGymEquipment,
    };
  }
  if (params.blockedIds.has(params.candidate.id)) {
    return {
      level: "INCOMPATIBLE",
      reasons: ["Alternativa explicitamente bloqueada pelo personal."],
      hasGymEquipment,
    };
  }
  if (params.curatedRuleLevel === "INCOMPATIBLE") {
    return {
      level: "INCOMPATIBLE",
      reasons: ["Marcado como biomecanicamente incompatível em regra validada."],
      hasGymEquipment,
    };
  }

  // Sem classificação biomecânica validada/confiável -> nunca substitui automaticamente
  if (
    params.source.classificationStatus !== "VALIDATED" ||
    params.candidate.classificationStatus !== "VALIDATED" ||
    !params.source.muscleRegion ||
    !params.candidate.muscleRegion ||
    !params.source.movementPattern ||
    !params.candidate.movementPattern
  ) {
    return {
      level: "INCOMPATIBLE",
      reasons: ["Classificação biomecânica pendente — não elegível para substituição automática."],
      hasGymEquipment,
    };
  }

  // Grupo muscular principal deve coincidir
  if (params.source.primaryMuscleId !== params.candidate.primaryMuscleId) {
    return {
      level: "INCOMPATIBLE",
      reasons: ["Grupo muscular principal diferente do exercício prescrito."],
      hasGymEquipment,
    };
  }

  // Região muscular enfatizada DEVE coincidir (ex.: clavicular != esternocostal != abdominal)
  if (params.source.muscleRegion !== params.candidate.muscleRegion) {
    return {
      level: "INCOMPATIBLE",
      reasons: [
        `Ênfase muscular diferente (${params.candidate.muscleRegion} ≠ ${params.source.muscleRegion}).`,
      ],
      hasGymEquipment,
    };
  }

  // Padrão de movimento DEVE coincidir (ex.: push inclinado != push horizontal)
  if (params.source.movementPattern !== params.candidate.movementPattern) {
    return {
      level: "INCOMPATIBLE",
      reasons: [
        `Padrão de movimento diferente (${params.candidate.movementPattern} ≠ ${params.source.movementPattern}).`,
      ],
      hasGymEquipment,
    };
  }

  if (!params.source.executionAngle || params.source.executionAngle !== params.candidate.executionAngle ||
      params.source.executionModality !== params.candidate.executionModality ||
      params.source.laterality !== params.candidate.laterality) {
    return { level: "INCOMPATIBLE", reasons: ["Ângulo, modalidade ou lateralidade incompatível."], hasGymEquipment };
  }
  if (hasGymEquipment && params.authorizedIds.has(params.candidate.id) &&
      params.curatedRuleLevel !== "REQUIRES_PROFESSIONAL_APPROVAL") {
    return { level: "AUTHORIZED_DIRECT", reasons: ["Alternativa validada e autorizada na ficha."], hasGymEquipment };
  }

  if (params.curatedRuleLevel === "AUTHORIZED_DIRECT" && hasGymEquipment) {
    reasons.push("Regra biomecânica validada preservando região enfatizada e padrão de movimento.");
    return { level: "AUTHORIZED_DIRECT", reasons, hasGymEquipment };
  }

  if (!hasGymEquipment) {
    return {
      level: "INCOMPATIBLE",
      reasons: ["Equipamento necessário não cadastrado na academia/ambiente selecionado."],
      hasGymEquipment,
    };
  }

  reasons.push(
    `Compatível biomecanicamente (${params.candidate.muscleRegion} / ${params.candidate.movementPattern}), mas exige aprovação do personal antes da execução direta.`,
  );
  return { level: "REQUIRES_PROFESSIONAL_APPROVAL", reasons, hasGymEquipment };
}

export async function getSubstitutionsForExercise(params: {
  sourceExerciseId: string;
  studentId?: string | null;
  trainerId?: string | null;
  gymId?: string | null;
  allowSubstitution?: boolean;
  prescribedConfigs?: AlternativeConfigDTO[];
  prescriptionUpdatedAt?:Date;
  legacyAlternativeIds?: string[];
  blockedAlternativeIds?: string[];
  includeIncompatible?: boolean;
}): Promise<SubstitutionEvaluation[]> {
  const source = await db.exercise.findUnique({
    where: { id: params.sourceExerciseId, isActive: true, OR: [
      { trainerId: null, isCustom: false, organizationId: null },
      ...(params.trainerId ? [{ trainerId: params.trainerId }] : []),
    ] },
    select: {
      id: true,
      primaryMuscleId: true,
      muscleRegion: true,
      movementPattern: true,
      executionAngle: true,
      classificationStatus: true, executionModality: true, laterality: true,
    },
  });
  if (!source) {
    throw new HttpError(404, "EXERCISE_NOT_FOUND", "Exercício de origem não encontrado.");
  }

  const anamnesis=params.studentId?await db.studentAnamnesis.findUnique({
    where:{studentId:params.studentId},select:{trainerId:true,updatedAt:true,reportedLimitations:true,injuryHistory:true,healthConditions:true,surgeriesHistory:true}
  }):null;
  const needsReview=anamnesis&&[anamnesis.reportedLimitations,anamnesis.injuryHistory,anamnesis.healthConditions,anamnesis.surgeriesHistory].some(v=>v?.trim());
  const configMap = new Map<string, AlternativeConfigDTO>();
  for (const cfg of params.prescribedConfigs ?? []) {
    configMap.set(cfg.exerciseId, cfg);
  }
  const authorizedIds = new Set<string>([
    ...(params.legacyAlternativeIds ?? []),
    ...configMap.keys(),
  ]);
  const blockedIds = new Set<string>(params.blockedAlternativeIds ?? []);

  // Equipamentos disponíveis no ambiente/academia selecionado pelo aluno
  let availableGymEquipmentIds: Set<string> | null = null;
  if (params.gymId) {
    const gymItems = await db.gymEquipmentItem.findMany({
      where: { gymId: params.gymId },
      select: { equipmentId: true },
    });
    {
      availableGymEquipmentIds = new Set(gymItems.map((i) => i.equipmentId));
    }
  }

  const [curatedRules, candidates] = await Promise.all([
    db.exerciseSubstitutionRule.findMany({
      where: { sourceExerciseId: source.id, isActive: true },
    }),
    db.exercise.findMany({
      where: {
        isActive: true,
        id: { not: source.id },
        primaryMuscleId: source.primaryMuscleId,
        OR: [{ trainerId: null, isCustom: false, organizationId: null }, ...(params.trainerId ? [{ trainerId: params.trainerId }] : [])],
      },
      include: { equipment: { select: { id: true, namePt: true } } },
      orderBy: [{ namePt: "asc" }],

    }),
  ]);

  const ruleMap = new Map<string, SubstitutionLevel>();
  for (const r of curatedRules) {
    ruleMap.set(r.targetExerciseId, r.authorizationLevel as SubstitutionLevel);
  }

  // Última carga REAL registrada por exercício (NUNCA copia carga do exercício original!)
  const lastLoadMap = new Map<string, number>();
  if (params.studentId && candidates.length > 0) {
    const history = await db.exerciseSession.findMany({
      where: {
        exerciseId: { in: candidates.map((c) => c.id) },
        session: { studentId: params.studentId },
        sets: { some: { completed: true } },
      },
      orderBy: { completedAt: "desc" },
      select: {
        exerciseId: true,
        sets: {
          where: { completed: true },
          orderBy: { setNumber: "desc" },
          take: 1,
          select: { loadKg: true },
        },
      },
    });
    for (const h of history) {
      if (h.exerciseId && !lastLoadMap.has(h.exerciseId) && h.sets[0]) {
        lastLoadMap.set(h.exerciseId, h.sets[0].loadKg);
      }
    }
  }

  const results: SubstitutionEvaluation[] = [];
  for (const cand of candidates) {
    const evalRes = evaluateExerciseSubstitutionPair({
      source,
      candidate: {
        id: cand.id,
        primaryMuscleId: cand.primaryMuscleId,
        muscleRegion: cand.muscleRegion,
        movementPattern: cand.movementPattern,
        executionAngle: cand.executionAngle,
        classificationStatus: cand.classificationStatus, executionModality: cand.executionModality, laterality: cand.laterality,
        equipmentId: cand.equipmentId,
      },
      allowSubstitution: params.allowSubstitution ?? true,
      authorizedIds,
      blockedIds,
      curatedRuleLevel: ruleMap.get(cand.id) ?? null,
      availableGymEquipmentIds,
    });

    if (evalRes.level === "INCOMPATIBLE" && !params.includeIncompatible) {
      continue;
    }

    const prescription = configMap.get(cand.id);
    if (evalRes.level === "AUTHORIZED_DIRECT" && (!prescription?.sets || !prescription.repsRange ||
        prescription.restSeconds == null || (prescription.targetLoadKg == null && !prescription.notes?.trim()))) {
      evalRes.level = "REQUIRES_PROFESSIONAL_APPROVAL";
      evalRes.reasons = ["Solicite ao personal a prescrição específica para esta alternativa."];
    }
    if(evalRes.level==="AUTHORIZED_DIRECT"&&needsReview&&(!prescription?.restrictionsReviewed||
       anamnesis.trainerId!==params.trainerId||!params.prescriptionUpdatedAt||anamnesis.updatedAt>params.prescriptionUpdatedAt)){
      evalRes.level="REQUIRES_PROFESSIONAL_APPROVAL";
      evalRes.reasons=["O personal precisa revisar a compatibilidade individual desta alternativa."];
    }
    results.push({
      candidateExerciseId: cand.id,
      namePt: cand.namePt,
      nameEn: cand.nameEn,
      equipmentName: cand.equipment.namePt,
      equipmentId: cand.equipmentId,
      muscleRegion: cand.muscleRegion,
      movementPattern: cand.movementPattern,
      executionAngle: cand.executionAngle,
      classificationStatus: cand.classificationStatus,
      level: evalRes.level,
      reasons: evalRes.reasons,
      hasGymEquipment: evalRes.hasGymEquipment,
      prescribedConfig: configMap.get(cand.id) ?? null,
      lastLoadKg: lastLoadMap.get(cand.id) ?? null,
    });
  }

  const order: Record<SubstitutionLevel, number> = {
    AUTHORIZED_DIRECT: 0,
    REQUIRES_PROFESSIONAL_APPROVAL: 1,
    INCOMPATIBLE: 2,
  };
  return results.sort((a, b) => {
    if (order[a.level] !== order[b.level]) return order[a.level] - order[b.level];
    if (a.hasGymEquipment !== b.hasGymEquipment) return a.hasGymEquipment ? -1 : 1;
    return a.namePt.localeCompare(b.namePt, "pt-BR");
  });
}

export async function recordSubstitutionLogEntry(params: {
  sessionId?: string | null;
  exerciseSessionId?: string | null;
  studentId: string;
  trainerId?: string | null;
  originalExerciseId: string;
  executedExerciseId: string;
  reason: string;
  authorizationType: string;
  setsCompleted?: number;
  repsSummary?: string | null;
  loadUsedKg?: number | null;
}) {
  const [orig, exec] = await Promise.all([
    db.exercise.findUnique({ where: { id: params.originalExerciseId }, select: { namePt: true } }),
    db.exercise.findUnique({ where: { id: params.executedExerciseId }, select: { namePt: true } }),
  ]);

  const entry = await db.exerciseSubstitutionLog.create({
    data: {
      sessionId: params.sessionId ?? null,
      exerciseSessionId: params.exerciseSessionId ?? null,
      studentId: params.studentId,
      trainerId: params.trainerId ?? null,
      originalExerciseId: params.originalExerciseId,
      executedExerciseId: params.executedExerciseId,
      originalName: orig?.namePt ?? "Exercício original",
      executedName: exec?.namePt ?? "Exercício substituto",
      reason: params.reason.trim().slice(0, 300),
      authorizationType: params.authorizationType,
      setsCompleted: params.setsCompleted ?? 0,
      repsSummary: params.repsSummary ?? null,
      loadUsedKg: params.loadUsedKg ?? null,
    },
  });

  if (params.trainerId) {
    const trainer = await db.trainerProfile.findUnique({
      where: { id: params.trainerId },
      select: { userId: true },
    });
    if (trainer) {
      await createNotification({
        userId: trainer.userId,
        type: "EXERCISE_SUBSTITUTION_ALERT",
        title: "Substituição de exercício registrada",
        body: `${entry.originalName} → ${entry.executedName} (${entry.reason}).`,
        linkUrl: "/personal/academias",
        dedupeKey: `sub-log:${entry.id}`,
      }).catch(() => {});
    }
  }

  return entry;
}

export async function listSubstitutionLogsForTrainer(trainerId: string) {
  return db.exerciseSubstitutionLog.findMany({
    where: { trainerId },
    orderBy: { occurredAt: "desc" },
    take: 80,
    include: {
      student: { select: { user: { select: { name: true } } } },
    },
  });
}

export async function upsertSubstitutionPreset(
  ownerUserId: string,
  input: {
    id?: string;
    name: string;
    sourceExerciseId: string;
    alternativeConfigs: AlternativeConfigDTO[];
    blockedExerciseIds?: string[];
    organizationId?: string | null;
  },
) {
  if (input.organizationId) {
    await assertOrgMemberAccess(ownerUserId, input.organizationId, false);
  }
  if (input.id) {
    const existing = await db.substitutionPreset.findUnique({ where: { id: input.id } });
    if (!existing || existing.ownerUserId !== ownerUserId) {
      throw new HttpError(403, "FORBIDDEN_PRESET", "Conjunto de substituições não encontrado.");
    }
    return db.substitutionPreset.update({
      where: { id: input.id },
      data: {
        name: input.name.trim().slice(0, 100),
        alternativeConfigs: input.alternativeConfigs as unknown as Prisma.InputJsonValue,
        blockedExerciseIds: input.blockedExerciseIds ?? [],
      },
    });
  }

  const created = await db.substitutionPreset.create({
    data: {
      ownerUserId,
      organizationId: input.organizationId ?? null,
      name: input.name.trim().slice(0, 100),
      sourceExerciseId: input.sourceExerciseId,
      alternativeConfigs: input.alternativeConfigs as unknown as Prisma.InputJsonValue,
      blockedExerciseIds: input.blockedExerciseIds ?? [],
    },
  });

  await recordAuditLog({
    actorUserId: ownerUserId,
    action: "SUBSTITUTION_PRESET_CREATED",
    entityType: "SubstitutionPreset",
    entityId: created.id,
  });

  return created;
}

export async function listSubstitutionPresets(ownerUserId: string) {
  return db.substitutionPreset.findMany({
    where: { ownerUserId },
    orderBy: { updatedAt: "desc" },
  });
}
