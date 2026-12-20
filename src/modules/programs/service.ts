import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { assertOrgMemberAccess } from "@/modules/organizations/service";
import { HttpError } from "@/modules/tenant/guard";

async function assertCanReadProgram(
  userId: string,
  program: { scope: string; authorUserId: string; organizationId: string | null; validationStatus: string },
) {
  if ((program.scope === "OFFICIAL" && program.validationStatus === "VALIDATED") || program.authorUserId === userId) {
    return;
  }
  if (program.scope === "ORGANIZATION" && program.organizationId) {
    await assertOrgMemberAccess(userId, program.organizationId, false);
    return;
  }
  throw new HttpError(403, "FORBIDDEN_PROGRAM", "Sem permissão para acessar este programa privado.");
}

export interface ProgramDayExerciseDraft {
  exerciseId?: string | null;
  namePt: string;
  sets: number;
  repsRange: string;
  restSeconds?: number;
  trainingMethod?: string;
  notes?: string | null;
}

export interface ProgramDayDraft {
  label: string;
  name: string;
  exercises: ProgramDayExerciseDraft[];
}

export async function createTrainingProgram(
  authorUserId: string,
  input: {
    baseId?: string;
    scope?: "OFFICIAL" | "PRIVATE" | "ORGANIZATION";
    organizationId?: string | null;
    name: string;
    description: string;
    category: string;
    goal: string;
    level: string;
    modality: string;
    divisionType: string;
    frequencyPerWeek: number;
    estimatedMinutes: number;
    plannedWeeks: number;
    environmentType: string;
    requiredEquipment?: string[];
    restrictionsJson?: Record<string, unknown> | null;
    daysJson: ProgramDayDraft[];
    referencesText?: string | null;
  },
  isAdmin = false,
) {
  const safeScope = input.scope === "OFFICIAL" && !isAdmin ? "PRIVATE" : (input.scope ?? "PRIVATE");
  const base = input.baseId ? await db.trainingProgram.findFirstOrThrow({
    where: { id: input.baseId, authorUserId, isArchived: false },
  }) : null;
  if (safeScope === "ORGANIZATION" && !input.organizationId)
    throw new HttpError(400, "ORG_REQUIRED", "Selecione a organização.");
  const exercises = input.daysJson.flatMap(day => day.exercises);
  if (!input.daysJson.length || input.daysJson.some(day => !day.exercises.length) || exercises.some(ex => !ex.exerciseId))
    throw new HttpError(400, "EMPTY_PROGRAM", "Cada ficha precisa de exercícios da biblioteca.");
  const ids = [...new Set(exercises.map(ex => ex.exerciseId!))];
  const catalog = await db.exercise.findMany({
    where: { id: { in: ids }, isActive: true, trainerId: null },
    select: { id: true, namePt: true, equipment: { select: { namePt: true } } },
  });
  if (catalog.length !== ids.length)
    throw new HttpError(400, "INVALID_EXERCISE", "Selecione exercícios oficiais ativos.");
  for (const ex of exercises) ex.namePt = catalog.find(row => row.id === ex.exerciseId)!.namePt;
  if (input.organizationId) {
    await assertOrgMemberAccess(authorUserId, input.organizationId, false);
  }
  // Nenhum programa gerado é publicado como oficial sem validação profissional
  const validationStatus = safeScope === "OFFICIAL" ? "PENDING_REVIEW" : "DRAFT";

  return db.trainingProgram.create({
    data: {
      authorUserId,
      organizationId: safeScope === 'ORGANIZATION' ? input.organizationId : null,
      version: (base?.version ?? 0) + 1,
      scope: safeScope,
      name: input.name.trim().slice(0, 140),
      description: input.description.trim().slice(0, 1500),
      category: input.category,
      goal: input.goal.trim().slice(0, 120),
      level: input.level,
      modality: input.modality,
      divisionType: input.divisionType,
      frequencyPerWeek: Math.max(1, Math.min(7, input.frequencyPerWeek)),
      estimatedMinutes: Math.max(15, Math.min(180, input.estimatedMinutes)),
      plannedWeeks: Math.max(1, Math.min(52, input.plannedWeeks)),
      environmentType: input.environmentType,
      requiredEquipment: [...new Set([...(input.requiredEquipment ?? []), ...catalog.map(ex => ex.equipment.namePt)])],
      restrictionsJson: (input.restrictionsJson ?? undefined) as Prisma.InputJsonValue | undefined,
      daysJson: input.daysJson as unknown as Prisma.InputJsonValue,
      validationStatus,
      referencesText: input.referencesText?.trim() || null,
    },
  });
}

