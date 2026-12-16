import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

interface GifJob {
  exerciseId: string;
  namePt: string;
  framePaths: string[];
  delaysMs: number[];
  outPath: string;
}

const FRAME_SIZE = 640;

const JOBS: GifJob[] = [
  {
    exerciseId: "cmxo57jdi0012jgohknvwm80r",
    namePt: "Elevação Lateral com Halteres",
    framePaths: [
      "public/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-01-inicio.jpg",
      "public/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-02-intermediario.jpg",
      "public/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-03-final.jpg",
      "public/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-02-intermediario.jpg",
    ],
    delaysMs: [650, 360, 750, 460],
    outPath: "public/media/exercises/cmxo57jdi0012jgohknvwm80r/demo.gif",
  },
  {
    exerciseId: "cmxo5u29a0062igohvwjsgzr6",
    namePt: "Rosca Direta com Barra",
    framePaths: [
      "public/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-01-inicio.jpg",
      "public/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-02-intermediario.jpg",
      "public/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-03-final.jpg",
      "public/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-02-intermediario.jpg",
    ],
    delaysMs: [650, 360, 750, 460],
    outPath: "public/media/exercises/cmxo5u29a0062igohvwjsgzr6/demo.gif",
  },
];

async function buildGif(job: GifJob) {
  const rootDir = process.cwd();
  const resizedBuffers: Buffer[] = [];

  for (const relPath of job.framePaths) {
    const abs = path.join(rootDir, relPath);
    if (!fs.existsSync(abs)) {
      throw new Error(`Frame ausente: ${abs}`);
    }
    const buf = await sharp(abs)
      .resize(FRAME_SIZE, FRAME_SIZE, { fit: "cover" })
      .png()
      .toBuffer();
    resizedBuffers.push(buf);
  }

  const outAbs = path.join(rootDir, job.outPath);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });

  await sharp(resizedBuffers, { join: { animated: true } })
    .gif({
      loop: 0,
      delay: job.delaysMs,
      colours: 128,
      effort: 7,
      dither: 0.4,
    })
    .toFile(outAbs);

  const meta = await sharp(outAbs, { animated: true }).metadata();
  const stat = fs.statSync(outAbs);

  if (
    meta.format !== "gif" ||
    meta.pages !== job.framePaths.length ||
    meta.width !== FRAME_SIZE ||
    meta.pageHeight !== FRAME_SIZE ||
    meta.loop !== 0
  ) {
    throw new Error(
      `Metadados GIF inválidos para ${job.outPath}: ${JSON.stringify(meta)}`,
    );
  }

  return {
    exerciseId: job.exerciseId,
    namePt: job.namePt,
    outPath: job.outPath,
    format: meta.format,
    pages: meta.pages,
    width: meta.width,
    pageHeight: meta.pageHeight,
    loop: meta.loop,
    delay: meta.delay,
    sizeBytes: stat.size,
  };
}

async function main() {
  const results = [];
  for (const job of JOBS) {
    results.push(await buildGif(job));
  }
  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
