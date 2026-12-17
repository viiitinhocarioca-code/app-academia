import "dotenv/config";
import { db } from "../src/lib/db";

const APPROVED_PILOT_EXERCISE_IDS = [
  "cmxo57ja7000gjgohcv2sp2wc", // Supino Reto com Barra
  "cmxo5u2ct006uigoh3tlrmsuv", // Agachamento Livre com Barra
  "cmxo57jbi000mjgoh2rytxiwu", // Puxada Frontal Aberta na Polia
  "cmxo5u29a0062igohvwjsgzr6", // Rosca Direta com Barra
  "cmxo57jdi0012jgohknvwm80r", // Elevação Lateral com Halteres
];

async function main() {
  let updatedGifs = 0;
  let updatedCovers = 0;

  for (const exerciseId of APPROVED_PILOT_EXERCISE_IDS) {
    const gifRes = await db.exerciseMedia.updateMany({
      where: {
        exerciseId,
        licenseStatus: "ORIGINAL_AI",
        type: "ANIMATION",
        url: { endsWith: "/demo.gif" },
      },
      data: {
        reviewStatus: "APPROVED",
        isDistributable: true,
        isPrimary: true,
        attribution: "Ilustração 3D original ApexFit",
      },
    });
    updatedGifs += gifRes.count;

    const coverRes = await db.exerciseMedia.updateMany({
      where: {
        exerciseId,
        licenseStatus: "ORIGINAL_AI",
        type: "IMAGE",
        url: { endsWith: "/frame-01-inicio.jpg" },
      },
      data: {
        reviewStatus: "APPROVED",
        isDistributable: true,
        isPrimary: false,
        attribution: "Ilustração 3D original ApexFit",
      },
    });
    updatedCovers += coverRes.count;
  }

  // Garante que nenhuma mídia Gym visual bloqueada foi afetada
  const unauthorizedDistributable = await db.exerciseMedia.count({
    where: { licenseStatus: "UNAUTHORIZED", isDistributable: true },
  });

  console.log(
    JSON.stringify(
      {
        approvedExercises: APPROVED_PILOT_EXERCISE_IDS.length,
        updatedGifs,
        updatedCovers,
        unauthorizedDistributable,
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