export async function listTrainingPrograms(params: {
  userId: string;
  scope?: string;
  category?: string;
  environmentType?: string;
  search?: string;
  includeArchived?: boolean;
}) {
  return db.trainingProgram.findMany({
    where: {
      ...(params.includeArchived ? {} : { isArchived: false }),
      ...(params.category ? { category: params.category } : {}),
      ...(params.environmentType ? { environmentType: params.environmentType } : {}),
      ...(params.search
        ? {
            AND: [{ OR: [
              { name: { contains: params.search.trim(), mode: "insensitive" } },
              { description: { contains: params.search.trim(), mode: "insensitive" } },
              { goal: { contains: params.search.trim(), mode: "insensitive" } },
            ] }],
          }
        : {}),
      OR:
        params.scope === "OFFICIAL"
          ? [{ scope: "OFFICIAL", validationStatus: "VALIDATED" }]
          : params.scope === "PRIVATE"
            ? [{ scope: "PRIVATE", authorUserId: params.userId }]
            : [
                { scope: "OFFICIAL", validationStatus: "VALIDATED" },
                { authorUserId: params.userId },
                { scope: "ORGANIZATION", organization: { members: { some: { userId: params.userId } } } },
              ],
    },
    orderBy: [{ validationStatus: "asc" }, { updatedAt: "desc" }],
    take: 80,
  });
}

export async function duplicateTrainingProgram(actorUserId: string, programId: string) {
  const source = await db.trainingProgram.findUnique({ where: { id: programId } });
  if (!source) throw new HttpError(404, "PROGRAM_NOT_FOUND", "Programa não encontrado.");
  await assertCanReadProgram(actorUserId, source);
  return db.trainingProgram.create({
    data: {
      authorUserId: actorUserId,
      scope: "PRIVATE",
      name: `${source.name} (Cópia)`,
      description: source.description,
      category: source.category,
      goal: source.goal,
      level: source.level,
      modality: source.modality,
      divisionType: source.divisionType,
      frequencyPerWeek: source.frequencyPerWeek,
      estimatedMinutes: source.estimatedMinutes,
      plannedWeeks: source.plannedWeeks,
      environmentType: source.environmentType,
      requiredEquipment: source.requiredEquipment,
      restrictionsJson: (source.restrictionsJson ?? undefined) as Prisma.InputJsonValue | undefined,
      daysJson: source.daysJson as Prisma.InputJsonValue,
      version: source.version + 1,
      validationStatus: "DRAFT",
      referencesText: source.referencesText,
    },
  });
}

export async function toggleFavoriteProgram(userId: string, programId: string) {
  const prog = await db.trainingProgram.findUnique({ where: { id: programId } });
  if (!prog) throw new HttpError(404, "PROGRAM_NOT_FOUND", "Programa não encontrado.");
  await assertCanReadProgram(userId, prog);
  const favs = new Set(prog.isFavoritedBy);
  if (favs.has(userId)) favs.delete(userId);
  else favs.add(userId);
  return db.trainingProgram.update({
    where: { id: programId },
    data: { isFavoritedBy: Array.from(favs) },
  });
}

/**
 * Assistente determinístico de compatibilidade de programas.
 * NUNCA prescreve automaticamente apenas por peso, sexo, idade ou aparência.
 */
export async function recommendProgramsForProfile(
  userId: string,
  criteria: {
    goal?: string;
    level?: string;
    frequencyPerWeek?: number;
    maxMinutesPerSession?: number;
    environmentType?: string;
    availableEquipment?: string[];
    modality?: string;
    restrictions?: string[];
  },
) {
  const programs = (await listTrainingPrograms({ userId })).filter(p => p.validationStatus === 'VALIDATED' || (p.authorUserId === userId && p.scope === 'PRIVATE' && criteria.availableEquipment === undefined));
  const eqSet = new Set((criteria.availableEquipment ?? []).map((e) => e.toLowerCase()));
  const restrictionList = (criteria.restrictions ?? []).map((r) => r.toLowerCase());

  const scored = programs.map((p) => {
    let score = 0;
    const matchReasons: string[] = [];
    const incompatibilities: string[] = [];

    if (criteria.goal && p.goal.toLowerCase().includes(criteria.goal.toLowerCase())) {
      score += 30;
      matchReasons.push(`Objetivo alinhado (${p.goal}).`);
    }
    if (criteria.level && p.level === criteria.level) {
      score += 20;
      matchReasons.push(`Nível compatível (${p.level}).`);
    }
    if (criteria.modality && p.modality === criteria.modality) {
      score += 15;
      matchReasons.push(`Modalidade correspondente (${p.modality}).`);
    }
    if (criteria.environmentType && p.environmentType === criteria.environmentType) {
      score += 15;
      matchReasons.push(`Adequado para o ambiente ${p.environmentType}.`);
    }
    if (criteria.frequencyPerWeek) {
      const diff = Math.abs(p.frequencyPerWeek - criteria.frequencyPerWeek);
      if (diff === 0) {
        score += 15;
        matchReasons.push(`Frequência exata (${p.frequencyPerWeek}x/semana).`);
      } else if (diff === 1) {
        score += 7;
      } else {
        incompatibilities.push(`Frequência diferente (${p.frequencyPerWeek}x vs ${criteria.frequencyPerWeek}x).`);
      }
    }
    if (criteria.maxMinutesPerSession && p.estimatedMinutes > criteria.maxMinutesPerSession) {
      incompatibilities.push(`Duração estimada (${p.estimatedMinutes} min) acima do tempo disponível (${criteria.maxMinutesPerSession} min).`);
    } else if (criteria.maxMinutesPerSession) {
      score += 5;
    }

    if (criteria.availableEquipment !== undefined && p.requiredEquipment.length > 0) {
      const missing = p.requiredEquipment.filter((req) => !eqSet.has(req.toLowerCase()));
      if (missing.length > 0) {
        incompatibilities.push(`Equipamentos não informados: ${missing.join(", ")}.`);
      } else {
        matchReasons.push("Todos os equipamentos necessários disponíveis.");
      }
    }

    if (restrictionList.length > 0 && p.restrictionsJson && typeof p.restrictionsJson === "object") {
      const blocked = JSON.stringify(p.restrictionsJson).toLowerCase();
      for (const r of restrictionList) {
        if (blocked.includes(r)) {
          incompatibilities.push(`Atenção à restrição: ${r}.`);
        }
      }
    }

    return {
      program: p,
      score,
      matchReasons,
      incompatibilities,
      requiresProfessionalReview: true,
    };
  });

  return scored
    .sort((a, b) => a.incompatibilities.length - b.incompatibilities.length || b.score - a.score)
    .slice(0, 15);
}

