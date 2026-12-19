import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { db } from "../../src/lib/db";

export interface ReferenceImageEntry {
  exerciseId: string;
  sourceFile: string;
  referenceUrls: string[];
  promptUsed: string;
}

const COVER_SIZE = 800;

async function main() {
  const manifestArg = process.argv.find((a) => a.startsWith("--manifest="));
  if (!manifestArg) {
    throw new Error("Informe --manifest=caminho/para/manifest.json");
  }
  const manifestPath = path.resolve(manifestArg.slice("--manifest=".length));
  const entries = JSON.parse(
    fs.readFileSync(manifestPath, "utf8"),
  ) as ReferenceImageEntry[];

  const results: Array<{ exerciseId: string; namePt: string; bytes: number; url: string }> = [];

  for (const entry of entries) {
    if (!fs.existsSync(entry.sourceFile)) {
      console.warn(`[SKIP] Arquivo não encontrado: ${entry.sourceFile}`);
      continue;
    }
    const exercise = await db.exercise.findUnique({
      where: { id: entry.exerciseId },
      select: { id: true, namePt: true },
    });
    if (!exercise) {
      console.warn(`[SKIP] Exercício não encontrado no DB: ${entry.exerciseId}`);
      continue;
    }

    const outDir = path.join(process.cwd(), "public", "media", "exercises", exercise.id);
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, "frame-01-inicio.jpg");

    const buf = await sharp(entry.sourceFile)
      .resize(COVER_SIZE, COVER_SIZE, { fit: "contain", background: "#FFFFFF" })
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();

    fs.writeFileSync(outPath, buf);
    const publicUrl = `/media/exercises/${exercise.id}/frame-01-inicio.jpg`;

    await db.$transaction(async (tx) => {
      // Desmarca outras mídias como primárias apenas se não houver animação aprovada
      const hasApprovedAnim = await tx.exerciseMedia.count({
        where: {
          exerciseId: exercise.id,
          type: "ANIMATION",
          isDistributable: true,
          reviewStatus: "APPROVED",
        },
      });
      if (!hasApprovedAnim) {
        await tx.exerciseMedia.updateMany({
          where: { exerciseId: exercise.id },
          data: { isPrimary: false },
        });
      }

      const existing = await tx.exerciseMedia.findFirst({
        where: {
          exerciseId: exercise.id,
          url: publicUrl,
          type: "IMAGE",
        },
      });

      if (existing) {
        await tx.exerciseMedia.update({
          where: { id: existing.id },
          data: {
            fileSizeBytes: buf.length,
            width: COVER_SIZE,
            height: COVER_SIZE,
            format: "jpg",
            mimeType: "image/jpeg",
            licenseStatus: "ORIGINAL_AI",
            reviewStatus: "APPROVED",
            isDistributable: true,
            isPrimary: !hasApprovedAnim,
            sourceName: "ApexFit 3D Original (Gemini Nano Banana)",
            sourceLicense: "Propriedade original ApexFit — produzido offline",
            referenceUrls: entry.referenceUrls,
          },
        });
      } else {
        await tx.exerciseMedia.create({
          data: {
            exerciseId: exercise.id,
            type: "IMAGE",
            url: publicUrl,
            format: "jpg",
            mimeType: "image/jpeg",
            fileSizeBytes: buf.length,
            width: COVER_SIZE,
            height: COVER_SIZE,
            sourceName: "ApexFit 3D Original (Gemini Nano Banana)",
            sourceLicense: "Propriedade original ApexFit — produzido offline",
            isDistributable: true,
            licenseStatus: "ORIGINAL_AI",
            reviewStatus: "APPROVED",
            isPrimary: !hasApprovedAnim,
            referenceUrls: entry.referenceUrls,
          },
        });
      }
    });

    results.push({
      exerciseId: exercise.id,
      namePt: exercise.namePt,
      bytes: buf.length,
      url: publicUrl,
    });
  }

  console.log(JSON.stringify({ registered: results.length, results }, null, 2));
}

main()
  .then(async () => {
    await db.$disconnect();
  })
  .catch(async (err) => {
    console.error("[REGISTER_REF_ERROR]", err);
    await db.$disconnect();
    process.exit(1);
  });
