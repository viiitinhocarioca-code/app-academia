import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, "docs");
const QUEUE_PATH = path.join(DOCS_DIR, "EXERCISE_MEDIA_QUEUE.json");
const PROGRESS_MD_PATH = path.join(DOCS_DIR, "EXERCISE_MEDIA_PROGRESS.md");
const APPROVED_PATH = path.join(DOCS_DIR, "EXERCISE_MEDIA_APPROVED.json");
const FAILED_PATH = path.join(DOCS_DIR, "EXERCISE_MEDIA_FAILED.json");
const REFERENCES_PATH = path.join(DOCS_DIR, "EXERCISE_REFERENCES.json");

interface ExistingQueueEntry {
  exerciseId: string;
  originalName?: string;
  namePt?: string;
  existingMedia?: string[];
  neededMedia?: string[];
  references?: string[];
  promptUsed?: string;
  producedFiles?: string[];
  generationStatus?: string;
  reviewStatus?: string;
  licenseStatus?: string;
  pendingIssues?: string[];
  attempts?: number;
}

interface ExistingQueueFile {
  lastProcessedBatch?: string;
  nextQueuedBatch?: string;
  queue?: ExistingQueueEntry[];
}

function parseBatchSize(argv: string[]): number {
  const flag = argv.find((arg) => arg.startsWith("--batch-size="));
  if (!flag) return 10;
  const val = Number(flag.split("=")[1]);
  if (!Number.isFinite(val) || val < 1) return 10;
  return Math.min(100, Math.round(val));
}

function readExistingQueue(): ExistingQueueFile {
  try {
    const raw = fs.readFileSync(QUEUE_PATH, "utf8");
    return JSON.parse(raw) as ExistingQueueFile;
  } catch {
    return { queue: [] };
  }
}