/**
 * Aplica um programa a um ou vários alunos gerando cópias INDEPENDENTES de WorkoutPlan.
 * Alterações futuras no programa NÃO modificam fichas individuais já atribuídas.
 */
export async function applyProgramToStudents(params: {
  actorUserId: string;
  trainerId: string;
  programId: string;
  studentIds: string[];
  publishImmediately?: boolean;
}) {
  const program = await db.trainingProgram.findUnique({ where: { id: params.programId } });
  if (!program) throw new HttpError(404, "PROGRAM_NOT_FOUND", "Programa não encontrado.");
  await assertCanReadProgram(params.actorUserId, program);

  const uniqueStudentIds = Array.from(new Set(params.studentIds));
  const ownedLinks = await db.trainerStudent.findMany({
    where: {
      trainerId: params.trainerId,
      studentId: { in: uniqueStudentIds },
      status: "ACTIVE",
    },
    include: { student: { include: { user: { select: { name: true } } } } },
  });
  if (ownedLinks.length !== uniqueStudentIds.length) {
    throw new HttpError(403, "FORBIDDEN_STUDENT", "Você só pode aplicar programas aos seus próprios alunos ativos.");
  }

  if (program.isArchived || (params.publishImmediately && program.validationStatus !== "VALIDATED"))
    throw new HttpError(409, "PROGRAM_NOT_READY", "Revise o programa antes de publicar.");
  const allDays = (Array.isArray(program.daysJson) ? program.daysJson : []) as unknown as ProgramDayDraft[];
  if (!allDays.length || allDays.some(day => !day.exercises.length))
    throw new HttpError(400, "EMPTY_PROGRAM", "O programa contém fichas vazias.");
  const createdPlans = await db.$transaction(async tx => {
    const exerciseIds = [...new Set(allDays.flatMap(day => day.exercises.map(ex => ex.exerciseId ?? "")))];
    if (await tx.exercise.count({ where: { id: { in: exerciseIds }, isActive: true, trainerId: null } }) !== exerciseIds.length)
      throw new HttpError(400, "INVALID_EXERCISE", "Revise os exercícios da biblioteca.");
    const copies = [];
    for (const link of ownedLinks) {
      const wp = await tx.workoutPlan.create({
        data: {
          trainerId: params.trainerId,
          studentId: link.studentId,
          programId: program.id,
          name: program.name,
          goal: program.goal,
          status: params.publishImmediately ? "PUBLISHED" : "DRAFT",
          isActive: Boolean(params.publishImmediately),
          publishedAt: params.publishImmediately ? new Date() : null,
          version: 1,
        },
      });

      for (let dIdx = 0; dIdx < allDays.length; dIdx++) {
        const d = allDays[dIdx];
        const wd = await tx.workoutDay.create({
          data: {
            planId: wp.id,
            label: d.label || String.fromCharCode(65 + dIdx),
            name: d.name || `Treino ${d.label}`,
            orderIndex: dIdx,
          },
        });

        for (let eIdx = 0; eIdx < (d.exercises ?? []).length; eIdx++) {
          const ex = d.exercises[eIdx];
          const resolvedExId = ex.exerciseId!;

          await tx.workoutExercise.create({
            data: {
              dayId: wd.id,
              exerciseId: resolvedExId,
              orderIndex: eIdx,
              sets: Math.max(1, ex.sets || 3),
              repsRange: ex.repsRange || "10-12",
              restSeconds: ex.restSeconds ?? 60,
              trainingMethod: ex.trainingMethod || "TRADITIONAL",
              notes: ex.notes ?? null,
            },
          });
        }
      }
      copies.push({ studentId: link.studentId, studentName: link.student.user.name, plan: wp });
    }
    return copies;
  }, { timeout: 30000 });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "PROGRAM_APPLIED_TO_STUDENTS",
    entityType: "TrainingProgram",
    entityId: program.id,
    metadata: { count: createdPlans.length, studentIds: uniqueStudentIds },
  });

  return createdPlans;
}
