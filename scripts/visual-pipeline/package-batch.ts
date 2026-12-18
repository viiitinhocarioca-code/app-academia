import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { db } from "../../src/lib/db";
import {
  BATCHES,
  type BatchId,
  type VisualExerciseSpec,
  validateBatchSpec,
} from "./batches";

interface PackageCliOptions {
  batchId: BatchId;
  exerciseSlug?: string;
  sourceDir?: string;
  registerDb: boolean;
}

const COVER_SIZE = 800;
const GIF_SIZE = 640;
const DEFAULT_DELAYS_MS: [number, number, number, number] = [650, 360, 750, 460];
const VALID_BATCH_IDS = new Set<string>(Object.keys(BATCHES));

function parsePackageArgs(argv: string[]): PackageCliOptions {
  let batchArg = "";
  let exerciseSlug: string | undefined;
  let sourceDir: string | undefined;
  let registerDb = false;

  for (const arg of argv) {
    if (arg.startsWith("--batch=")) {
      batchArg = arg.slice("--batch=".length).trim();
    } else if (arg.startsWith("--exercise=")) {
      exerciseSlug = arg.slice("--exercise=".length).trim() || undefined;
    } else if (arg.startsWith("--source-dir=")) {
      sourceDir = arg.slice("--source-dir=".length).trim() || undefined;
    } else if (arg === "--register-db") {
      registerDb = true;
    }
  }

  if (!batchArg || !VALID_BATCH_IDS.has(batchArg)) {
    throw new Error(
      `Parâmetro --batch inválido ou ausente. Valores válidos: ${Array.from(VALID_BATCH_IDS).join(", ")}`,
    );
  }

  return {
    batchId: batchArg as BatchId,
    exerciseSlug,
    sourceDir,
    registerDb,
  };
}