async function main() {
  const batchSize = parseBatchSize(process.argv.slice(2));
  fs.mkdirSync(DOCS_DIR, { recursive: true });

  const existingFile = readExistingQueue();
  const existingById = new Map<string, ExistingQueueEntry>();
  for (const item of existingFile.queue ?? []) {
    existingById.set(item.exerciseId, item);
  }

  const [exercises, publishedPlanUsage] = await Promise.all([
    db.exercise.findMany({
      where: { isActive: true },
      include: {
        primaryMuscle: { select: { namePt: true } },
        equipment: { select: { namePt: true } },
        media: {
          select: {
            id: true,
            type: true,
            url: true,
            licenseStatus: true,
            reviewStatus: true,
            isDistributable: true,
          },
        },
      },
    }),
    db.workoutExercise.groupBy({
      by: ["exerciseId"],
      where: {
        day: {
          plan: {
            status: "PUBLISHED",
          },
        },
      },
      _count: { exerciseId: true },
    }),
  ]);

  const usageCountByExercise = new Map<string, number>();
  for (const row of publishedPlanUsage) {
    usageCountByExercise.set(row.exerciseId, row._count.exerciseId);
  }

  let approvedDistributableImages = 0;
  let approvedDistributableAnimations = 0;
  let approvedDistributableExercises = 0;
  let externalUnauthorizedBlocked = 0;
  let exercisesWithoutAnyMediaRecord = 0;
  let rejectedCount = 0;

  const approvedList: Array<Record<string, unknown>> = [];
  const failedList: Array<Record<string, unknown>> = [];
  const referencesMap: Record<
    string,
    {
      namePt: string;
      originalName: string;
      references: string[];
      promptUsed: string | null;
    }
  > = {};

  interface EnrichedRow {
    exerciseId: string;
    originalName: string;
    namePt: string;
    muscle: string;
    equipment: string;
    inActivePlans: number;
    mediaPriority: number;
    hasApprovedImage: boolean;
    hasApprovedAnimation: boolean;
    hasRejected: boolean;
    hasBlockedExternal: boolean;
    existingMedia: string[];
    neededMedia: string[];
    references: string[];
    promptUsed: string | null;
    producedFiles: string[];
    generationStatus: string;
    reviewStatus: string;
    licenseStatus: string;
    pendingIssues: string[];
    attempts: number;
  }

  const enriched: EnrichedRow[] = exercises.map((ex) => {
    const prev = existingById.get(ex.id);
    const hasApprovedImage = ex.media.some(
      (m) => m.type === "IMAGE" && m.isDistributable && m.reviewStatus === "APPROVED",
    );
    const hasApprovedAnimation = ex.media.some(
      (m) =>
        m.type === "ANIMATION" && m.isDistributable && m.reviewStatus === "APPROVED",
    );
    const hasRejected = ex.media.some((m) => m.reviewStatus === "REJECTED");
    const blockedMedia = ex.media.filter(
      (m) => !m.isDistributable || m.licenseStatus === "UNAUTHORIZED",
    );
    const hasBlockedExternal = blockedMedia.length > 0;

    if (ex.media.length === 0) exercisesWithoutAnyMediaRecord += 1;
    if (hasApprovedImage) approvedDistributableImages += 1;
    if (hasApprovedAnimation) approvedDistributableAnimations += 1;
    if (hasApprovedImage || hasApprovedAnimation) approvedDistributableExercises += 1;
    externalUnauthorizedBlocked += blockedMedia.length;
    if (hasRejected) rejectedCount += 1;

    const neededMedia: string[] = [];
    if (!hasApprovedImage) neededMedia.push("IMAGE");
    if (!hasApprovedAnimation) neededMedia.push("ANIMATION");

    const approvedFiles = ex.media
      .filter((m) => m.isDistributable && m.reviewStatus === "APPROVED")
      .map((m) => m.url);

    const refs = prev?.references ?? [];
    if (refs.length > 0 || prev?.promptUsed) {
      referencesMap[ex.id] = {
        namePt: ex.namePt,
        originalName: ex.nameEn,
        references: refs,
        promptUsed: prev?.promptUsed ?? null,
      };
    }

    const row: EnrichedRow = {
      exerciseId: ex.id,
      originalName: ex.nameEn,
      namePt: ex.namePt,
      muscle: ex.primaryMuscle.namePt,
      equipment: ex.equipment.namePt,
      inActivePlans: usageCountByExercise.get(ex.id) ?? 0,
      mediaPriority: ex.mediaPriority,
      hasApprovedImage,
      hasApprovedAnimation,
      hasRejected,
      hasBlockedExternal,
      existingMedia: approvedFiles.length > 0 ? approvedFiles : (prev?.existingMedia ?? []),
      neededMedia,
      references: refs,
      promptUsed: prev?.promptUsed ?? null,
      producedFiles: approvedFiles.length > 0 ? approvedFiles : (prev?.producedFiles ?? []),
      generationStatus:
        neededMedia.length === 0
          ? "COMPLETED"
          : prev?.generationStatus === "BLOCKED_QUOTA"
            ? "BLOCKED_QUOTA"
            : hasRejected
              ? "NEEDS_REGENERATION"
              : "PENDING",
      reviewStatus:
        neededMedia.length === 0
          ? "APPROVED"
          : hasRejected
            ? "REJECTED"
            : "PENDING",
      licenseStatus:
        approvedFiles.length > 0
          ? (ex.media.find((m) => m.isDistributable && m.reviewStatus === "APPROVED")
              ?.licenseStatus ?? "ORIGINAL_AI")
          : hasBlockedExternal
            ? "UNAUTHORIZED"
            : "PENDING",
      pendingIssues:
        neededMedia.length === 0
          ? []
          : [
              ...(hasBlockedExternal
                ? ["Mídia externa bloqueada por licença — gerar original."]
                : []),
              ...(hasRejected ? ["Revisão rejeitada — ajustar prompt."] : []),
              ...(prev?.pendingIssues ?? []),
            ].filter((v, i, arr) => arr.indexOf(v) === i),
      attempts: prev?.attempts ?? 0,
    };

    if (neededMedia.length === 0) {
      approvedList.push({
        exerciseId: row.exerciseId,
        namePt: row.namePt,
        originalName: row.originalName,
        muscle: row.muscle,
        equipment: row.equipment,
        files: row.producedFiles,
        licenseStatus: row.licenseStatus,
        references: row.references,
      });
    } else if (hasRejected) {
      failedList.push({
        exerciseId: row.exerciseId,
        namePt: row.namePt,
        originalName: row.originalName,
        reason: row.pendingIssues.join(" | ") || "Rejeitado em revisão biomecânica.",
        attempts: row.attempts,
      });
    }

    return row;
  });

  // Priorização determinística:
  // 1) Exercícios usados em fichas publicadas ativas
  // 2) Sem nenhuma mídia aprovada (nem imagem)
  // 3) Sem animação aprovada
  // 4) mediaPriority ASC (menor número = maior prioridade)
  // 5) Equipamento e nome PT
  const pendingSorted = enriched
    .filter((r) => r.neededMedia.length > 0)
    .sort((a, b) => {
      if (a.inActivePlans !== b.inActivePlans) return b.inActivePlans - a.inActivePlans;
      if (a.hasApprovedImage !== b.hasApprovedImage) {
        return Number(a.hasApprovedImage) - Number(b.hasApprovedImage);
      }
      if (a.hasRejected !== b.hasRejected) {
        return Number(b.hasRejected) - Number(a.hasRejected);
      }
      if (a.mediaPriority !== b.mediaPriority) return a.mediaPriority - b.mediaPriority;
      const eqCmp = a.equipment.localeCompare(b.equipment, "pt-BR");
      if (eqCmp !== 0) return eqCmp;
      return a.namePt.localeCompare(b.namePt, "pt-BR");
    });

  const nextBatch = pendingSorted.slice(0, batchSize);
  const completedRows = enriched.filter((r) => r.neededMedia.length === 0);

  const nowIso = new Date().toISOString();
  const dateLabel = nowIso.slice(0, 10);
  const coveragePercent =
    exercises.length > 0
      ? Number(((approvedDistributableAnimations / exercises.length) * 100).toFixed(2))
      : 0;

  const queueOutput = {
    auditDate: dateLabel,
    generatedAt: nowIso,
    sourceScript: "scripts/visual-pipeline/daily-queue.ts",
    batchSize,
    totals: {
      totalExercises: exercises.length,
      globalExercises: exercises.filter((e) => e.trainerId === null).length,
      customExercises: exercises.filter((e) => e.trainerId !== null).length,
      approvedDistributableExercises,
      approvedDistributableAssets: {
        image: approvedDistributableImages,
        animation: approvedDistributableAnimations,
      },
      unauthorizedExternalBlocked: externalUnauthorizedBlocked,
      exercisesWithoutAnyMediaRecord,
      rejectedExercises: rejectedCount,
      exercisesNeedingComplement: pendingSorted.length,
      coveragePercent,
    },
    lastProcessedBatch:
      existingFile.lastProcessedBatch ??
      "lote02 (5/5 concluídos e publicados)",
    nextQueuedBatch: existingFile.nextQueuedBatch ?? "lote03",
    recommendedNextBatch: nextBatch.map((r, idx) => ({
      rank: idx + 1,
      exerciseId: r.exerciseId,
      namePt: r.namePt,
      originalName: r.originalName,
      muscle: r.muscle,
      equipment: r.equipment,
      inActivePlans: r.inActivePlans,
      mediaPriority: r.mediaPriority,
      neededMedia: r.neededMedia,
    })),
    // Preserva todos os aprovados + fila prioritária (mantendo JSON enxuto e legível)
    queue: [
      ...completedRows.map((r) => ({
        exerciseId: r.exerciseId,
        originalName: r.originalName,
        namePt: r.namePt,
        muscle: r.muscle,
        equipment: r.equipment,
        existingMedia: r.existingMedia,
        neededMedia: r.neededMedia,
        references: r.references,
        promptUsed: r.promptUsed,
        producedFiles: r.producedFiles,
        generationStatus: r.generationStatus,
        reviewStatus: r.reviewStatus,
        licenseStatus: r.licenseStatus,
        pendingIssues: r.pendingIssues,
        attempts: r.attempts,
      })),
      ...pendingSorted.slice(0, Math.max(batchSize * 3, 50)).map((r) => ({
        exerciseId: r.exerciseId,
        originalName: r.originalName,
        namePt: r.namePt,
        muscle: r.muscle,
        equipment: r.equipment,
        inActivePlans: r.inActivePlans,
        mediaPriority: r.mediaPriority,
        existingMedia: r.existingMedia,
        neededMedia: r.neededMedia,
        references: r.references,
        promptUsed: r.promptUsed,
        producedFiles: r.producedFiles,
        generationStatus: r.generationStatus,
        reviewStatus: r.reviewStatus,
        licenseStatus: r.licenseStatus,
        pendingIssues: r.pendingIssues,
        attempts: r.attempts,
      })),
    ],
  };

  fs.writeFileSync(QUEUE_PATH, JSON.stringify(queueOutput, null, 2), "utf8");
  fs.writeFileSync(
    APPROVED_PATH,
    JSON.stringify(
      { generatedAt: nowIso, total: approvedList.length, items: approvedList },
      null,
      2,
    ),
    "utf8",
  );
  fs.writeFileSync(
    FAILED_PATH,
    JSON.stringify(
      { generatedAt: nowIso, total: failedList.length, items: failedList },
      null,
      2,
    ),
    "utf8",
  );
  fs.writeFileSync(
    REFERENCES_PATH,
    JSON.stringify(
      {
        generatedAt: nowIso,
        totalWithReferences: Object.keys(referencesMap).length,
        references: referencesMap,
      },
      null,
      2,
    ),
    "utf8",
  );

  const progressLines = [
    "# Progresso do Pipeline Visual de Exercícios",
    "",
    `> Gerado automaticamente por \`scripts/visual-pipeline/daily-queue.ts\` em **${nowIso}**.`,
    "",
    "## Resumo Real (PostgreSQL)",
    "",
    "| Indicador | Valor |",
    "| --- | ---: |",
    `| Total de exercícios ativos | **${exercises.length}** |`,
    `| Exercícios com imagem aprovada e distribuível | **${approvedDistributableImages}** |`,
    `| Exercícios com animação aprovada e distribuível | **${approvedDistributableAnimations}** |`,
    `| Cobertura completa (com animação) | **${coveragePercent}%** |`,
    `| Mídias externas bloqueadas por licença | **${externalUnauthorizedBlocked}** |`,
    `| Exercícios sem registro de mídia | **${exercisesWithoutAnyMediaRecord}** |`,
    `| Exercícios rejeitados em revisão | **${rejectedCount}** |`,
    `| Pendentes de complementação visual | **${pendingSorted.length}** |`,
    "",
    "## Próximo Lote Recomendado (quota Nano Banana)",
    "",
    `Batch size configurado: **${batchSize}**. Nenhum arquivo é gerado ou sobrescrito por este script.`,
    "",
    "| # | Exercício (PT) | Original (EN) | Músculo | Equipamento | Em Fichas | Prioridade | Faltando |",
    "| ---: | --- | --- | --- | --- | ---: | ---: | --- |",
    ...nextBatch.map(
      (r, idx) =>
        `| ${idx + 1} | ${r.namePt} | ${r.originalName} | ${r.muscle} | ${r.equipment} | ${r.inActivePlans} | ${r.mediaPriority} | ${r.neededMedia.join(", ")} |`,
    ),
    "",
    "## Regras Operacionais",
    "",
    "- Sempre pesquisar e analisar visualmente **1–2 vídeos reais** (YouTube / fabricantes / profissionais) antes da geração.",
    "- Seguir rigorosamente `docs/EXERCISE_VISUAL_GUIDELINES.md`.",
    "- **Não** integrar APIs generativas ao runtime do aplicativo em produção.",
    "- **Não** distribuir mídias externas sem licença explícita.",
    "- Caso a cota do Nano Banana esteja esgotada, registrar o checkpoint e seguir com o desenvolvimento do produto.",
    "",
  ];

  fs.writeFileSync(PROGRESS_MD_PATH, progressLines.join("\n"), "utf8");

  console.log(
    JSON.stringify(
      {
        status: "ok",
        totalExercises: exercises.length,
        approvedImages: approvedDistributableImages,
        approvedAnimations: approvedDistributableAnimations,
        pending: pendingSorted.length,
        nextBatchCount: nextBatch.length,
      },
      null,
      2,
    ),
  );
}

main()
  .then(async () => {
    await db.$disconnect();
  })
  .catch(async (err) => {
    console.error("[DAILY_QUEUE_ERROR]", err);
    await db.$disconnect();
    process.exit(1);
  });
