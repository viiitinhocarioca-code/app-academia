import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";

interface Lote02AssetSpec {
  exerciseId: string;
  exerciseNamePt: string;
  url: string;
  relativePath: string;
  promptUsed: string;
  referenceUrls: string[];
  type: "IMAGE" | "ANIMATION";
  mimeType: string;
  format: string;
  sizePx: number;
  sourceName: string;
}

const LOTE02_APPROVED_IDS = [
  "cmxo57jck000ujgohvyv53rei",
  "cmxo57jdw0016jgohcxm43on6",
];

/**
 * Política leve aprovada pelo projeto:
 * 1 imagem estática de capa (frame-01-inicio.jpg, 800x800) + 1 GIF animado (demo.gif, 640x640) por exercício.
 */
const LOTE02_ASSETS: Lote02AssetSpec[] = [
  // 1. Leg Press 45° (3/3 aprovado na revisão independente)
  {
    exerciseId: "cmxo57jck000ujgohvyv53rei",
    exerciseNamePt: "Leg Press 45°",
    url: "/media/exercises/cmxo57jck000ujgohvyv53rei/frame-01-inicio.jpg",
    relativePath:
      "public/media/exercises/cmxo57jck000ujgohvyv53rei/frame-01-inicio.jpg",
    type: "IMAGE",
    mimeType: "image/jpeg",
    format: "jpg",
    sizePx: 800,
    sourceName: "Gemini Nano Banana (ApexFit Lote 02)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=B6rGDcfyPto",
      "https://www.youtube.com/watch?v=adPY6cd4h58",
    ],
    promptUsed:
      "3/4 elevated side-front anatomical 3D render matching canonical figure; commercial 45-degree plate-loaded leg press with twin polished guide rails, angled backrest/headrest, side grab handles, opaque charcoal shorts, flat feet shoulder-width on mid-lower footplate, knees ~10-15 deg soft bend; crimson red quadriceps; seamless #FFFFFF background.",
  },
  {
    exerciseId: "cmxo57jck000ujgohvyv53rei",
    exerciseNamePt: "Leg Press 45°",
    url: "/media/exercises/cmxo57jck000ujgohvyv53rei/demo.gif",
    relativePath:
      "public/media/exercises/cmxo57jck000ujgohvyv53rei/demo.gif",
    type: "ANIMATION",
    mimeType: "image/gif",
    format: "gif",
    sizePx: 640,
    sourceName: "Gemini Nano Banana + Sharp GIF89a (ApexFit Lote 02)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=B6rGDcfyPto",
      "https://www.youtube.com/watch?v=adPY6cd4h58",
    ],
    promptUsed:
      "Animated loop GIF89a (640x640, loop=0, delays 650/360/750/460 ms) sequenced cleanly from approved 45-degree leg press keyframes F1->F2->F3->F2 with fixed camera, anchored lower back, and flat heels.",
  },

  // 2. Tríceps Corda na Polia (3/3 aprovado na revisão independente)
  {
    exerciseId: "cmxo57jdw0016jgohcxm43on6",
    exerciseNamePt: "Tríceps Corda na Polia",
    url: "/media/exercises/cmxo57jdw0016jgohcxm43on6/frame-01-inicio.jpg",
    relativePath:
      "public/media/exercises/cmxo57jdw0016jgohcxm43on6/frame-01-inicio.jpg",
    type: "IMAGE",
    mimeType: "image/jpeg",
    format: "jpg",
    sizePx: 800,
    sourceName: "Gemini Nano Banana (ApexFit Lote 02)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=_w-HpW70nSQ",
      "https://www.youtube.com/watch?v=btj6dDfAQ2w",
    ],
    promptUsed:
      "3/4 rear-side anatomical 3D render matching canonical figure facing matte dark-gray high-pulley cable tower; ~12-15 deg forward torso hinge, upper arms pinned vertically at sides, ~95 deg flexed elbows holding black double braided rope with neutral grip, crimson red triceps brachii; seamless #FFFFFF background.",
  },
  {
    exerciseId: "cmxo57jdw0016jgohcxm43on6",
    exerciseNamePt: "Tríceps Corda na Polia",
    url: "/media/exercises/cmxo57jdw0016jgohcxm43on6/demo.gif",
    relativePath:
      "public/media/exercises/cmxo57jdw0016jgohcxm43on6/demo.gif",
    type: "ANIMATION",
    mimeType: "image/gif",
    format: "gif",
    sizePx: 640,
    sourceName: "Gemini Nano Banana + Sharp GIF89a (ApexFit Lote 02)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=_w-HpW70nSQ",
      "https://www.youtube.com/watch?v=btj6dDfAQ2w",
    ],
    promptUsed:
      "Animated loop GIF89a (640x640, loop=0, delays 650/360/750/460 ms) sequenced cleanly from approved cable triceps rope pushdown keyframes F1->F2->F3->F2 with fixed upper arms, lateral rope split at bottom, and rising weight stack.",
  },
];

async function main() {
  const rootDir = process.cwd();
  const validUrls = new Set(LOTE02_ASSETS.map((a) => a.url));

  // Limpeza restrita exclusivamente aos IDs aprovados do Lote 02 (preserva integralmente o Piloto e demais registros).
  const staleLote02 = await db.exerciseMedia.findMany({
    where: {
      exerciseId: { in: LOTE02_APPROVED_IDS },
      url: { startsWith: "/media/exercises/" },
    },
    select: { id: true, url: true },
  });
  const staleIds = staleLote02
    .filter((m) => !validUrls.has(m.url))
    .map((m) => m.id);

  let pruned = 0;
  if (staleIds.length > 0) {
    const del = await db.exerciseMedia.deleteMany({
      where: { id: { in: staleIds } },
    });
    pruned = del.count;
  }

  let created = 0;
  let updated = 0;

  for (const item of LOTE02_ASSETS) {
    const absPath = path.join(rootDir, item.relativePath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Arquivo de mídia não encontrado em disco: ${absPath}`);
    }
    const stat = fs.statSync(absPath);

    const existing = await db.exerciseMedia.findFirst({
      where: {
        exerciseId: item.exerciseId,
        url: item.url,
      },
    });

    if (existing) {
      await db.exerciseMedia.update({
        where: { id: existing.id },
        data: {
          fileSizeBytes: stat.size,
          width: item.sizePx,
          height: item.sizePx,
          sourceName: item.sourceName,
          promptUsed: item.promptUsed,
          referenceUrls: item.referenceUrls,
        },
      });
      updated += 1;
      continue;
    }

    await db.exerciseMedia.create({
      data: {
        exerciseId: item.exerciseId,
        type: item.type,
        url: item.url,
        mimeType: item.mimeType,
        format: item.format,
        fileSizeBytes: stat.size,
        width: item.sizePx,
        height: item.sizePx,
        sourceName: item.sourceName,
        sourceLicense: "Original - Uso Exclusivo ApexFit",
        attribution:
          "Ilustração anatômica 3D original ApexFit (aguardando revisão técnica)",
        licenseStatus: "ORIGINAL_AI",
        reviewStatus: "PENDING",
        isDistributable: false,
        isPrimary: false,
        promptUsed: item.promptUsed,
        referenceUrls: item.referenceUrls,
      },
    });
    created += 1;
  }

  console.log(
    JSON.stringify(
      { totalProcessed: LOTE02_ASSETS.length, created, updated, pruned },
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
