import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { MediaLicenseStatus, MediaType } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";

export const ALLOWED_MEDIA_FORMATS = new Map<
  string,
  { format: string; type: MediaType }
>([
  ["image/gif", { format: "gif", type: "ANIMATION" }],
  ["image/webp", { format: "webp", type: "ANIMATION" }],
  ["video/mp4", { format: "mp4", type: "VIDEO" }],
  ["image/png", { format: "png", type: "IMAGE" }],
  ["image/jpeg", { format: "jpg", type: "IMAGE" }],
]);

export const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB

export function isAuthorizedForDistribution(
  licenseStatus: MediaLicenseStatus,
): boolean {
  return licenseStatus === "LICENSED" || licenseStatus === "ORIGINAL_AI";
}

export function filterDistributableMedia<
  T extends { isDistributable: boolean; licenseStatus: MediaLicenseStatus },
>(mediaList: T[]): T[] {
  return mediaList.filter(
    (m) => m.isDistributable && isAuthorizedForDistribution(m.licenseStatus),
  );
}

async function assertCanManageExerciseMedia(params: {
  exerciseId: string;
  actorUserId: string;
  actorRole: "ADMIN" | "TRAINER" | "STUDENT";
  trainerId: string | null;
  ipAddress?: string | null;
}) {
  const exercise = await db.exercise.findUnique({
    where: { id: params.exerciseId },
  });

  if (!exercise) {
    throw new HttpError(404, "EXERCISE_NOT_FOUND", "Exercício não encontrado.");
  }

  if (params.actorRole === "STUDENT") {
    throw new HttpError(403, "FORBIDDEN_ROLE", "Alunos não podem gerenciar mídias.");
  }

  if (exercise.trainerId === null && params.actorRole !== "ADMIN") {
    throw new HttpError(
      403,
      "FORBIDDEN_GLOBAL_EXERCISE_MEDIA",
      "Apenas administradores podem alterar mídias da biblioteca global.",
    );
  }

  if (
    exercise.trainerId !== null &&
    params.actorRole !== "ADMIN" &&
    exercise.trainerId !== params.trainerId
  ) {
    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: params.trainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "ExerciseMedia",
      entityId: exercise.id,
      metadata: { reason: "Tentativa de anexar mídia em exercício de outro personal." },
      ipAddress: params.ipAddress ?? null,
    });
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Acesso negado a exercício particular de outro profissional.",
    );
  }

  return exercise;
}

export async function attachExternalAuthorizedMedia(params: {
  exerciseId: string;
  actorUserId: string;
  actorRole: "ADMIN" | "TRAINER" | "STUDENT";
  trainerId: string | null;
  url: string;
  format: "gif" | "webp" | "mp4" | "png" | "jpg";
  licenseStatus: MediaLicenseStatus;
  sourceName: string;
  sourceLicense: string;
  attribution?: string;
  isPrimary?: boolean;
  ipAddress?: string | null;
}) {
  const exercise = await assertCanManageExerciseMedia(params);

  if (!isAuthorizedForDistribution(params.licenseStatus)) {
    throw new HttpError(
      400,
      "MEDIA_LICENSE_NOT_DISTRIBUTABLE",
      "Somente mídias com licença autorizada (LICENSED ou ORIGINAL_AI) podem ser distribuídas.",
    );
  }

  const trimmedUrl = params.url.trim();
  const isSafeUrl =
    trimmedUrl.startsWith("/uploads/") ||
    trimmedUrl.startsWith("/media/") ||
    /^https:\/\/[a-zA-Z0-9.-]+/.test(trimmedUrl);
  if (!isSafeUrl) {
    throw new HttpError(
      400,
      "INVALID_MEDIA_URL",
      "Informe uma URL HTTPS válida ou caminho local autorizado.",
    );
  }

  const mimeMap: Record<string, { mime: string; type: MediaType }> = {
    gif: { mime: "image/gif", type: "ANIMATION" },
    webp: { mime: "image/webp", type: "ANIMATION" },
    mp4: { mime: "video/mp4", type: "VIDEO" },
    png: { mime: "image/png", type: "IMAGE" },
    jpg: { mime: "image/jpeg", type: "IMAGE" },
  };
  const info = mimeMap[params.format];

  const created = await db.$transaction(async (tx) => {
    if (params.isPrimary) {
      await tx.exerciseMedia.updateMany({
        where: { exerciseId: exercise.id },
        data: { isPrimary: false },
      });
    }

    return tx.exerciseMedia.create({
      data: {
        exerciseId: exercise.id,
        type: info.type,
        url: params.url.trim(),
        format: params.format,
        mimeType: info.mime,
        sourceName: params.sourceName.trim(),
        sourceLicense: params.sourceLicense.trim(),
        attribution: params.attribution?.trim() || null,
        isDistributable: true,
        licenseStatus: params.licenseStatus,
        reviewStatus: "APPROVED",
        isPrimary: params.isPrimary ?? true,
        referenceUrls: [],
      },
    });
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "EXERCISE_MEDIA_ATTACHED",
    entityType: "ExerciseMedia",
    entityId: created.id,
    metadata: { exerciseId: exercise.id, format: params.format, licenseStatus: params.licenseStatus },
    ipAddress: params.ipAddress ?? null,
  });

  return created;
}

