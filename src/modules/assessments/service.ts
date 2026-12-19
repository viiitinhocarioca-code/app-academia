import type { Prisma } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { createNotification } from "@/modules/notifications/service";
import { assertTrainerOwnsStudent, HttpError } from "@/modules/tenant/guard";
import {
  computeBmi,
  computeBodyMassBreakdown,
  type AnamnesisDTO,
  type AssessmentRevisionEntry,
  type AssessmentStatusType,
  type BodyCompositionDTO,
  type BodyMeasurementsDTO,
  type PhysicalAssessmentDTO,
  type ProgressPhotoDTO,
  type ProgressPhotoPoseType,
} from "./contracts";
import {
  readPrivatePhotoBuffer,
  removePrivatePhotoFile,
  savePrivatePhotoBuffer,
  signPhotoAccessToken,
  verifyPhotoAccessToken,
} from "./photo-storage";

function serializeAnamnesis(row: {
  id: string;
  studentId: string;
  trainerId: string;
  sportExperience: string | null;
  weeklyTrainingFreq: number | null;
  primaryGoals: string | null;
  reportedLimitations: string | null;
  injuryHistory: string | null;
  surgeriesHistory: string | null;
  healthConditions: string | null;
  voluntaryMedications: string | null;
  preferences: string | null;
  notes: string | null;
  updatedAt: Date;
}): AnamnesisDTO {
  return {
    id: row.id,
    studentId: row.studentId,
    trainerId: row.trainerId,
    sportExperience: row.sportExperience,
    weeklyTrainingFreq: row.weeklyTrainingFreq,
    primaryGoals: row.primaryGoals,
    reportedLimitations: row.reportedLimitations,
    injuryHistory: row.injuryHistory,
    surgeriesHistory: row.surgeriesHistory,
    healthConditions: row.healthConditions,
    voluntaryMedications: row.voluntaryMedications,
    preferences: row.preferences,
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function normalizeComposition(
  raw: unknown,
  weightKg?: number | null,
): BodyCompositionDTO {
  const obj =
    raw && typeof raw === "object"
      ? (raw as Partial<BodyCompositionDTO>)
      : ({} as Partial<BodyCompositionDTO>);
  const source =
    obj.source === "MEASURED" ||
    obj.source === "ESTIMATED" ||
    obj.source === "SELF_REPORTED"
      ? obj.source
      : "MEASURED";

  const derived = computeBodyMassBreakdown(weightKg, obj.bodyFatPercent);

  return {
    bodyFatPercent: obj.bodyFatPercent ?? null,
    fatMassKg: obj.fatMassKg ?? derived.fatMassKg,
    leanMassKg: obj.leanMassKg ?? derived.leanMassKg,
    muscleMassKg: obj.muscleMassKg ?? null,
    bodyWaterPercent: obj.bodyWaterPercent ?? null,
    bioimpedanceJson: obj.bioimpedanceJson ?? null,
    skinfoldsMmJson: obj.skinfoldsMmJson ?? null,
    source,
    formulaUsed: obj.formulaUsed ?? null,
  };
}

function serializeAssessment(row: {
  id: string;
  trainerId: string;
  studentId: string;
  version: number;
  previousVersionId: string | null;
  status: AssessmentStatusType;
  assessmentDate: string;
  nextAssessmentDate: string | null;
  weightKg: number | null;
  heightCm: number | null;
  bmi: number | null;
  goal: string | null;
  notes: string | null;
  measurementUnit: string;
  methodology: string | null;
  measurementsJson: unknown;
  compositionJson: unknown;
  revisionHistoryJson: unknown;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): PhysicalAssessmentDTO {
  return {
    id: row.id,
    trainerId: row.trainerId,
    studentId: row.studentId,
    version: row.version,
    previousVersionId: row.previousVersionId,
    status: row.status,
    assessmentDate: row.assessmentDate,
    nextAssessmentDate: row.nextAssessmentDate,
    weightKg: row.weightKg,
    heightCm: row.heightCm,
    bmi: row.bmi,
    goal: row.goal,
    notes: row.notes,
    measurementUnit: row.measurementUnit,
    methodology: row.methodology,
    measurements:
      row.measurementsJson && typeof row.measurementsJson === "object"
        ? (row.measurementsJson as BodyMeasurementsDTO)
        : {},
    composition: normalizeComposition(row.compositionJson, row.weightKg),
    revisionHistory: Array.isArray(row.revisionHistoryJson)
      ? (row.revisionHistoryJson as AssessmentRevisionEntry[])
      : [],
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ─── Anamnese ────────────────────────────────────────────────────

export async function getAnamnesisForTrainer(
  trainerId: string,
  studentId: string,
  actorUserId?: string,
): Promise<AnamnesisDTO | null> {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);
  const row = await db.studentAnamnesis.findUnique({
    where: { studentId },
  });
  if (!row || row.trainerId !== trainerId) return null;
  return serializeAnamnesis(row);
}

export async function getAnamnesisForStudent(
  studentId: string,
): Promise<AnamnesisDTO | null> {
  const row = await db.studentAnamnesis.findUnique({
    where: { studentId },
  });
  return row ? serializeAnamnesis(row) : null;
}

export async function upsertAnamnesisForTrainer(
  trainerId: string,
  studentId: string,
  actorUserId: string,
  input: {
    sportExperience?: string | null;
    weeklyTrainingFreq?: number | null;
    primaryGoals?: string | null;
    reportedLimitations?: string | null;
    injuryHistory?: string | null;
    surgeriesHistory?: string | null;
    healthConditions?: string | null;
    voluntaryMedications?: string | null;
    preferences?: string | null;
    notes?: string | null;
  },
): Promise<AnamnesisDTO> {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);

  const saved = await db.studentAnamnesis.upsert({
    where: { studentId },
    create: {
      studentId,
      trainerId,
      sportExperience: input.sportExperience?.trim() || null,
      weeklyTrainingFreq: input.weeklyTrainingFreq ?? null,
      primaryGoals: input.primaryGoals?.trim() || null,
      reportedLimitations: input.reportedLimitations?.trim() || null,
      injuryHistory: input.injuryHistory?.trim() || null,
      surgeriesHistory: input.surgeriesHistory?.trim() || null,
      healthConditions: input.healthConditions?.trim() || null,
      voluntaryMedications: input.voluntaryMedications?.trim() || null,
      preferences: input.preferences?.trim() || null,
      notes: input.notes?.trim() || null,
    },
    update: {
      trainerId,
      sportExperience: input.sportExperience?.trim() || null,
      weeklyTrainingFreq: input.weeklyTrainingFreq ?? null,
      primaryGoals: input.primaryGoals?.trim() || null,
      reportedLimitations: input.reportedLimitations?.trim() || null,
      injuryHistory: input.injuryHistory?.trim() || null,
      surgeriesHistory: input.surgeriesHistory?.trim() || null,
      healthConditions: input.healthConditions?.trim() || null,
      voluntaryMedications: input.voluntaryMedications?.trim() || null,
      preferences: input.preferences?.trim() || null,
      notes: input.notes?.trim() || null,
    },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "ANAMNESIS_SAVED",
    entityType: "StudentAnamnesis",
    entityId: saved.id,
    metadata: { studentId },
  });

  return serializeAnamnesis(saved);
}

// ─── Avaliações Físicas ──────────────────────────────────────────

export async function listStudentAssessmentsForTrainer(
  trainerId: string,
  studentId: string,
  actorUserId?: string,
): Promise<PhysicalAssessmentDTO[]> {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);
  const rows = await db.physicalAssessment.findMany({
    where: { trainerId, studentId },
    orderBy: [{ assessmentDate: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(serializeAssessment);
}

export async function listStudentAssessmentsForStudent(
  studentId: string,
): Promise<PhysicalAssessmentDTO[]> {
  const rows = await db.physicalAssessment.findMany({
    where: {
      studentId,
      status: { in: ["PUBLISHED", "SUPERSEDED"] },
    },
    orderBy: [{ assessmentDate: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(serializeAssessment);
}

export async function createPhysicalAssessment(
  trainerId: string,
  studentId: string,
  actorUserId: string,
  input: {
    assessmentDate: string;
    nextAssessmentDate?: string | null;
    status?: "DRAFT" | "IN_REVIEW";
    weightKg?: number | null;
    heightCm?: number | null;
    goal?: string | null;
    notes?: string | null;
    measurementUnit?: string;
    methodology?: string | null;
    measurements?: BodyMeasurementsDTO;
    composition?: Partial<BodyCompositionDTO>;
  },
): Promise<PhysicalAssessmentDTO> {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);

  const bmi = computeBmi(input.weightKg, input.heightCm);
  const normalizedComp = normalizeComposition(input.composition, input.weightKg);

  const created = await db.physicalAssessment.create({
    data: {
      trainerId,
      studentId,
      status: input.status ?? "DRAFT",
      assessmentDate: input.assessmentDate,
      nextAssessmentDate: input.nextAssessmentDate || null,
      weightKg: input.weightKg ?? null,
      heightCm: input.heightCm ?? null,
      bmi,
      goal: input.goal?.trim() || null,
      notes: input.notes?.trim() || null,
      measurementUnit: input.measurementUnit || "cm",
      methodology: input.methodology?.trim() || null,
      measurementsJson: (input.measurements ?? {}) as Prisma.InputJsonValue,
      compositionJson: normalizedComp as unknown as Prisma.InputJsonValue,
      revisionHistoryJson: [] as Prisma.InputJsonValue,
    },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "ASSESSMENT_CREATED",
    entityType: "PhysicalAssessment",
    entityId: created.id,
    metadata: { studentId, status: created.status, assessmentDate: created.assessmentDate },
  });

  return serializeAssessment(created);
}

export async function updatePhysicalAssessment(
  trainerId: string,
  assessmentId: string,
  actorUserId: string,
  input: {
    assessmentDate?: string;
    nextAssessmentDate?: string | null;
    status?: "DRAFT" | "IN_REVIEW";
    weightKg?: number | null;
    heightCm?: number | null;
    goal?: string | null;
    notes?: string | null;
    measurementUnit?: string;
    methodology?: string | null;
    measurements?: BodyMeasurementsDTO;
    composition?: Partial<BodyCompositionDTO>;
  },
  expectedStudentId?: string,
): Promise<PhysicalAssessmentDTO> {
  const existing = await db.physicalAssessment.findUnique({
    where: { id: assessmentId },
  });
  if (!existing) {
    throw new HttpError(404, "ASSESSMENT_NOT_FOUND", "Avaliação física não encontrada.");
  }
  if (existing.trainerId !== trainerId || (expectedStudentId && existing.studentId !== expectedStudentId)) {
    await recordAuditLog({
      actorUserId,
      trainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "PhysicalAssessment",
      entityId: assessmentId,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Acesso negado à avaliação solicitada.",
    );
  }

  const nextWeight =
    input.weightKg !== undefined ? input.weightKg : existing.weightKg;
  const nextHeight =
    input.heightCm !== undefined ? input.heightCm : existing.heightCm;
  const nextBmi = computeBmi(nextWeight, nextHeight);
  const nextMeasurements =
    input.measurements !== undefined
      ? input.measurements
      : ((existing.measurementsJson ?? {}) as BodyMeasurementsDTO);
  const nextComposition =
    input.composition !== undefined
      ? normalizeComposition(input.composition, nextWeight)
      : normalizeComposition(existing.compositionJson, nextWeight);

  const history = Array.isArray(existing.revisionHistoryJson)
    ? ([...existing.revisionHistoryJson] as unknown as AssessmentRevisionEntry[])
    : [];

  let nextVersion = existing.version;
  if (existing.status === "PUBLISHED") {
    // Preserva integralmente o snapshot anterior antes de registrar correção pós-publicação
    history.push({
      version: existing.version,
      editedAt: new Date().toISOString(),
      editedByUserId: actorUserId,
      weightKg: existing.weightKg,
      heightCm: existing.heightCm,
      bmi: existing.bmi,
      measurementsJson: (existing.measurementsJson ?? {}) as BodyMeasurementsDTO,
      compositionJson: normalizeComposition(existing.compositionJson, existing.weightKg),
      notes: existing.notes,
    });
    nextVersion += 1;
  }

  const updated = await db.physicalAssessment.update({
    where: { id: assessmentId },
    data: {
      version: nextVersion,
      status: existing.status === "PUBLISHED" ? "PUBLISHED" : (input.status ?? existing.status),
      assessmentDate: input.assessmentDate ?? existing.assessmentDate,
      nextAssessmentDate:
        input.nextAssessmentDate !== undefined
          ? input.nextAssessmentDate || null
          : existing.nextAssessmentDate,
      weightKg: nextWeight,
      heightCm: nextHeight,
      bmi: nextBmi,
      goal: input.goal !== undefined ? input.goal?.trim() || null : existing.goal,
      notes: input.notes !== undefined ? input.notes?.trim() || null : existing.notes,
      measurementUnit: input.measurementUnit ?? existing.measurementUnit,
      methodology:
        input.methodology !== undefined
          ? input.methodology?.trim() || null
          : existing.methodology,
      measurementsJson: nextMeasurements as Prisma.InputJsonValue,
      compositionJson: nextComposition as unknown as Prisma.InputJsonValue,
      revisionHistoryJson: history as unknown as Prisma.InputJsonValue,
    },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "ASSESSMENT_UPDATED",
    entityType: "PhysicalAssessment",
    entityId: updated.id,
    metadata: { version: updated.version, status: updated.status },
  });

  return serializeAssessment(updated);
}

export async function publishPhysicalAssessment(
  trainerId: string,
  assessmentId: string,
  actorUserId: string,
  expectedStudentId?: string,
): Promise<PhysicalAssessmentDTO> {
  const existing = await db.physicalAssessment.findUnique({
    where: { id: assessmentId },
  });
  if (!existing) {
    throw new HttpError(404, "ASSESSMENT_NOT_FOUND", "Avaliação física não encontrada.");
  }
  if (existing.trainerId !== trainerId || (expectedStudentId && existing.studentId !== expectedStudentId)) {
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Acesso negado à avaliação solicitada.",
    );
  }

  const updated = await db.physicalAssessment.update({
    where: { id: assessmentId },
    data: {
      status: "PUBLISHED",
      publishedAt: existing.publishedAt ?? new Date(),
    },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "ASSESSMENT_PUBLISHED",
    entityType: "PhysicalAssessment",
    entityId: updated.id,
    metadata: { studentId: updated.studentId, version: updated.version },
  });

  try {
    const student = await db.studentProfile.findUnique({
      where: { id: updated.studentId },
      select: { userId: true, timezone: true },
    });
    if (student) {
      await createNotification({
        userId: student.userId,
        trainerId,
        type: "ASSESSMENT_AVAILABLE",
        title: "Avaliação física disponível",
        body: `Sua avaliação física de ${updated.assessmentDate} (v${updated.version}) foi publicada pelo seu personal.`,
        linkUrl: "/app/avaliacoes",
        dedupeKey: `assessment-pub:${updated.id}:v${updated.version}`,
        timeZone: student.timezone,
      });
    }
  } catch (err) {
    console.warn("[NOTIFY_ASSESSMENT_WARNING]", err);
  }

  try {
    const { evaluateStudentGamification } = await import(
      "@/modules/gamification/service"
    );
    await evaluateStudentGamification(updated.studentId, { notify: true });
  } catch (gamErr) {
    console.warn("[GAMIFICATION_ASSESSMENT_WARNING]", gamErr);
  }

  return serializeAssessment(updated);
}

export async function comparePhysicalAssessments(
  assessmentAId: string,
  assessmentBId: string,
  scope: { trainerId?: string | null; studentId?: string | null },
) {
  const [a, b] = await Promise.all([
    db.physicalAssessment.findUnique({ where: { id: assessmentAId } }),
    db.physicalAssessment.findUnique({ where: { id: assessmentBId } }),
  ]);
  if (!a || !b) {
    throw new HttpError(404, "ASSESSMENT_NOT_FOUND", "Avaliação não encontrada para comparação.");
  }

  if (scope.studentId) {
    if (
      a.studentId !== scope.studentId ||
      b.studentId !== scope.studentId ||
      (a.status !== "PUBLISHED" && a.status !== "SUPERSEDED") ||
      (b.status !== "PUBLISHED" && b.status !== "SUPERSEDED")
    ) {
      throw new HttpError(403, "FORBIDDEN_ASSESSMENT", "Acesso negado à comparação.");
    }
  } else if (scope.trainerId) {
    if (a.trainerId !== scope.trainerId || b.trainerId !== scope.trainerId) {
      throw new HttpError(403, "FORBIDDEN_TENANT_RESOURCE", "Acesso negado.");
    }
  }

  const dtoA = serializeAssessment(a);
  const dtoB = serializeAssessment(b);
  const numDelta = (v1?: number | null, v2?: number | null) =>
    v1 !== null && v1 !== undefined && v2 !== null && v2 !== undefined
      ? Number((v2 - v1).toFixed(2))
      : null;

  return {
    baseline: dtoA,
    comparison: dtoB,
    deltas: {
      weightKg: numDelta(dtoA.weightKg, dtoB.weightKg),
      bmi: numDelta(dtoA.bmi, dtoB.bmi),
      bodyFatPercent: numDelta(
        dtoA.composition.bodyFatPercent,
        dtoB.composition.bodyFatPercent,
      ),
      fatMassKg: numDelta(dtoA.composition.fatMassKg, dtoB.composition.fatMassKg),
      leanMassKg: numDelta(dtoA.composition.leanMassKg, dtoB.composition.leanMassKg),
      waistCm: numDelta(dtoA.measurements.waistCm, dtoB.measurements.waistCm),
      chestCm: numDelta(dtoA.measurements.chestCm, dtoB.measurements.chestCm),
      rightArmCm: numDelta(
        dtoA.measurements.rightArmCm,
        dtoB.measurements.rightArmCm,
      ),
      rightThighCm: numDelta(
        dtoA.measurements.rightThighCm,
        dtoB.measurements.rightThighCm,
      ),
    },
  };
}

// ─── Evolução Corporal Real ──────────────────────────────────────

export async function getBodyEvolutionSummary(
  studentId: string,
  trainerIdFilter?: string,
) {
  const rows = await db.physicalAssessment.findMany({
    where: {
      studentId,
      ...(trainerIdFilter ? { trainerId: trainerIdFilter } : {}),
      status: { in: ["PUBLISHED", "SUPERSEDED"] },
    },
    orderBy: [{ assessmentDate: "asc" }, { createdAt: "asc" }],
  });

  const points = rows.map((row) => {
    const dto = serializeAssessment(row);
    return {
      assessmentId: dto.id,
      date: dto.assessmentDate,
      weightKg: dto.weightKg,
      bmi: dto.bmi,
      bodyFatPercent: dto.composition.bodyFatPercent ?? null,
      fatMassKg: dto.composition.fatMassKg ?? null,
      leanMassKg: dto.composition.leanMassKg ?? null,
      muscleMassKg: dto.composition.muscleMassKg ?? null,
      waistCm: dto.measurements.waistCm ?? null,
      abdomenCm: dto.measurements.abdomenCm ?? null,
      chestCm: dto.measurements.chestCm ?? null,
      rightArmCm: dto.measurements.rightArmCm ?? null,
      leftArmCm: dto.measurements.leftArmCm ?? null,
      rightThighCm: dto.measurements.rightThighCm ?? null,
      leftThighCm: dto.measurements.leftThighCm ?? null,
      source: dto.composition.source,
    };
  });

  return {
    totalPublishedAssessments: points.length,
    latest: points[points.length - 1] ?? null,
    points,
  };
}

// ─── Fotografias Privadas ────────────────────────────────────────

function toPhotoDTO(
  row: {
    id: string;
    assessmentId: string | null;
    pose: ProgressPhotoPoseType;
    takenDate: string;
    mimeType: string;
    sizeBytes: number;
    shareWithTrainer: boolean;
    notes: string | null;
    createdAt: Date;
  },
  viewerUserId: string,
): ProgressPhotoDTO {
  const token = signPhotoAccessToken(row.id, viewerUserId, 900);
  return {
    id: row.id,
    assessmentId: row.assessmentId,
    pose: row.pose,
    takenDate: row.takenDate,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    shareWithTrainer: row.shareWithTrainer,
    notes: row.notes,
    signedUrl: `/api/assessments/photos/${row.id}?token=${encodeURIComponent(token)}`,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function uploadProgressPhoto(
  actor: SessionUser,
  input: {
    studentId: string;
    pose: ProgressPhotoPoseType;
    takenDate: string;
    buffer: Buffer;
    shareWithTrainer?: boolean;
    assessmentId?: string | null;
    notes?: string | null;
  },
): Promise<ProgressPhotoDTO> {
  let trainerId = "";

  if (actor.role === "STUDENT") {
    if (actor.studentId !== input.studentId) {
      throw new HttpError(403, "FORBIDDEN_STUDENT_RESOURCE", "Acesso negado.");
    }
    const link = await db.trainerStudent.findFirst({
      where: { studentId: input.studentId, status: "ACTIVE" },
      select: { trainerId: true },
    });
    if (!link) {
      throw new HttpError(403, "STUDENT_NOT_LINKED", "Nenhum personal vinculado.");
    }
    trainerId = link.trainerId;
  } else if (actor.role === "TRAINER" && actor.trainerId) {
    await assertTrainerOwnsStudent(actor.trainerId, input.studentId, actor.id);
    trainerId = actor.trainerId;
  } else {
    throw new HttpError(403, "FORBIDDEN_ROLE", "Perfil sem permissão.");
  }

  let validatedAssessmentId: string | null = null;
  if (input.assessmentId) {
    const assessment = await db.physicalAssessment.findUnique({
      where: { id: input.assessmentId },
      select: { id: true, studentId: true, trainerId: true },
    });
    if (
      !assessment ||
      assessment.studentId !== input.studentId ||
      assessment.trainerId !== trainerId
    ) {
      throw new HttpError(
        403,
        "FORBIDDEN_ASSESSMENT_REFERENCE",
        "Avaliação informada não pertence a este vínculo aluno/personal.",
      );
    }
    validatedAssessmentId = assessment.id;
  }

  const stored = await savePrivatePhotoBuffer({
    studentId: input.studentId,
    buffer: input.buffer,
  });

  const created = await db.progressPhoto.create({
    data: {
      trainerId,
      studentId: input.studentId,
      assessmentId: validatedAssessmentId,
      pose: input.pose,
      takenDate: input.takenDate,
      storageKey: stored.storageKey,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      shareWithTrainer: input.shareWithTrainer ?? true,
      notes: input.notes?.trim() || null,
    },
  });

  await recordAuditLog({
    actorUserId: actor.id,
    trainerId,
    action: "PROGRESS_PHOTO_UPLOADED",
    entityType: "ProgressPhoto",
    entityId: created.id,
    metadata: {
      studentId: input.studentId,
      pose: created.pose,
      shareWithTrainer: created.shareWithTrainer,
    },
  });

  return toPhotoDTO(created, actor.id);
}

export async function listProgressPhotos(
  actor: SessionUser,
  studentId: string,
): Promise<ProgressPhotoDTO[]> {
  if (actor.role === "STUDENT") {
    if (actor.studentId !== studentId) {
      throw new HttpError(403, "FORBIDDEN_STUDENT_RESOURCE", "Acesso negado.");
    }
    const rows = await db.progressPhoto.findMany({
      where: { studentId, deletedAt: null },
      orderBy: [{ takenDate: "desc" }, { createdAt: "desc" }],
    });
    return rows.map((row) => toPhotoDTO(row, actor.id));
  }

  if (actor.role === "TRAINER" && actor.trainerId) {
    await assertTrainerOwnsStudent(actor.trainerId, studentId, actor.id);
    const rows = await db.progressPhoto.findMany({
      where: {
        studentId,
        trainerId: actor.trainerId,
        shareWithTrainer: true,
        deletedAt: null,
      },
      orderBy: [{ takenDate: "desc" }, { createdAt: "desc" }],
    });
    return rows.map((row) => toPhotoDTO(row, actor.id));
  }

  throw new HttpError(403, "FORBIDDEN_ROLE", "Acesso negado.");
}

export async function getAuthorizedPhotoFile(
  actor: SessionUser,
  photoId: string,
  token?: string | null,
): Promise<{ buffer: Buffer; mimeType: string }> {
  const photo = await db.progressPhoto.findUnique({
    where: { id: photoId },
  });
  if (!photo || photo.deletedAt) {
    throw new HttpError(404, "PHOTO_NOT_FOUND", "Foto não encontrada.");
  }

  if (token && !verifyPhotoAccessToken(token, photoId, actor.id)) {
    throw new HttpError(
      403,
      "INVALID_PHOTO_TOKEN",
      "Link temporário inválido ou expirado para este usuário.",
    );
  }

  if (actor.role === "STUDENT") {
    if (actor.studentId !== photo.studentId) {
      throw new HttpError(403, "FORBIDDEN_PHOTO_ACCESS", "Acesso negado à foto.");
    }
  } else if (actor.role === "TRAINER" && actor.trainerId) {
    await assertTrainerOwnsStudent(actor.trainerId, photo.studentId, actor.id);
    if (actor.trainerId !== photo.trainerId || !photo.shareWithTrainer) {
      throw new HttpError(
        403,
        "FORBIDDEN_PHOTO_ACCESS",
        "Foto privada não autorizada para visualização do profissional.",
      );
    }
  } else {
    throw new HttpError(403, "FORBIDDEN_PHOTO_ACCESS", "Acesso negado.");
  }

  const buffer = await readPrivatePhotoBuffer(photo.storageKey);
  return { buffer, mimeType: photo.mimeType };
}

export async function updatePhotoSharing(
  studentId: string,
  photoId: string,
  shareWithTrainer: boolean,
  actorUserId?: string,
): Promise<ProgressPhotoDTO> {
  const existing = await db.progressPhoto.findUnique({
    where: { id: photoId },
  });
  if (!existing || existing.deletedAt) {
    throw new HttpError(404, "PHOTO_NOT_FOUND", "Foto não encontrada.");
  }
  if (existing.studentId !== studentId) {
    throw new HttpError(403, "FORBIDDEN_PHOTO_ACCESS", "Acesso negado.");
  }

  const updated = await db.progressPhoto.update({
    where: { id: photoId },
    data: { shareWithTrainer },
  });

  await recordAuditLog({
    actorUserId: actorUserId ?? null,
    trainerId: existing.trainerId,
    action: "PROGRESS_PHOTO_SHARING_UPDATED",
    entityType: "ProgressPhoto",
    entityId: updated.id,
    metadata: { shareWithTrainer },
  });

  return toPhotoDTO(updated, actorUserId ?? studentId);
}

export async function deleteProgressPhoto(
  actor: SessionUser,
  photoId: string,
): Promise<{ deletedId: string }> {
  const existing = await db.progressPhoto.findUnique({
    where: { id: photoId },
  });
  if (!existing || existing.deletedAt) {
    throw new HttpError(404, "PHOTO_NOT_FOUND", "Foto não encontrada.");
  }

  if (actor.role === "STUDENT") {
    if (actor.studentId !== existing.studentId) {
      throw new HttpError(403, "FORBIDDEN_PHOTO_ACCESS", "Acesso negado.");
    }
  } else if (actor.role === "TRAINER" && actor.trainerId) {
    await assertTrainerOwnsStudent(actor.trainerId, existing.studentId, actor.id);
    if (actor.trainerId !== existing.trainerId || !existing.shareWithTrainer) {
      throw new HttpError(
        403,
        "FORBIDDEN_PHOTO_ACCESS",
        "Somente fotos compartilhadas de vínculos ativos podem ser gerenciadas pelo personal.",
      );
    }
  } else {
    throw new HttpError(403, "FORBIDDEN_PHOTO_ACCESS", "Acesso negado.");
  }

  await db.progressPhoto.update({
    where: { id: photoId },
    data: { deletedAt: new Date() },
  });
  await removePrivatePhotoFile(existing.storageKey);

  await recordAuditLog({
    actorUserId: actor.id,
    trainerId: existing.trainerId,
    action: "PROGRESS_PHOTO_DELETED",
    entityType: "ProgressPhoto",
    entityId: existing.id,
  });

  return { deletedId: photoId };
}
