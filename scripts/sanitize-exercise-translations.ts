import "dotenv/config";
import { db } from "../src/lib/db";
import { translateExerciseName } from "../src/modules/exercises/translator";

async function main() {
  const candidates = await db.exercise.findMany({
    where: {
      externalSource: { not: null },
      translationReviewed: false,
    },
    include: {
      primaryMuscle: true,
      equipment: true,
    },
  });

  let updated = 0;

  for (const ex of candidates) {
    const cleanEn = ex.nameEn.replace(/в°/g, "°").replace(/\s+/g, " ").trim();
    const translated = translateExerciseName(
      cleanEn,
      ex.equipment.namePt,
      ex.primaryMuscle.namePt,
    );

    const nextNamePt = translated.namePt.replace(/в°/g, "°").trim();
    const mergedAliases = Array.from(
      new Set([
        ...ex.aliases.map((a) => a.replace(/в°/g, "°")),
        ...translated.aliases,
      ]),
    );

    if (
      cleanEn !== ex.nameEn ||
      nextNamePt !== ex.namePt ||
      mergedAliases.length !== ex.aliases.length
    ) {
      await db.exercise.update({
        where: { id: ex.id },
        data: {
          nameEn: cleanEn,
          namePt: nextNamePt,
          aliases: mergedAliases,
        },
      });
      updated += 1;
    }
  }

  const remainingMojibake = await db.exercise.count({
    where: {
      OR: [
        { namePt: { contains: "в°" } },
        { nameEn: { contains: "в°" } },
      ],
    },
  });

  console.log(
    JSON.stringify(
      {
        checkedUnreviewed: candidates.length,
        updated,
        remainingMojibake,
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