export async function saveUploadedExerciseMedia(params: {
  exerciseId: string;
  actorUserId: string;
  actorRole: "ADMIN" | "TRAINER" | "STUDENT";
  trainerId: string | null;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  sourceLicense?: string;
  isPrimary?: boolean;
  ipAddress?: string | null;
}) {
  const exercise = await assertCanManageExerciseMedia(params);

  const meta = ALLOWED_MEDIA_FORMATS.get(params.mimeType);
  if (!meta) {
    throw new HttpError(
      400,
      "UNSUPPORTED_MEDIA_FORMAT",
      "Formato não suportado. Utilize GIF, WebP, MP4, PNG ou JPG.",
    );
  }

  if (params.buffer.byteLength === 0 || params.buffer.byteLength > MAX_MEDIA_BYTES) {
    throw new HttpError(
      400,
      "INVALID_MEDIA_SIZE",
      "O arquivo deve ter entre 1 byte e 10 MB.",
    );
  }

  const ownerFolder = exercise.trainerId ? `trainer-${exercise.trainerId}` : "global";
  const uploadDir = path.join(
    process.cwd(),
    "public",
    "uploads",
    "exercises",
    ownerFolder,
  );
  fs.mkdirSync(uploadDir, { recursive: true });

  const safeId = crypto.randomUUID().slice(0, 12);
  const storedName = `${exercise.slug}-${safeId}.${meta.format}`;
  const fullPath = path.join(uploadDir, storedName);
  fs.writeFileSync(fullPath, params.buffer);

  const publicUrl = `/uploads/exercises/${ownerFolder}/${storedName}`;

  const created = await db.$transaction(async (tx) => {
    if (params.isPrimary) {
      await tx.exerciseMedia.updateMany({
        where: { exerciseId: exercise.id },
        data: { isPrimary: false },
      });
    }

    return tx.exerciseMedia.create({
      data: {
        exerciseId: exercise.id,
        type: meta.type,
        url: publicUrl,
        format: meta.format,
        mimeType: params.mimeType,
        fileSizeBytes: params.buffer.byteLength,
        sourceName: "Upload local autorizado",
        sourceLicense:
          params.sourceLicense?.trim() || "Material próprio enviado pelo profissional",
        isDistributable: true,
        licenseStatus: "LICENSED",
        reviewStatus: "APPROVED",
        isPrimary: params.isPrimary ?? true,
        referenceUrls: [],
      },
    });
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "EXERCISE_MEDIA_UPLOADED",
    entityType: "ExerciseMedia",
    entityId: created.id,
    metadata: {
      exerciseId: exercise.id,
      format: meta.format,
      sizeBytes: params.buffer.byteLength,
    },
    ipAddress: params.ipAddress ?? null,
  });

  return created;
}

export async function removeExerciseMedia(params: {
  exerciseId: string;
  mediaId: string;
  actorUserId: string;
  actorRole: "ADMIN" | "TRAINER" | "STUDENT";
  trainerId: string | null;
  ipAddress?: string | null;
}) {
  await assertCanManageExerciseMedia(params);

  const media = await db.exerciseMedia.findUnique({
    where: { id: params.mediaId },
  });

  if (!media || media.exerciseId !== params.exerciseId) {
    throw new HttpError(404, "MEDIA_NOT_FOUND", "Mídia não encontrada.");
  }

  await db.exerciseMedia.delete({ where: { id: media.id } });

  if (media.url.startsWith("/uploads/exercises/")) {
    const filePath = path.join(process.cwd(), "public", media.url);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "EXERCISE_MEDIA_DELETED",
    entityType: "ExerciseMedia",
    entityId: media.id,
    metadata: { exerciseId: params.exerciseId },
    ipAddress: params.ipAddress ?? null,
  });

  return { deleted: true };
}
