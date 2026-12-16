import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";

interface PilotAssetSpec {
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

/**
 * Política leve aprovada pelo projeto:
 * 1 imagem estática de capa (frame-01-inicio.jpg, 800x800) + 1 GIF animado (demo.gif, 640x640) por exercício.
 */
const PILOT_ASSETS: PilotAssetSpec[] = [
  // 1. Supino Reto com Barra (v2 completo)
  {
    exerciseId: "cmxo57ja7000gjgohcv2sp2wc",
    exerciseNamePt: "Supino Reto com Barra",
    url: "/media/exercises/cmxo57ja7000gjgohcv2sp2wc/frame-01-inicio.jpg",
    relativePath: "public/media/exercises/cmxo57ja7000gjgohcv2sp2wc/frame-01-inicio.jpg",
    type: "IMAGE",
    mimeType: "image/jpeg",
    format: "jpg",
    sizePx: 800,
    sourceName: "Gemini Nano Banana (ApexFit Piloto v2)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=4Y2ZdHCOXok",
      "https://www.youtube.com/watch?v=fG_03xSzT2s",
    ],
    promptUsed:
      "3/4 side-front anatomical 3D render matching canonical figure; flat bench + symmetrical twin-J-hook rack uprights; wide closed pronated grip (~1.35x shoulder width) above shoulders, feet flat on floor; pectoralis major in crimson red; seamless #FFFFFF background.",
  },
  {
    exerciseId: "cmxo57ja7000gjgohcv2sp2wc",
    exerciseNamePt: "Supino Reto com Barra",
    url: "/media/exercises/cmxo57ja7000gjgohcv2sp2wc/demo.gif",
    relativePath: "public/media/exercises/cmxo57ja7000gjgohcv2sp2wc/demo.gif",
    type: "ANIMATION",
    mimeType: "image/gif",
    format: "gif",
    sizePx: 640,
    sourceName: "Gemini Nano Banana v2 + Sharp GIF89a (ApexFit Piloto)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=4Y2ZdHCOXok",
      "https://www.youtube.com/watch?v=fG_03xSzT2s",
    ],
    promptUsed:
      "Animated loop GIF89a (640x640, loop=0, delays 650/360/750/460 ms) sequenced cleanly from v2 keyframes F1->F2->F3->F2 with wide pronated grip and vertical forearms.",
  },

  // 2. Agachamento Livre com Barra (v2 completo)
  {
    exerciseId: "cmxo5u2ct006uigoh3tlrmsuv",
    exerciseNamePt: "Agachamento Livre com Barra",
    url: "/media/exercises/cmxo5u2ct006uigoh3tlrmsuv/frame-01-inicio.jpg",
    relativePath: "public/media/exercises/cmxo5u2ct006uigoh3tlrmsuv/frame-01-inicio.jpg",
    type: "IMAGE",
    mimeType: "image/jpeg",
    format: "jpg",
    sizePx: 800,
    sourceName: "Gemini Nano Banana (ApexFit Piloto v2)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=bEv6CCg2BC8",
      "https://www.youtube.com/watch?v=4L5nBs8Eq7g",
    ],
    promptUsed:
      "3/4 front-side full-body studio render matching canonical figure; opaque solid charcoal shorts, smooth neutral matte light-gray lower legs/calves; symmetrical shoulder-width stance with ~20 deg toes out, flat heels; high-bar barbell; crimson red quadriceps; #FFFFFF background.",
  },
  {
    exerciseId: "cmxo5u2ct006uigoh3tlrmsuv",
    exerciseNamePt: "Agachamento Livre com Barra",
    url: "/media/exercises/cmxo5u2ct006uigoh3tlrmsuv/demo.gif",
    relativePath: "public/media/exercises/cmxo5u2ct006uigoh3tlrmsuv/demo.gif",
    type: "ANIMATION",
    mimeType: "image/gif",
    format: "gif",
    sizePx: 640,
    sourceName: "Gemini Nano Banana v2 + Sharp GIF89a (ApexFit Piloto)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=bEv6CCg2BC8",
      "https://www.youtube.com/watch?v=4L5nBs8Eq7g",
    ],
    promptUsed:
      "Animated loop GIF89a (640x640, loop=0, delays 650/360/750/460 ms) sequenced cleanly from v2 squat keyframes F1->F2->F3->F2 with flat heels and opaque shorts.",
  },

  // 3. Puxada Frontal Aberta na Polia (completo)
  {
    exerciseId: "cmxo57jbi000mjgoh2rytxiwu",
    exerciseNamePt: "Puxada Frontal Aberta na Polia",
    url: "/media/exercises/cmxo57jbi000mjgoh2rytxiwu/frame-01-inicio.jpg",
    relativePath: "public/media/exercises/cmxo57jbi000mjgoh2rytxiwu/frame-01-inicio.jpg",
    type: "IMAGE",
    mimeType: "image/jpeg",
    format: "jpg",
    sizePx: 800,
    sourceName: "Gemini Nano Banana (ApexFit Piloto)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=CAwf7n6Luuc",
      "https://www.youtube.com/watch?v=Hu3TbPgEGDo",
    ],
    promptUsed:
      "3/4 rear-side studio render matching canonical figure seated at commercial neutral dark-gray lat pulldown machine (vertical cable tower, weight stack, thigh restraint roller pads, wide angled lat bar); bilateral latissimus dorsi in crimson red; #FFFFFF background.",
  },
  {
    exerciseId: "cmxo57jbi000mjgoh2rytxiwu",
    exerciseNamePt: "Puxada Frontal Aberta na Polia",
    url: "/media/exercises/cmxo57jbi000mjgoh2rytxiwu/demo.gif",
    relativePath: "public/media/exercises/cmxo57jbi000mjgoh2rytxiwu/demo.gif",
    type: "ANIMATION",
    mimeType: "image/gif",
    format: "gif",
    sizePx: 640,
    sourceName: "Gemini Nano Banana + Sharp GIF89a (ApexFit Piloto)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=CAwf7n6Luuc",
      "https://www.youtube.com/watch?v=Hu3TbPgEGDo",
    ],
    promptUsed:
      "Animated loop GIF89a (640x640, loop=0, delays 650/360/750/460 ms) sequenced cleanly from lat pulldown keyframes F1->F2->F3->F2 showing synchronized bar pull and rising weight stack.",
  },

  // 4. Rosca Direta com Barra (v2 completo)
  {
    exerciseId: "cmxo5u29a0062igohvwjsgzr6",
    exerciseNamePt: "Rosca Direta com Barra",
    url: "/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-01-inicio.jpg",
    relativePath: "public/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-01-inicio.jpg",
    type: "IMAGE",
    mimeType: "image/jpeg",
    format: "jpg",
    sizePx: 800,
    sourceName: "Gemini Nano Banana (ApexFit Piloto v2)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=LY1V6UbRHFM",
      "https://www.youtube.com/watch?v=Q8TqfD8E7BU",
    ],
    promptUsed:
      "3/4 front-side full-body studio render matching canonical figure; standing upright feet shoulder-width apart; arms straight down holding straight barbell in front of thighs with shoulder-width supinated grip; biceps brachii highlighted in crimson red; #FFFFFF background.",
  },
  {
    exerciseId: "cmxo5u29a0062igohvwjsgzr6",
    exerciseNamePt: "Rosca Direta com Barra",
    url: "/media/exercises/cmxo5u29a0062igohvwjsgzr6/demo.gif",
    relativePath: "public/media/exercises/cmxo5u29a0062igohvwjsgzr6/demo.gif",
    type: "ANIMATION",
    mimeType: "image/gif",
    format: "gif",
    sizePx: 640,
    sourceName: "Gemini Nano Banana v2 + Sharp GIF89a (ApexFit Piloto)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=LY1V6UbRHFM",
      "https://www.youtube.com/watch?v=Q8TqfD8E7BU",
    ],
    promptUsed:
      "Animated loop GIF89a (640x640, loop=0, delays 650/360/750/460 ms) sequenced cleanly from v2 barbell curl keyframes F1->F2->F3->F2 with closed supinated thumbs and level peak contraction.",
  },

  // 5. Elevação Lateral com Halteres (completo)
  {
    exerciseId: "cmxo57jdi0012jgohknvwm80r",
    exerciseNamePt: "Elevação Lateral com Halteres",
    url: "/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-01-inicio.jpg",
    relativePath: "public/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-01-inicio.jpg",
    type: "IMAGE",
    mimeType: "image/jpeg",
    format: "jpg",
    sizePx: 800,
    sourceName: "Gemini Nano Banana (ApexFit Piloto)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=3VcKaXpzqRo",
      "https://www.youtube.com/watch?v=ORparUDksUk",
    ],
    promptUsed:
      "Front-3/4 full-body studio render matching canonical figure; standing upright feet shoulder-width apart, shoulders depressed; arms hanging at outer thighs with slight ~15 deg elbow bend holding unbranded matte hex dumbbells; lateral deltoid caps in crimson red; #FFFFFF background.",
  },
  {
    exerciseId: "cmxo57jdi0012jgohknvwm80r",
    exerciseNamePt: "Elevação Lateral com Halteres",
    url: "/media/exercises/cmxo57jdi0012jgohknvwm80r/demo.gif",
    relativePath: "public/media/exercises/cmxo57jdi0012jgohknvwm80r/demo.gif",
    type: "ANIMATION",
    mimeType: "image/gif",
    format: "gif",
    sizePx: 640,
    sourceName: "Gemini Nano Banana + Sharp GIF89a (ApexFit Piloto)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=3VcKaXpzqRo",
      "https://www.youtube.com/watch?v=ORparUDksUk",
    ],
    promptUsed:
      "Animated loop GIF89a (640x640, loop=0, delays 650/360/750/460 ms) sequenced cleanly from approved lateral raise keyframes F1->F2->F3->F2.",
  },
];

async function main() {
  const rootDir = process.cwd();
  const validUrls = new Set(PILOT_ASSETS.map((a) => a.url));

  const staleMedia = await db.exerciseMedia.findMany({
    where: { url: { startsWith: "/media/exercises/" } },
    select: { id: true, url: true },
  });
  const staleIds = staleMedia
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

  for (const item of PILOT_ASSETS) {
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
      { totalProcessed: PILOT_ASSETS.length, created, updated, pruned },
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
