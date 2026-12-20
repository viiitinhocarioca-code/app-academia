import type { SessionUser } from "@/lib/auth";
import { userHasApprovedRole } from "@/modules/tenant/guard";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type {
  MediaLicenseStatus,
  MediaType,
  UserRole,
} from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  detectImageFormatFromMagicBytes,
  stripUnnecessaryImageMetadata,
} from "@/modules/assessments/photo-storage";
import { HttpError } from "@/modules/tenant/guard";

const PRIVATE_ROOT = path.resolve(process.cwd(), "data", "private-exercises");
const PRIVATE_URL = "/api/exercise-media/";
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

export async function readPrivateExerciseMedia(id:string,user:SessionUser) {
  const hidden = new HttpError(404,"MEDIA_NOT_FOUND","Mídia não encontrada.");
  if (!UUID.test(id) || !user.isActive) throw hidden;
  const media = await db.exerciseMedia.findFirst({
    where:{id,url:PRIVATE_URL+id,isDistributable:true,reviewStatus:"APPROVED",
      licenseStatus:{in:["ORIGINAL_AI","LICENSED"]},exercise:{isActive:true}},
    select:{mimeType:true,exercise:{select:{id:true,trainerId:true,organizationId:true}}},
  });
  if (!media?.mimeType || !ALLOWED_MEDIA_FORMATS.has(media.mimeType)) throw hidden;
  const exercise=media.exercise;
  let allowed=user.role==="ADMIN";
  if (!allowed && userHasApprovedRole(user,"TRAINER")) {
    allowed=!!exercise.trainerId && exercise.trainerId===user.trainerId;
    if (!allowed && exercise.organizationId) {
      allowed=Boolean(await db.organizationMember.findFirst({where:{
        userId:user.id,organizationId:exercise.organizationId,organization:{isActive:true},
        role:{in:["OWNER","MANAGER","TRAINER"]},
      },select:{id:true}}));
    }
  }
  if (!allowed && user.studentId) {
    const now=new Date();
    allowed=Boolean(await db.workoutExercise.findFirst({
      where:{
        OR:[{exerciseId:exercise.id},{alternativeExerciseIds:{has:exercise.id},allowSubstitution:true,NOT:{blockedAlternativeIds:{has:exercise.id}}}],
        day:{plan:{
          studentId:user.studentId,status:"PUBLISHED",isActive:true,startsAt:{lte:now},
          OR:[{endsAt:null},{endsAt:{gt:now}}],
          trainer:{approvalStatus:"APPROVED",studentLinks:{some:{studentId:user.studentId,status:"ACTIVE"}}},
        }},
      },
      select:{id:true},
    }));
  }
  if (!allowed) throw hidden;
  const data=await fs.promises.readFile(path.join(PRIVATE_ROOT,id)).catch(()=>null);
  if (!data) throw hidden;
  return {data,mimeType:media.mimeType};
}

const EXERCISE_UPLOADS_ROOT = path.resolve(process.cwd(), "public", "uploads", "exercises");
const EXERCISE_UPLOADS_PREFIX = EXERCISE_UPLOADS_ROOT.endsWith(path.sep)
  ? EXERCISE_UPLOADS_ROOT
  : `${EXERCISE_UPLOADS_ROOT}${path.sep}`;

