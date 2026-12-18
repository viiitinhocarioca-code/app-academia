import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";

const APPROVED_LOTE02_EXERCISE_IDS = [
  "cmxo57jck000ujgohvyv53rei", // Leg Press 45°
  "cmxo57jcu000wjgohuukdlkyn", // Cadeira Extensora
  "cmxo57jdw0016jgohcxm43on6", // Tríceps Corda na Polia
  "cmxo57jc1000qjgohwck4zhep", // Remada Baixa com Triângulo
  "cmxo57jdb0010jgoh2oed8qsm", // Desenvolvimento com Halteres
];

const PILOT_EQUIVALENTS: Array<{
  targetExerciseId: string;
  targetNamePt: string;
  sourcePilotExerciseId: string;
  referenceUrls: string[];
  promptSummary: string;
}> = [
  {
    targetExerciseId: "cmxo57jca000sjgoh36cs1vq0",
    targetNamePt: "Agachamento Livre com Barra",
    sourcePilotExerciseId: "cmxo5u2ct006uigoh3tlrmsuv",
    referenceUrls: [
      "https://www.youtube.com/watch?v=bEv6CCg2BC8",
      "https://www.youtube.com/watch?v=4L5nBs8Eq7g",
    ],
    promptSummary:
      "Equivalente base vinculado ao ativo 3D original aprovado do Piloto (Agachamento Livre com Barra).",
  },
  {
    targetExerciseId: "cmxo57jdp0014jgohud2bonxh",
    targetNamePt: "Rosca Direta com Barra",
    sourcePilotExerciseId: "cmxo5u29a0062igohvwjsgzr6",
    referenceUrls: [
      "https://www.youtube.com/watch?v=LY1V6UbRHFM",
      "https://www.youtube.com/watch?v=Q8TqfD8E7BU",
    ],
    promptSummary:
      "Equivalente base vinculado ao ativo 3D original aprovado do Piloto (Rosca Direta com Barra).",
  },
];

async function upsertApprovedEquivalentMedia(params: {
  exerciseId: string;
  url: string;
  relativePath: string;
  type: "IMAGE" | "ANIMATION";
  mimeType: string;
  format: string;
  sizePx: number;
  isPrimary: boolean;
  promptUsed: string;
  referenceUrls: string[];
}) {
  const absPath = path.join(process.cwd(), params.relativePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Arquivo de mídia equivalente não encontrado: ${absPath}`);
  }
  const stat = fs.statSync(absPath);

  const existing = await db.exerciseMedia.findFirst({
    where: { exerciseId: params.exerciseId, url: params.url },
  });

  if (existing) {
    await db.exerciseMedia.update({
      where: { id: existing.id },
      data: {
        fileSizeBytes: stat.size,
        width: params.sizePx,
        height: params.sizePx,
        reviewStatus: "APPROVED",
        isDistributable: true,
        isPrimary: params.isPrimary,
        licenseStatus: "ORIGINAL_AI",
        attribution: "Ilustração 3D original ApexFit",
        promptUsed: params.promptUsed,
        referenceUrls: params.referenceUrls,
      },
    });
    return;
  }

  await db.exerciseMedia.create({
    data: {
      exerciseId: params.exerciseId,
      type: params.type,
      url: params.url,
      mimeType: params.mimeType,
      format: params.format,
      fileSizeBytes: stat.size,
      width: params.sizePx,
      height: params.sizePx,
      sourceName: "Gemini Nano Banana + Sharp GIF89a (ApexFit Piloto Equivalente)",
      sourceLicense: "Original - Uso Exclusivo ApexFit",
      attribution: "Ilustração 3D original ApexFit",
      licenseStatus: "ORIGINAL_AI",
      reviewStatus: "APPROVED",
      isDistributable: true,
      isPrimary: params.isPrimary,
      promptUsed: params.promptUsed,
      referenceUrls: params.referenceUrls,
    },
  });
}

async function main() {
  let updatedGifs = 0;
  let updatedCovers = 0;

  for (const exerciseId of APPROVED_LOTE02_EXERCISE_IDS) {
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

  for (const eq of PILOT_EQUIVALENTS) {
    await upsertApprovedEquivalentMedia({
      exerciseId: eq.targetExerciseId,
      url: `/media/exercises/${eq.sourcePilotExerciseId}/demo.gif`,
      relativePath: `public/media/exercises/${eq.sourcePilotExerciseId}/demo.gif`,
      type: "ANIMATION",
      mimeType: "image/gif",
      format: "gif",
      sizePx: 640,
      isPrimary: true,
      promptUsed: eq.promptSummary,
      referenceUrls: eq.referenceUrls,
    });

    await upsertApprovedEquivalentMedia({
      exerciseId: eq.targetExerciseId,
      url: `/media/exercises/${eq.sourcePilotExerciseId}/frame-01-inicio.jpg`,
      relativePath: `public/media/exercises/${eq.sourcePilotExerciseId}/frame-01-inicio.jpg`,
      type: "IMAGE",
      mimeType: "image/jpeg",
      format: "jpg",
      sizePx: 800,
      isPrimary: false,
      promptUsed: eq.promptSummary,
      referenceUrls: eq.referenceUrls,
    });
  }

  const totalApprovedExercises = await db.exercise.count({
    where: {
      media: { some: { reviewStatus: "APPROVED", isDistributable: true } },
    },
  });

  const unauthorizedDistributable = await db.exerciseMedia.count({
    where: { licenseStatus: "UNAUTHORIZED", isDistributable: true },
  });

  console.log(
    JSON.stringify(
      {
        approvedLote02: APPROVED_LOTE02_EXERCISE_IDS.length,
        updatedGifs,
        updatedCovers,
        linkedBaseEquivalents: PILOT_EQUIVALENTS.length,
        totalApprovedExercises,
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
