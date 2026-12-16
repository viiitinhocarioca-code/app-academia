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

const PILOT_ASSETS: PilotAssetSpec[] = [
  // 1. Supino Reto com Barra (Frames 1 e 2)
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
  {
    exerciseId: "cmxo57ja7000gjgohcv2sp2wc",
    exerciseNamePt: "Supino Reto com Barra",
    url: "/media/exercises/cmxo57ja7000gjgohcv2sp2wc/frame-02-intermediario.jpg",
    relativePath:
      "public/media/exercises/cmxo57ja7000gjgohcv2sp2wc/frame-02-intermediario.jpg",
    referenceUrls: [
      "https://www.youtube.com/watch?v=4Y2ZdHCOXok",
      "https://www.youtube.com/watch?v=fG_03xSzT2s",
    ],
    promptUsed:
      "Continuity edit from bench frame 1: exact same camera, bench, rack, barbell and character; barbell lowered halfway toward mid/lower sternum along slight J-curve; elbows tucked ~45-60 deg to torso (never 90 deg flared), forearms vertical directly under neutral wrists; pectoralis major highlighted in crimson red.",
  },

  // 2. Agachamento Livre com Barra (Frame 1)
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

  // 3. Puxada Frontal Aberta na Polia (Frame 1)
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

  // 4. Rosca Direta com Barra (Completo: Frames 1, 2 e 3)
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
    url: "/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-02-intermediario.jpg",
    relativePath:
      "public/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-02-intermediario.jpg",
    referenceUrls: [
      "https://www.youtube.com/watch?v=LY1V6UbRHFM",
      "https://www.youtube.com/watch?v=Q8TqfD8E7BU",
    ],
    promptUsed:
      "Continuity edit from curl frame 1: identical framing, character, shorts, sneakers and barbell; elbows flexed to 90 deg with forearms horizontal holding barbell in front of abdomen; humeri locked vertically against torso sides, upright spine, biceps brachii highlighted in crimson red.",
  },
  {
    exerciseId: "cmxo5u29a0062igohvwjsgzr6",
    exerciseNamePt: "Rosca Direta com Barra",
    url: "/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-03-final.jpg",
    relativePath: "public/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-03-final.jpg",
    referenceUrls: [
      "https://www.youtube.com/watch?v=LY1V6UbRHFM",
      "https://www.youtube.com/watch?v=Q8TqfD8E7BU",
    ],
    promptUsed:
      "Continuity edit from curl frame 1: identical framing, character and barbell; elbows fully flexed bringing barbell cleanly up to upper-chest / front deltoid height in supinated neutral-wrist grip; upright torso unchanged, biceps brachii contracted in crimson red.",
  },

  // 5. Elevação Lateral com Halteres (Completo: Frames 1, 2 e 3)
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
    url: "/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-02-intermediario.jpg",
    relativePath:
      "public/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-02-intermediario.jpg",
    referenceUrls: [
      "https://www.youtube.com/watch?v=3VcKaXpzqRo",
      "https://www.youtube.com/watch?v=ORparUDksUk",
    ],
    promptUsed:
      "Continuity edit from lateral raise frame 1: identical character, framing, shorts, sneakers and dumbbells; arms abducted ~45 deg in slight scapular plane (~20 deg forward), maintaining fixed ~15 deg elbow bend, neutral wrists, depressed shoulders (no trap shrugging); crimson lateral deltoids.",
  },
  {
    exerciseId: "cmxo57jdi0012jgohknvwm80r",
    exerciseNamePt: "Elevação Lateral com Halteres",
    url: "/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-03-final.jpg",
    relativePath: "public/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-03-final.jpg",
    referenceUrls: [
      "https://www.youtube.com/watch?v=3VcKaXpzqRo",
      "https://www.youtube.com/watch?v=ORparUDksUk",
    ],
    promptUsed:
      "Continuity edit from lateral raise frame 1: identical character, zoom, lighting and hex dumbbells; both arms raised symmetrically to horizontal shoulder height (90 deg abduction T-silhouette in slight scapular plane) inside frame margins, ~15 deg elbow bend, palms downward, shoulders depressed (no shrugging); crimson lateral deltoids.",
  },
  // Animações GIF89a em loop montadas a partir dos 3 keyframes (F1 -> F2 -> F3 -> F2)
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
];

async function main() {
  const rootDir = process.cwd();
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
    JSON.stringify({ totalProcessed: PILOT_ASSETS.length, created, skipped }, null, 2),
  );
  await db.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