function detectExerciseMediaFromMagicBytes(
  buf: Buffer,
): { format: "gif" | "webp" | "mp4" | "png" | "jpg"; mimeType: string; type: MediaType } | null {
  if (buf.length < 12) return null;
  // GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { format: "gif", mimeType: "image/gif", type: "ANIMATION" };
  }
  // MP4 (ftyp box at offset 4)
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    return { format: "mp4", mimeType: "video/mp4", type: "VIDEO" };
  }
  const img = detectImageFormatFromMagicBytes(buf);
  if (!img) return null;
  if (img.mimeType === "image/webp") {
    return { format: "webp", mimeType: "image/webp", type: "ANIMATION" };
  }
  if (img.mimeType === "image/png") {
    return { format: "png", mimeType: "image/png", type: "IMAGE" };
  }
  return { format: "jpg", mimeType: "image/jpeg", type: "IMAGE" };
}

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
  actorRole: UserRole;
  trainerId: string | null;
  ipAddress?: string | null;
}) {
  const exercise = await db.exercise.findUnique({
    where: { id: params.exerciseId },
  });

  if (!exercise) {
    throw new HttpError(404, "EXERCISE_NOT_FOUND", "Exercício não encontrado.");
  }

  if (params.actorRole !== "ADMIN" && !params.trainerId) {
    throw new HttpError(
      403,
      "FORBIDDEN_ROLE",
      "Apenas administradores ou personais aprovados podem gerenciar mídias de exercícios.",
    );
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
  actorRole: UserRole;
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
  const hasTraversal =
    trimmedUrl.includes("..") ||
    trimmedUrl.includes("\\") ||
    trimmedUrl.includes("\0");
  let isSafeUrl = false;
  if (!hasTraversal) {
    if (trimmedUrl.startsWith("/uploads/") || trimmedUrl.startsWith("/media/")) {
      isSafeUrl = true;
    } else {
      try {
        const parsed = new URL(trimmedUrl);
        isSafeUrl = parsed.protocol === "https:";
      } catch {
        isSafeUrl = false;
      }
    }
  }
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
  actorRole: UserRole;
  trainerId: string | null;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  sourceLicense?: string;
  isPrimary?: boolean;
  ipAddress?: string | null;
}) {
  const exercise = await assertCanManageExerciseMedia(params);

  if (params.buffer.byteLength === 0 || params.buffer.byteLength > MAX_MEDIA_BYTES) {
    throw new HttpError(
      400,
      "INVALID_MEDIA_SIZE",
      "O arquivo deve ter entre 1 byte e 10 MB.",
    );
  }

  const detected = detectExerciseMediaFromMagicBytes(params.buffer);
  if (!detected) {
    throw new HttpError(
      400,
      "UNSUPPORTED_MEDIA_FORMAT",
      "Arquivo inválido. Envie apenas GIF, WebP, MP4, PNG ou JPG reais.",
    );
  }

  const privateUpload = Boolean(exercise.trainerId || exercise.organizationId || exercise.isCustom);
  if (privateUpload && (!params.sourceLicense?.trim() || params.sourceLicense.length>500)) {
    throw new HttpError(400,"MISSING_LICENSE","Declare os direitos de uso da mídia.");
  }
  if (params.mimeType && params.mimeType!==detected.mimeType) {
    throw new HttpError(400,"INVALID_MEDIA_TYPE","O tipo do arquivo não corresponde ao conteúdo.");
  }
  const meta = { format: detected.format, type: detected.type };
  const cleanedBuffer =
    detected.mimeType === "image/jpeg" ||
    detected.mimeType === "image/png" ||
    detected.mimeType === "image/webp"
      ? stripUnnecessaryImageMetadata(params.buffer, detected.mimeType)
      : params.buffer;

  const ownerFolder = exercise.trainerId
    ? `trainer-${exercise.trainerId.replace(/[^a-zA-Z0-9_-]/g, "")}`
    : "global";
  const uploadDir = privateUpload ? PRIVATE_ROOT : path.resolve(EXERCISE_UPLOADS_ROOT, ownerFolder);
  if (!privateUpload && !uploadDir.startsWith(EXERCISE_UPLOADS_PREFIX)) {
    throw new HttpError(400, "INVALID_STORAGE_PATH", "Caminho de armazenamento inválido.");
  }
  fs.mkdirSync(uploadDir, { recursive: true });

  const safeSlug = exercise.slug.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) || "exercise";
  const safeId = crypto.randomUUID();
  const storedName = privateUpload ? safeId : `${safeSlug}-${safeId}.${meta.format}`;
  const fullPath = path.resolve(uploadDir, storedName);
  if (!privateUpload && !fullPath.startsWith(EXERCISE_UPLOADS_PREFIX)) {
    throw new HttpError(400, "INVALID_STORAGE_PATH", "Caminho de arquivo inválido.");
  }
  await fs.promises.writeFile(fullPath, cleanedBuffer,{flag:'wx',mode:0o600});

  const publicUrl = privateUpload ? PRIVATE_URL+safeId : `/uploads/exercises/${ownerFolder}/${storedName}`;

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
        id: safeId,
        type: meta.type,
        url: publicUrl,
        format: meta.format,
        mimeType: detected.mimeType,
        fileSizeBytes: cleanedBuffer.byteLength,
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
  }).catch(async error=>{
    await fs.promises.unlink(fullPath).catch(()=>{});
    throw error;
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
  actorRole: UserRole;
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

  if (media.url===PRIVATE_URL+media.id && UUID.test(media.id)) {
    await fs.promises.rm(path.join(PRIVATE_ROOT,media.id),{force:true});
  }
  if (
    media.url.startsWith("/uploads/exercises/") &&
    !media.url.includes("..") &&
    !media.url.includes("\\")
  ) {
    const filePath = path.resolve(process.cwd(), "public", media.url.replace(/^\/+/, ""));
    if (filePath.startsWith(EXERCISE_UPLOADS_PREFIX) && fs.existsSync(filePath)) {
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
