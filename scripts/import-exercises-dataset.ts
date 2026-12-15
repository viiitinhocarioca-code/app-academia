import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  normalizeEquipment,
  normalizeMuscleGroup,
  slugify,
  translateExerciseName,
  translateInstructionSteps,
  translateMuscleTerm,
} from "../src/modules/exercises/translator";

export const DATASET_SOURCE = "hasaneyldrm/exercises-dataset";
export const DATASET_JSON_URL =
  "https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json";
export const DATASET_LICENSE_SUMMARY =
  "Dados estruturados e instruções sob Licença MIT (Copyright 2026 Hasan Emir Yıldırım). Mídias (images/videos) excluídas da redistribuição: copyright © Gym visual — não baixadas nem distribuídas.";

const rawExerciseSchema = z.object({
  id: z.string().regex(/^[0-9]{4}$/, "ID deve ter 4 dígitos numéricos"),
  name: z.string().min(1),
  category: z.string().min(1),
  body_part: z.string().min(1),
  equipment: z.string().min(1),
  instructions: z.record(z.string(), z.string()).refine((obj) => typeof obj.en === "string" && obj.en.length > 0, {
    message: "Instrução em inglês (instructions.en) obrigatória",
  }),
  instruction_steps: z
    .record(z.string(), z.array(z.string()))
    .refine((obj) => Array.isArray(obj.en) && obj.en.length > 0, {
      message: "Passos em inglês (instruction_steps.en) obrigatórios",
    }),
  muscle_group: z.string().min(1),
  secondary_muscles: z.array(z.string()),
  target: z.string().min(1),
  media_id: z.string().min(1),
  image: z.string().min(1),
  gif_url: z.string().min(1),
  attribution: z.string().min(1),
  created_at: z.string().min(1),
});

export interface ImportFailure {
  index: number;
  externalId?: string;
  reason: string;
}

export interface ImportSummary {
  runId: string;
  source: string;
  totalRecords: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  failures: ImportFailure[];
}

function getPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL não configurada.");
  }
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