function resolveFrameFile(
  sourceRoot: string,
  exercise: VisualExerciseSpec,
  frameKey: "f1" | "f2" | "f3",
): string {
  const candidates = [
    path.join(sourceRoot, exercise.slug, `${frameKey}.jpg`),
    path.join(sourceRoot, exercise.slug, `${frameKey}.png`),
    path.join(sourceRoot, `${exercise.slug}_${frameKey}.jpg`),
  ];

  const frameSpec = exercise.frames.find((f) => f.key === frameKey);
  if (frameSpec?.existingApprovedFile) {
    candidates.push(frameSpec.existingApprovedFile);
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Quadro ${frameKey} não encontrado para "${exercise.slug}". Caminhos verificados: ${candidates.join(", ")}`,
  );
}

async function buildExerciseAssets(
  exercise: VisualExerciseSpec,
  sourceRoot: string,
) {
  const f1Path = resolveFrameFile(sourceRoot, exercise, "f1");
  const f2Path = resolveFrameFile(sourceRoot, exercise, "f2");
  const f3Path = resolveFrameFile(sourceRoot, exercise, "f3");

  const outDir = path.join(
    process.cwd(),
    "public",
    "media",
    "exercises",
    exercise.exerciseId,
  );
  fs.mkdirSync(outDir, { recursive: true });

  const coverOut = path.join(outDir, "frame-01-inicio.jpg");
  await sharp(f1Path)
    .resize(COVER_SIZE, COVER_SIZE, { fit: "cover" })
    .jpeg({ quality: 85, mozjpeg: true })
    .toFile(coverOut);

  const sequence = [f1Path, f2Path, f3Path, f2Path];
  const frameBuffers: Buffer[] = [];
  for (const abs of sequence) {
    const buf = await sharp(abs)
      .resize(GIF_SIZE, GIF_SIZE, { fit: "cover" })
      .png()
      .toBuffer();
    frameBuffers.push(buf);
  }

  const delays = exercise.delaysMs ?? DEFAULT_DELAYS_MS;
  const gifOut = path.join(outDir, "demo.gif");
  await sharp(frameBuffers, { join: { animated: true } })
    .gif({
      loop: 0,
      delay: delays,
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
    throw new Error(
      `Metadados GIF inválidos para ${exercise.slug}: ${JSON.stringify(meta)}`,
    );
  }

  return {
    exerciseId: exercise.exerciseId,
    slug: exercise.slug,
    namePt: exercise.namePt,
    coverBytes: fs.statSync(coverOut).size,
    gifBytes: fs.statSync(gifOut).size,
    coverUrl: `/media/exercises/${exercise.exerciseId}/frame-01-inicio.jpg`,
    gifUrl: `/media/exercises/${exercise.exerciseId}/demo.gif`,
  };
}

async function upsertMediaRecord(params: {
  exerciseId: string;
  url: string;
  relativePath: string;
  type: "IMAGE" | "ANIMATION";
  mimeType: string;
  format: string;
  sizePx: number;
  sourceName: string;
  promptUsed: string;
  referenceUrls: string[];
}) {
  const absPath = path.join(process.cwd(), params.relativePath);
  const stat = fs.statSync(absPath);

  const existing = await db.exerciseMedia.findFirst({
    where: {
      exerciseId: params.exerciseId,
      url: params.url,
    },
  });

  if (existing) {
    await db.exerciseMedia.update({
      where: { id: existing.id },
      data: {
        fileSizeBytes: stat.size,
        width: params.sizePx,
        height: params.sizePx,
        sourceName: params.sourceName,
        promptUsed: params.promptUsed,
        referenceUrls: params.referenceUrls,
      },
    });
    return "updated" as const;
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
      sourceName: params.sourceName,
      sourceLicense: "Original - Uso Exclusivo ApexFit",
      attribution:
        "Ilustração anatômica 3D original ApexFit (aguardando revisão técnica)",
      licenseStatus: "ORIGINAL_AI",
      reviewStatus: "PENDING",
      isDistributable: false,
      isPrimary: false,
      promptUsed: params.promptUsed,
      referenceUrls: params.referenceUrls,
    },
  });
  return "created" as const;
}

async function main() {
  const options = parsePackageArgs(process.argv.slice(2));
  const batch = BATCHES[options.batchId];
  validateBatchSpec(batch);

  const rootDir = process.cwd();
  const sourceRoot = options.sourceDir
    ? path.resolve(rootDir, options.sourceDir)
    : path.join(rootDir, "data", "visual-batches", options.batchId);

  const exercises = options.exerciseSlug
    ? batch.exercises.filter((e) => e.slug === options.exerciseSlug)
    : batch.exercises;

  if (exercises.length === 0) {
    throw new Error(
      `Nenhum exercício encontrado para --exercise=${options.exerciseSlug} no lote ${options.batchId}.`,
    );
  }

  const packaged: Array<Record<string, unknown>> = [];
  let created = 0;
  let updated = 0;

  for (const exercise of exercises) {
    const built = await buildExerciseAssets(exercise, sourceRoot);

    if (options.registerDb) {
      const f1Prompt =
        exercise.frames.find((f) => f.key === "f1")?.prompt ?? exercise.summaryPrompt;
      const coverResult = await upsertMediaRecord({
        exerciseId: exercise.exerciseId,
        url: built.coverUrl,
        relativePath: `public/media/exercises/${exercise.exerciseId}/frame-01-inicio.jpg`,
        type: "IMAGE",
        mimeType: "image/jpeg",
        format: "jpg",
        sizePx: COVER_SIZE,
        sourceName: `Gemini Nano Banana (ApexFit ${batch.title})`,
        promptUsed: f1Prompt,
        referenceUrls: exercise.referenceUrls,
      });
      const gifResult = await upsertMediaRecord({
        exerciseId: exercise.exerciseId,
        url: built.gifUrl,
        relativePath: `public/media/exercises/${exercise.exerciseId}/demo.gif`,
        type: "ANIMATION",
        mimeType: "image/gif",
        format: "gif",
        sizePx: GIF_SIZE,
        sourceName: `Gemini Nano Banana + Sharp GIF89a (ApexFit ${batch.title})`,
        promptUsed: `Animated loop GIF89a (640x640, loop=0) F1->F2->F3->F2: ${exercise.summaryPrompt}`,
        referenceUrls: exercise.referenceUrls,
      });

      if (coverResult === "created") created += 1;
      else updated += 1;
      if (gifResult === "created") created += 1;
      else updated += 1;
    }

    packaged.push(built);
  }

  if (options.registerDb) {
    await db.$disconnect();
  }

  console.log(
    JSON.stringify(
      {
        batchId: options.batchId,
        registeredInDb: options.registerDb,
        created,
        updated,
        packaged,
      },
      null,
      2,
    ),
  );
}

main().catch(async (err) => {
  console.error(err instanceof Error ? err.message : err);
  await db.$disconnect().catch(() => {});
  process.exit(1);
});
