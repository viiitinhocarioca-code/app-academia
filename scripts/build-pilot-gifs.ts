import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

interface GifJob {
  exerciseId: string;
  namePt: string;
  sourceFiles: [string, string, string]; // [F1 inicio, F2 intermediario, F3 final]
  delaysMs: [number, number, number, number];
}

const COVER_SIZE = 800;
const GIF_SIZE = 640;

const DEFAULT_SOURCE_DIR =
  process.env.PILOT_SOURCE_DIR ??
  "C:\\Users\\vitor\\.gemini\\antigravity\\brain\\d9f0f667-3696-4c5d-9266-59f62ab0b767";

const JOBS: GifJob[] = [
  {
    exerciseId: "cmxo57ja7000gjgohcv2sp2wc",
    namePt: "Supino Reto com Barra",
    sourceFiles: [
      "pilot_bench_f1_v2_inicio_1797461611778.jpg",
      "pilot_bench_f2_v2_intermediario_1797461749162.jpg",
      "pilot_bench_f3_v2_final_1797461735425.jpg",
    ],
    delaysMs: [650, 360, 750, 460],
  },
  {
    exerciseId: "cmxo5u2ct006uigoh3tlrmsuv",
    namePt: "Agachamento Livre com Barra",
    sourceFiles: [
      "pilot_squat_f1_v2_inicio_1797461606161.jpg",
      "pilot_squat_f2_v4_intermediario_1797462404224.jpg",
      "pilot_squat_f3_v2_final_1797461755018.jpg",
    ],
    delaysMs: [650, 360, 750, 460],
  },
  {
    exerciseId: "cmxo57jbi000mjgoh2rytxiwu",
    namePt: "Puxada Frontal Aberta na Polia",
    sourceFiles: [
      "pilot_latpulldown_f1_inicio_1797383617272.jpg",
      "pilot_latpulldown_f2_intermediario_1797461609653.jpg",
      "pilot_latpulldown_f3_final_1797461616580.jpg",
    ],
    delaysMs: [650, 360, 750, 460],
  },
  {
    exerciseId: "cmxo5u29a0062igohvwjsgzr6",
    namePt: "Rosca Direta com Barra",
    sourceFiles: [
      "pilot_curl_f1_inicio_1797383568199.jpg",
      "pilot_curl_f2_v2_intermediario_1797461602882.jpg",
      "pilot_curl_f3_v2_final_1797461604730.jpg",
    ],
    delaysMs: [650, 360, 750, 460],
  },
  {
    exerciseId: "cmxo57jdi0012jgohknvwm80r",
    namePt: "Elevação Lateral com Halteres",
    sourceFiles: [
      "pilot_latraise_f1_inicio_1797383567762.jpg",
      "pilot_latraise_f2_intermediario_1797383626661.jpg",
      "pilot_latraise_f3_final_1797383626625.jpg",
    ],
    delaysMs: [650, 360, 750, 460],
  },
];

async function buildExerciseLightweightAssets(job: GifJob, sourceDir: string) {
  const outDir = path.join(
    process.cwd(),
    "public",
    "media",
    "exercises",
    job.exerciseId,
  );
  fs.mkdirSync(outDir, { recursive: true });

  const resolvedSources = job.sourceFiles.map((file) => {
    const abs = path.isAbsolute(file) ? file : path.join(sourceDir, file);
    if (!fs.existsSync(abs)) {
      throw new Error(`Frame fonte ausente: ${abs}`);
    }
    return abs;
  });

  // 1. Capa estática leve (800x800)
  const coverOut = path.join(outDir, "frame-01-inicio.jpg");
  await sharp(resolvedSources[0])
    .resize(COVER_SIZE, COVER_SIZE, { fit: "cover" })
    .jpeg({ quality: 85, mozjpeg: true })
    .toFile(coverOut);

  // 2. GIF89a em loop contínuo (F1 -> F2 -> F3 -> F2) mantendo os quadros intermediários fora de public/
  const sequence = [
    resolvedSources[0],
    resolvedSources[1],
    resolvedSources[2],
    resolvedSources[1],
  ];
  const resizedBuffers: Buffer[] = [];
  for (const abs of sequence) {
    const buf = await sharp(abs)
      .resize(GIF_SIZE, GIF_SIZE, { fit: "cover" })
      .png()
      .toBuffer();
    resizedBuffers.push(buf);
  }

  const gifOut = path.join(outDir, "demo.gif");
  await sharp(resizedBuffers, { join: { animated: true } })
    .gif({
      loop: 0,
      delay: job.delaysMs,
      colours: 128,
      effort: 7,
      dither: 0.4,
    })
    .toFile(gifOut);

  const meta = await sharp(gifOut, { animated: true }).metadata();
  if (
    meta.format !== "gif" ||
    meta.pages !== 4 ||
    meta.width !== GIF_SIZE ||
    meta.pageHeight !== GIF_SIZE ||
    meta.loop !== 0
  ) {
    throw new Error(`Metadados GIF inválidos: ${JSON.stringify(meta)}`);
  }

  return {
    exerciseId: job.exerciseId,
    namePt: job.namePt,
    coverBytes: fs.statSync(coverOut).size,
    gifBytes: fs.statSync(gifOut).size,
    totalBytes: fs.statSync(coverOut).size + fs.statSync(gifOut).size,
  };
}

async function main() {
  const results = [];
  for (const job of JOBS) {
    results.push(await buildExerciseLightweightAssets(job, DEFAULT_SOURCE_DIR));
  }
  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
