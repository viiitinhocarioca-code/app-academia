import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {
  BATCHES,
  type BatchId,
  type FrameKey,
  type VisualExerciseSpec,
  validateBatchSpec,
} from "./batches";

interface CliOptions {
  batchId: BatchId;
  exerciseSlug?: string;
  framesFilter?: Set<FrameKey>;
  dryRun: boolean;
  confirmPaid: boolean;
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        inlineData?: { mimeType?: string; data?: string };
        inline_data?: { mime_type?: string; data?: string };
      }>;
    };
    finishReason?: string;
  }>;
  error?: { code?: number; message?: string; status?: string };
}

const VALID_BATCH_IDS = new Set<string>(Object.keys(BATCHES));
const VALID_FRAMES = new Set<FrameKey>(["f1", "f2", "f3"]);

function parseCliArgs(argv: string[]): CliOptions {
  let batchArg = "";
  let exerciseSlug: string | undefined;
  let framesFilter: Set<FrameKey> | undefined;
  let dryRun = false;
  let confirmPaid = false;

  for (const arg of argv) {
    if (arg.startsWith("--batch=")) {
      batchArg = arg.slice("--batch=".length).trim();
    } else if (arg.startsWith("--exercise=")) {
      exerciseSlug = arg.slice("--exercise=".length).trim() || undefined;
    } else if (arg.startsWith("--frames=")) {
      const items = arg
        .slice("--frames=".length)
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const parsed = new Set<FrameKey>();
      for (const item of items) {
        if (!VALID_FRAMES.has(item as FrameKey)) {
          throw new Error(`Frame inválido em --frames: "${item}". Use f1,f2,f3.`);
        }
        parsed.add(item as FrameKey);
      }
      if (parsed.size > 0) {
        framesFilter = parsed;
      }
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--confirm-paid") {
      confirmPaid = true;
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
    framesFilter,
    dryRun,
    confirmPaid,
  };
}

function toInlineImagePart(filePath: string) {
  const bytes = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mimeType =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  return {
    inlineData: {
      mimeType,
      data: bytes.toString("base64"),
    },
  };
}

function resolveExistingF1Path(
  exerciseOutDir: string,
  exercise: VisualExerciseSpec,
): string | null {
  const localF1 = path.join(exerciseOutDir, "f1.jpg");
  if (fs.existsSync(localF1)) {
    return localF1;
  }
  const f1Frame = exercise.frames.find((f) => f.key === "f1");
  if (f1Frame?.existingApprovedFile && fs.existsSync(f1Frame.existingApprovedFile)) {
    return f1Frame.existingApprovedFile;
  }
  return null;
}

async function callGeminiImageApi(params: {
  apiKey: string;
  model: string;
  prompt: string;
  referenceImagePaths: string[];
}): Promise<Buffer> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent`;
  const parts: Array<Record<string, unknown>> = [
    ...params.referenceImagePaths.map((p) => toInlineImagePart(p)),
    { text: params.prompt },
  ];

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "x-goog-api-key": params.apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: {
          aspectRatio: "1:1",
        },
      },
    }),
  });

  const payload = (await response.json()) as GeminiGenerateContentResponse;
  if (!response.ok) {
    const errMsg = payload.error?.message ?? response.statusText;
    if (response.status === 429) {
      throw new Error(
        `Limite de cota/capacidade atingido na API Gemini (HTTP 429): ${errMsg}. Aguarde o reset ou verifique seu faturamento sem tentar em loop.`,
      );
    }
    throw new Error(
      `Falha na API Gemini (HTTP ${response.status}): ${errMsg}`,
    );
  }

  for (const candidate of payload.candidates ?? []) {
    for (const part of candidate.content?.parts ?? []) {
      const b64 = part.inlineData?.data ?? part.inline_data?.data;
      if (b64) {
        return Buffer.from(b64, "base64");
      }
    }
  }

  throw new Error(
    `API Gemini não retornou imagem (inlineData vazio). FinishReason: ${payload.candidates?.[0]?.finishReason ?? "desconhecido"}`,
  );
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  const batch = BATCHES[options.batchId];
  validateBatchSpec(batch);

  const rootDir = process.cwd();
  const anchorPath = path.join(
    rootDir,
    "public",
    "media",
    "exercises",
    "_anchor",
    "character-anchor.jpg",
  );
  if (!fs.existsSync(anchorPath)) {
    throw new Error(`Personagem-âncora ausente em ${anchorPath}`);
  }

  const exercises = options.exerciseSlug
    ? batch.exercises.filter((ex) => ex.slug === options.exerciseSlug)
    : batch.exercises;

  if (exercises.length === 0) {
    throw new Error(
      `Nenhum exercício encontrado para --exercise=${options.exerciseSlug} no lote ${options.batchId}.`,
    );
  }

  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";
  const outRoot = path.join(rootDir, "data", "visual-batches", options.batchId);

  const plan = exercises.map((ex) => {
    const defaultSet = new Set<FrameKey>(ex.defaultFrames ?? ["f1", "f2", "f3"]);
    const activeFrames = ex.frames.filter((f) =>
      options.framesFilter ? options.framesFilter.has(f.key) : defaultSet.has(f.key),
    );
    const exerciseOutDir = path.join(outRoot, ex.slug);
    const existingF1 = resolveExistingF1Path(exerciseOutDir, ex);

    return {
      exercise: ex,
      exerciseOutDir,
      existingF1,
      activeFrames,
    };
  });

  const totalCalls = plan.reduce((acc, item) => acc + item.activeFrames.length, 0);

  if (options.dryRun) {
    console.log(
      JSON.stringify(
        {
          mode: "DRY_RUN",
          batchId: options.batchId,
          model,
          anchorPath,
          totalExercises: plan.length,
          plannedApiCalls: totalCalls,
          items: plan.map((item) => ({
            slug: item.exercise.slug,
            exerciseId: item.exercise.exerciseId,
            namePt: item.exercise.namePt,
            referenceUrlsCount: item.exercise.referenceUrls.length,
            referenceUrls: item.exercise.referenceUrls,
            existingF1Path: item.existingF1,
            framesToGenerate: item.activeFrames.map((f) => ({
              frame: f.key,
              label: f.label,
              outputFile: path.join(item.exerciseOutDir, `${f.key}.jpg`),
              promptLength: f.prompt.length,
            })),
          })),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (!options.confirmPaid) {
    throw new Error(
      `Execução bloqueada por segurança para evitar chamadas pagas acidentais (${totalCalls} chamadas previstas). Rode com --dry-run para validar ou adicione --confirm-paid para gerar via API.`,
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY não definida no ambiente/.env. Defina sua chave do Google AI Studio antes de executar com --confirm-paid.",
    );
  }

  const generatedSummary: Array<Record<string, unknown>> = [];

  for (const item of plan) {
    fs.mkdirSync(item.exerciseOutDir, { recursive: true });
    let f1ReferencePath = item.existingF1;
    const frameResults: Array<Record<string, unknown>> = [];

    for (const frame of item.activeFrames) {
      const refs: string[] = [];
      if (frame.key === "f1") {
        refs.push(anchorPath);
      } else {
        if (f1ReferencePath && fs.existsSync(f1ReferencePath)) {
          refs.push(f1ReferencePath);
        }
        refs.push(anchorPath);
      }

      console.log(
        `[Gemini Image] Gerando ${item.exercise.slug} (${frame.key}) com ${refs.length} referência(s)...`,
      );
      const rawBuffer = await callGeminiImageApi({
        apiKey,
        model,
        prompt: frame.prompt,
        referenceImagePaths: refs,
      });

      const outFile = path.join(item.exerciseOutDir, `${frame.key}.jpg`);
      await sharp(rawBuffer).jpeg({ quality: 92, mozjpeg: true }).toFile(outFile);

      if (frame.key === "f1") {
        f1ReferencePath = outFile;
      }

      frameResults.push({
        frame: frame.key,
        outputFile: outFile,
        bytes: fs.statSync(outFile).size,
        referencesUsed: refs,
      });
    }

    const reportPath = path.join(item.exerciseOutDir, "generation-report.json");
    const report = {
      batchId: options.batchId,
      exerciseId: item.exercise.exerciseId,
      slug: item.exercise.slug,
      namePt: item.exercise.namePt,
      model,
      generatedAt: new Date().toISOString(),
      referenceUrls: item.exercise.referenceUrls,
      existingF1Used: item.existingF1,
      frames: frameResults,
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");
    generatedSummary.push(report);
  }

  console.log(
    JSON.stringify(
      {
        mode: "GENERATED_PENDING_QA",
        batchId: options.batchId,
        model,
        exercisesProcessed: generatedSummary.length,
        nextStep:
          "Execute revisão visual/biomecânica QA antes de rodar package-batch.ts --register-db.",
        summary: generatedSummary,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
