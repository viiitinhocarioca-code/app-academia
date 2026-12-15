import "dotenv/config";
import { db } from "../src/lib/db";

async function main() {
  const [totalExercises, customExercises, noMedia, approvedDistributable, mediaCounts] =
    await Promise.all([
      db.exercise.count(),
      db.exercise.count({ where: { trainerId: { not: null } } }),
      db.exercise.count({ where: { media: { none: {} } } }),
      db.exercise.count({
        where: {
          media: {
            some: {
              isDistributable: true,
              reviewStatus: "APPROVED",
            },
          },
        },
      }),
      db.exerciseMedia.groupBy({
        by: ["licenseStatus", "reviewStatus", "isDistributable", "type"],
        _count: { _all: true },
      }),
    ]);

  // Busca 5 exercícios clássicos de academia em grupos musculares distintos para o piloto
  const pilotQueries = [
    "barbell bench press",
    "barbell full squat",
    "lat pulldown",
    "barbell curl",
    "dumbbell lateral raise",
  ];

  const selectedPilots: Array<{
    id: string;
    externalId: string | null;
    namePt: string;
    nameEn: string;
    muscle: string;
    equipment: string;
  }> = [];

  for (const term of pilotQueries) {
    const match = await db.exercise.findFirst({
      where: {
        trainerId: null,
        nameEn: { contains: term, mode: "insensitive" },
        media: {
          none: {
            isDistributable: true,
            reviewStatus: "APPROVED",
          },
        },
        id: { notIn: selectedPilots.map((p) => p.id) },
      },
      orderBy: { nameEn: "asc" },
      include: { primaryMuscle: true, equipment: true },
    });
    if (match) {
      selectedPilots.push({
        id: match.id,
        externalId: match.externalId,
        namePt: match.namePt,
        nameEn: match.nameEn,
        muscle: match.primaryMuscle.namePt,
        equipment: match.equipment.namePt,
      });
    }
  }

  if (selectedPilots.length < 5) {
    const fallback = await db.exercise.findMany({
      where: {
        trainerId: null,
        id: { notIn: selectedPilots.map((p) => p.id) },
        media: {
          none: {
            isDistributable: true,
            reviewStatus: "APPROVED",
          },
        },
      },
      take: 5 - selectedPilots.length,
      orderBy: { namePt: "asc" },
      include: { primaryMuscle: true, equipment: true },
    });
    for (const ex of fallback) {
      selectedPilots.push({
        id: ex.id,
        externalId: ex.externalId,
        namePt: ex.namePt,
        nameEn: ex.nameEn,
        muscle: ex.primaryMuscle.namePt,
        equipment: ex.equipment.namePt,
      });
    }
  }

  console.log(
    JSON.stringify(
      {
        totalExercises,
        globalExercises: totalExercises - customExercises,
        customExercises,
        noMedia,
        approvedDistributable,
        needingComplement: totalExercises - approvedDistributable,
        mediaCounts,
        selectedPilots,
      },
      null,
      2,
    ),
  );

  await db.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
