import "dotenv/config";
import { db } from "../src/lib/db";
import { classifyExerciseBiomechanics } from "../src/modules/biomechanics/classifier";

/**
 * Script idempotente e não destrutivo de migração biomecânica da biblioteca existente.
 * Preserva IDs, imagens, GIFs, históricos, vínculos com fichas e cargas registradas.
 */
async function main() {
  const exercises = await db.exercise.findMany({
    where: { isActive: true, isCustom: false },
    orderBy: [{exerciseSessions:{_count:"desc"}},{id:"asc"}],
    include: {
      equipment: { select: { slug: true, namePt: true } },
    },
  });

  let classified = 0;
  let unclassified = 0;
  let skippedValidated = 0;

  for (const ex of exercises) {
    if (ex.classificationStatus === "VALIDATED") {
      skippedValidated++;
      continue;
    }

    const result = classifyExerciseBiomechanics({
      namePt: ex.namePt,
      nameEn: ex.nameEn,
      bodyPart: ex.bodyPart,
      targetMuscle: ex.targetMuscle,
      equipmentSlug: ex.equipment?.slug ?? null,
      equipmentName: ex.equipment?.namePt ?? null,
    });

    await db.exercise.updateMany({
      where: { id: ex.id, updatedAt:ex.updatedAt, classificationStatus:{not:"VALIDATED"} },
      data: {
        muscleRegion: result.confident ? result.muscleRegion : null,
        movementPattern: result.confident ? result.movementPattern : null,
        jointsInvolved: result.jointsInvolved,
        executionAngle: result.confident ? result.executionAngle : null,
        gripType: result.gripType,
        executionModality: result.executionModality,
        laterality: result.laterality,
        resistanceType: result.resistanceType,
        stabilityProfile: result.stabilityProfile,
        technicalReferences: [result.technicalReference],
        classificationStatus: result.confident
          ? "AUTO_CLASSIFIED_PENDING_REVIEW"
          : "UNCLASSIFIED",
      },
    });

    if (result.confident) classified++;
    else unclassified++;
  }

  console.log(
    JSON.stringify({
      total: exercises.length,
      autoClassifiedPendingReview: classified,
      unclassified,
      skippedAlreadyValidated: skippedValidated,
    }),
  );
  await db.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
