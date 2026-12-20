import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";
import type { ProgramDayDraft } from "./service";

type Decision = "SUBMIT" | "PUBLISH" | "REJECT";

export async function reviewProgram(actorUserId: string, programId: string, action: Decision) {
  return db.$transaction(async tx => {
    const actor = await tx.user.findFirst({
      where: { id: actorUserId, isActive: true },
      select: { role: true, trainerProfile: { select: { approvalStatus: true } } },
    });
    const submit = action === "SUBMIT";
    if (!actor || (submit ? actor.trainerProfile?.approvalStatus !== "APPROVED" : actor.role !== "ADMIN"))
      throw new HttpError(403, "FORBIDDEN_REVIEW", "Sem permissão para esta decisão.");
    const source = await tx.trainingProgram.findFirst({
      where: {
        id: programId, isArchived: false,
        ...(submit ? { authorUserId: actorUserId, scope: "PRIVATE", validationStatus: "VALIDATED" }
          : { scope: "OFFICIAL", validationStatus: "PENDING_REVIEW" }),
      },
    });
    if (!source) throw new HttpError(409, "STALE_REVIEW", "Programa indisponível ou já revisado.");
    if (action === "PUBLISH") {
      const consent = await tx.auditLog.findFirst({ where: {
        actorUserId: source.authorUserId, action: "PROGRAM_SUBMIT",
        entityType: "TrainingProgram", entityId: source.id,
      } });
      const author = await tx.trainerProfile.findFirst({
        where: { userId: source.authorUserId, approvalStatus: "APPROVED", user: { isActive: true } },
      });
      if (!consent || !author || source.authorUserId === actorUserId)
        throw new HttpError(403, "MISSING_APPROVAL", "Exige envio por profissional aprovado e revisão administrativa independente.");
    }
    if (action !== "REJECT") {
      const days = source.daysJson as unknown as ProgramDayDraft[];
      if (!source.referencesText?.trim() || !Array.isArray(days) || !days.length ||
        days.some(day => !day.exercises?.length || day.exercises.some(ex => !ex.exerciseId || !ex.sets || !ex.repsRange?.trim())))
        throw new HttpError(400, "INCOMPLETE_PROGRAM", "Confira fichas, exercícios, séries, repetições e fontes.");
      const ids = [...new Set(days.flatMap(day => day.exercises.map(ex => ex.exerciseId!)))];
      if (await tx.exercise.count({ where: { id: { in: ids }, trainerId: null, isActive: true } }) !== ids.length)
        throw new HttpError(400, "INVALID_EXERCISE", "Há exercícios indisponíveis no catálogo oficial.");
    }
    const id = submit ? "official-" + source.id : source.id;
    if (submit) {
      const result = await tx.trainingProgram.createMany({
        data: [{
          ...source, id, scope: "OFFICIAL", validationStatus: "PENDING_REVIEW",
          organizationId: null, isFavoritedBy: [], createdAt: new Date(), updatedAt: new Date(),
          restrictionsJson: source.restrictionsJson ?? undefined, daysJson: source.daysJson!,
        }],
        skipDuplicates: true,
      });
      if (!result.count) throw new HttpError(409, "ALREADY_SUBMITTED", "Versão já enviada. Edite e envie uma nova versão.");
    } else {
      const changed = await tx.trainingProgram.updateMany({
        where: { id, validationStatus: "PENDING_REVIEW", isArchived: false },
        data: { validationStatus: action === "PUBLISH" ? "VALIDATED" : "REJECTED", isArchived: action === "REJECT" },
      });
      if (!changed.count) throw new HttpError(409, "STALE_REVIEW", "Este programa já foi revisado.");
    }
    await tx.auditLog.create({ data: {
      actorUserId, action: "PROGRAM_" + action, entityType: "TrainingProgram", entityId: id,
      metadata: { version: source.version, author: source.authorUserId, sourceId: programId },
    } });
    return { id };
  });
}