export async function importExercisesFromRecords(
  rawRecords: unknown[],
  sourceName = DATASET_SOURCE,
  externalClient?: PrismaClient,
): Promise<ImportSummary> {
  const prisma = externalClient ?? getPrismaClient();
  const shouldDisconnect = !externalClient;

  try {
    const run = await prisma.importRun.create({
      data: {
        source: sourceName,
        totalRecords: rawRecords.length,
        licenseSummary: DATASET_LICENSE_SUMMARY,
      },
    });

    // Caches em memória para velocidade e zero duplicação
    const muscleCache = new Map<string, string>();
    for (const mg of await prisma.muscleGroup.findMany()) {
      muscleCache.set(mg.slug, mg.id);
    }

    const equipCache = new Map<string, string>();
    for (const eq of await prisma.equipment.findMany()) {
      equipCache.set(eq.slug, eq.id);
    }

    const existingByExternal = new Map<
      string,
      { id: string; slug: string; translationReviewed: boolean }
    >();
    const usedSlugs = new Set<string>();
    for (const ex of await prisma.exercise.findMany({
      select: {
        id: true,
        slug: true,
        externalSource: true,
        externalId: true,
        translationReviewed: true,
      },
    })) {
      usedSlugs.add(ex.slug);
      if (ex.externalSource === sourceName && ex.externalId) {
        existingByExternal.set(ex.externalId, {
          id: ex.id,
          slug: ex.slug,
          translationReviewed: ex.translationReviewed,
        });
      }
    }

    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const failures: ImportFailure[] = [];

    for (let index = 0; index < rawRecords.length; index++) {
      const raw = rawRecords[index];
      const parsed = rawExerciseSchema.safeParse(raw);
      if (!parsed.success) {
        failures.push({
          index,
          externalId:
            typeof raw === "object" && raw !== null && "id" in raw
              ? String((raw as { id: unknown }).id)
              : undefined,
          reason: parsed.error.issues.map((i) => i.message).join("; "),
        });
        continue;
      }

      const item = parsed.data;
      const muscleNorm = normalizeMuscleGroup(item.body_part, item.target);
      let muscleId = muscleCache.get(muscleNorm.slug);
      if (!muscleId) {
        const createdMuscle = await prisma.muscleGroup.upsert({
          where: { slug: muscleNorm.slug },
          update: {},
          create: muscleNorm,
        });
        muscleId = createdMuscle.id;
        muscleCache.set(muscleNorm.slug, muscleId);
      }

      const equipNorm = normalizeEquipment(item.equipment);
      let equipId = equipCache.get(equipNorm.slug);
      if (!equipId) {
        const createdEquip = await prisma.equipment.upsert({
          where: { slug: equipNorm.slug },
          update: {},
          create: equipNorm,
        });
        equipId = createdEquip.id;
        equipCache.set(equipNorm.slug, equipId);
      }

      const targetPt = translateMuscleTerm(item.target);
      const secondaryPt = item.secondary_muscles.map((m) =>
        translateMuscleTerm(m),
      );
      const { namePt, aliases } = translateExerciseName(
        item.name,
        equipNorm.namePt,
        targetPt,
      );
      const stepsEn = item.instruction_steps.en ?? [];
      const stepsPt = translateInstructionSteps(stepsEn);
      const instructionsPt = stepsPt.join(" ");
      const instructionsEn = item.instructions.en ?? stepsEn.join(" ");

      const existing = existingByExternal.get(item.id);
      if (existing) {
        if (existing.translationReviewed) {
          // Preserva tradução já revisada pelo administrador!
          await prisma.exercise.update({
            where: { id: existing.id },
            data: {
              externalLicense: "MIT (dados e textos)",
              bodyPart: muscleNorm.namePt,
              targetMuscle: targetPt,
              secondaryMuscles: secondaryPt,
              primaryMuscleId: muscleId,
              equipmentId: equipId,
            },
          });
          skippedCount++;
        } else {
          await prisma.exercise.update({
            where: { id: existing.id },
            data: {
              namePt,
              nameEn: item.name,
              aliases,
              bodyPart: muscleNorm.namePt,
              targetMuscle: targetPt,
              secondaryMuscles: secondaryPt,
              primaryMuscleId: muscleId,
              equipmentId: equipId,
              instructions: instructionsPt,
              instructionsEn,
              instructionStepsPt: stepsPt,
              instructionStepsEn: stepsEn,
              externalLicense: "MIT (dados e textos)",
            },
          });
          updatedCount++;
        }
        continue;
      }

      // Garante slug único preservando identificador original como sufixo
      let slug = `${slugify(item.name)}-${item.id}`;
      if (usedSlugs.has(slug)) {
        slug = `${slugify(item.name)}-${item.id}-${index}`;
      }
      usedSlugs.add(slug);

      const created = await prisma.exercise.create({
        data: {
          trainerId: null,
          externalId: item.id,
          externalSource: sourceName,
          externalLicense: "MIT (dados e textos)",
          slug,
          namePt,
          nameEn: item.name,
          aliases,
          bodyPart: muscleNorm.namePt,
          targetMuscle: targetPt,
          secondaryMuscles: secondaryPt,
          primaryMuscleId: muscleId,
          equipmentId: equipId,
          description: `Exercício focado em ${targetPt} com ${equipNorm.namePt}.`,
          instructions: instructionsPt,
          instructionsEn,
          instructionStepsPt: stepsPt,
          instructionStepsEn: stepsEn,
          difficulty:
            equipNorm.slug === "barra" || equipNorm.slug === "barra-hexagonal"
              ? "INTERMEDIATE"
              : "BEGINNER",
          isActive: true,
        },
      });

      existingByExternal.set(item.id, {
        id: created.id,
        slug: created.slug,
        translationReviewed: false,
      });

      // Documenta a referência de mídia original sem redistribuir arquivos proprietários da Gym visual
      await prisma.exerciseMedia.create({
        data: {
          exerciseId: created.id,
          type: "ANIMATION",
          url: item.gif_url,
          thumbnailUrl: item.image,
          format: "gif",
          mimeType: "image/gif",
          width: 180,
          height: 180,
          sourceName: "Gym visual (via exercises-dataset)",
          sourceLicense:
            "Proprietário © Gym visual — NÃO coberto pela licença MIT; redistribuição bloqueada até licenciamento ou geração própria.",
          attribution: item.attribution,
          externalMediaRef: item.media_id,
          isDistributable: false,
          licenseStatus: "UNAUTHORIZED",
          reviewStatus: "REJECTED",
          isPrimary: false,
          referenceUrls: [
            `https://github.com/hasaneyldrm/exercises-dataset/blob/main/${item.gif_url}`,
          ],
        },
      });

      importedCount++;
    }

    await prisma.importRun.update({
      where: { id: run.id },
      data: {
        finishedAt: new Date(),
        importedCount,
        updatedCount,
        skippedCount,
        failedCount: failures.length,
        failuresJson: failures.slice(0, 100) as unknown as object,
      },
    });

    return {
      runId: run.id,
      source: sourceName,
      totalRecords: rawRecords.length,
      importedCount,
      updatedCount,
      skippedCount,
      failedCount: failures.length,
      failures,
    };
  } finally {
    if (shouldDisconnect) {
      await prisma.$disconnect();
    }
  }
}

async function runCli() {
  const refresh = process.argv.includes("--refresh");
  const cacheDir = path.join(process.cwd(), "data", "imports");
  const cacheFile = path.join(cacheDir, "exercises.json");

  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir, { recursive: true });
  }

  let rawJsonText: string;
  if (!refresh && fs.existsSync(cacheFile)) {
    console.log(`Lendo dataset em cache local: ${cacheFile}`);
    rawJsonText = fs.readFileSync(cacheFile, "utf8");
  } else {
    console.log(`Baixando dataset MIT de ${DATASET_JSON_URL}...`);
    const response = await fetch(DATASET_JSON_URL, {
      headers: { "User-Agent": "app-academia-importer" },
    });
    if (!response.ok) {
      throw new Error(`Falha no download do dataset: HTTP ${response.status}`);
    }
    rawJsonText = await response.text();
    fs.writeFileSync(cacheFile, rawJsonText, "utf8");
  }

  const records = JSON.parse(rawJsonText);
  if (!Array.isArray(records)) {
    throw new Error("O arquivo exercises.json não contém um array JSON.");
  }

  console.log(`Processando ${records.length} registros...`);
  const summary = await importExercisesFromRecords(records, DATASET_SOURCE);
  console.log("Resumo da importação:", JSON.stringify(summary, null, 2));
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  runCli().catch((err) => {
    console.error("Erro no importador de exercícios:", err);
    process.exit(1);
  });
}
