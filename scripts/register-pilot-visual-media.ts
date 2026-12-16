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
  type?: "IMAGE" | "ANIMATION";
  mimeType?: string;
  format?: string;
  sizePx?: number;
  sourceName?: string;
}

/**
 * Política leve aprovada pelo projeto:
 * no máximo 1 imagem estática de capa (frame-01-inicio.jpg) + 1 GIF animado (demo.gif) por exercício.
 */
const PILOT_ASSETS: PilotAssetSpec[] = [
  // 1. Supino Reto com Barra (aguardando F3 para gerar demo.gif)
  {
    exerciseId: "cmxo57ja7000gjgohcv2sp2wc",
    exerciseNamePt: "Supino Reto com Barra",
    url: "/media/exercises/cmxo57ja7000gjgohcv2sp2wc/frame-01-inicio.jpg",
    relativePath: "public/media/exercises/cmxo57ja7000gjgohcv2sp2wc/frame-01-inicio.jpg",
    referenceUrls: [
      "https://www.youtube.com/watch?v=4Y2ZdHCOXok",
      "https://www.youtube.com/watch?v=fG_03xSzT2s",
    ],
    promptUsed:
      "3/4 side-front anatomical 3D render matching canonical matte gray figure; flat horizontal bench + integrated barbell rack + straight matte barbell with blank plates; supine posture with retracted scapulae, natural lumbar arch, flat feet on floor; closed pronated grip slightly wider than shoulders, neutral wrists stacked over vertical forearms above shoulder line; only pectoralis major highlighted in crimson red; seamless #FFFFFF background, zero text/logos.",
  },

  // 2. Agachamento Livre com Barra (aguardando F2/F3 para gerar demo.gif)
  {
    exerciseId: "cmxo5u2ct006uigoh3tlrmsuv",
    exerciseNamePt: "Agachamento Livre com Barra",
    url: "/media/exercises/cmxo5u2ct006uigoh3tlrmsuv/frame-01-inicio.jpg",
    relativePath: "public/media/exercises/cmxo5u2ct006uigoh3tlrmsuv/frame-01-inicio.jpg",
    referenceUrls: [
      "https://www.youtube.com/watch?v=bEv6CCg2BC8",
      "https://www.youtube.com/watch?v=4L5nBs8Eq7g",
    ],
    promptUsed:
      "3/4 front-side full-body studio render matching canonical matte gray figure; standing upright feet shoulder-width apart toes ~20 deg out, heels flat; high-bar Olympic barbell with blank matte dark-gray plates across upper trapezius, closed pronated grip just outside shoulders, elbows down/slightly back; quadriceps & glutes highlighted in crimson red; seamless #FFFFFF background, zero text/logos.",
  },

  // 3. Puxada Frontal Aberta na Polia (aguardando F2/F3 para gerar demo.gif)
  {
    exerciseId: "cmxo57jbi000mjgoh2rytxiwu",
    exerciseNamePt: "Puxada Frontal Aberta na Polia",
    url: "/media/exercises/cmxo57jbi000mjgoh2rytxiwu/frame-01-inicio.jpg",
    relativePath: "public/media/exercises/cmxo57jbi000mjgoh2rytxiwu/frame-01-inicio.jpg",
    referenceUrls: [
      "https://www.youtube.com/watch?v=CAwf7n6Luuc",
      "https://www.youtube.com/watch?v=Hu3TbPgEGDo",
    ],
    promptUsed:
      "3/4 rear-side studio render matching canonical matte gray figure seated at commercial neutral dark-gray lat pulldown machine (vertical cable tower, weight stack, thigh restraint roller pads, wide angled lat bar); thighs locked under pads, feet flat, ~15 deg backward lean, arms fully extended overhead in wide pronated grip (~1.5x shoulder width); bilateral latissimus dorsi highlighted in crimson red; seamless #FFFFFF background.",
  },

  // 4. Rosca Direta com Barra (1 capa estática + 1 GIF animado)
  {
    exerciseId: "cmxo5u29a0062igohvwjsgzr6",
    exerciseNamePt: "Rosca Direta com Barra",
    url: "/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-01-inicio.jpg",
    relativePath: "public/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-01-inicio.jpg",
    referenceUrls: [
      "https://www.youtube.com/watch?v=LY1V6UbRHFM",
      "https://www.youtube.com/watch?v=Q8TqfD8E7BU",
    ],
    promptUsed:
      "3/4 front-side full-body studio render matching canonical matte gray figure; standing upright feet shoulder-width apart; arms straight down holding straight barbell in front of thighs with shoulder-width supinated grip, neutral wrists, upper arms pinned at sides; only biceps brachii highlighted in crimson red; seamless #FFFFFF background.",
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
    sourceName: "Gemini Nano Banana + Sharp GIF89a (ApexFit Piloto)",
    referenceUrls: [
      "https://www.youtube.com/watch?v=LY1V6UbRHFM",
      "https://www.youtube.com/watch?v=Q8TqfD8E7BU",
    ],
    promptUsed:
      "Animated preview loop GIF89a (640x640, loop=0, delays 650/360/750/460 ms) sequenced from Nano Banana keyframes F1->F2->F3->F2 (F2/F3 refinement queued post-quota reset).",
  },

  // 5. Elevação Lateral com Halteres (1 capa estática + 1 GIF animado)
  {
    exerciseId: "cmxo57jdi0012jgohknvwm80r",
    exerciseNamePt: "Elevação Lateral com Halteres",
    url: "/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-01-inicio.jpg",
    relativePath: "public/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-01-inicio.jpg",
    referenceUrls: [
      "https://www.youtube.com/watch?v=3VcKaXpzqRo",
      "https://www.youtube.com/watch?v=ORparUDksUk",
    ],
    promptUsed:
      "Front-3/4 full-body studio render matching canonical matte gray figure; standing upright feet shoulder-width apart, shoulders depressed; arms hanging at outer thighs with slight ~15 deg elbow bend holding unbranded matte hex dumbbells in neutral grip; only lateral deltoid caps highlighted in crimson red; seamless #FFFFFF background.",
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
      "Animated loop GIF89a (640x640, loop=0, delays 650/360/750/460 ms) sequenced cleanly from approved Nano Banana keyframes F1->F2->F3->F2 without interpolation ghosting.",
  },
];

async function main() {
  const rootDir = process.cwd();
  const validUrls = new Set(PILOT_ASSETS.map((a) => a.url));

  // Remove registros intermediários de keyframes removidos em public/media/exercises/
  const staleMedia = await db.exerciseMedia.findMany({
    where: {
      url: { startsWith: "/media/exercises/" },
    },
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
  let skipped = 0;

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
      skipped += 1;
      continue;
    }

    await db.exerciseMedia.create({
      data: {
        exerciseId: item.exerciseId,
        type: item.type ?? "IMAGE",
        url: item.url,
        mimeType: item.mimeType ?? "image/jpeg",
        format: item.format ?? "jpg",
        fileSizeBytes: stat.size,
        width: item.sizePx ?? 800,
        height: item.sizePx ?? 800,
        sourceName: item.sourceName ?? "Gemini Nano Banana (ApexFit Piloto)",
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
      { totalProcessed: PILOT_ASSETS.length, created, skipped, pruned },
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
