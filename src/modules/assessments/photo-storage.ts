import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { HttpError } from "@/modules/tenant/guard";

export const MAX_PROGRESS_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

const PRIVATE_PHOTOS_ROOT = path.resolve(process.cwd(), "data", "private-photos");
const PRIVATE_PHOTOS_PREFIX = PRIVATE_PHOTOS_ROOT.endsWith(path.sep)
  ? PRIVATE_PHOTOS_ROOT
  : `${PRIVATE_PHOTOS_ROOT}${path.sep}`;
const DEV_EPHEMERAL_PHOTO_SECRET = crypto.randomBytes(32).toString("hex");

export type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

export function detectImageFormatFromMagicBytes(buffer: Buffer): {
  mimeType: AllowedImageMime;
  extension: "jpg" | "png" | "webp";
} | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: "image/png", extension: "png" };
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp" };
  }

  return null;
}

/**
 * Remove segmentos EXIF/GPS/COM/XMP desnecessários de imagens JPEG, PNG e WebP
 * utilizando manipulação binária nativa do Node, sem dependências externas.
 * Rejeita arquivos corrompidos/truncados quando não é possível sanitizá-los com segurança.
 */
export function stripUnnecessaryImageMetadata(
  buffer: Buffer,
  mimeType: AllowedImageMime,
): Buffer {
  if (mimeType === "image/jpeg") {
    if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
      throw new HttpError(400, "INVALID_IMAGE_FORMAT", "Arquivo JPEG inválido.");
    }
    const chunks: Buffer[] = [buffer.subarray(0, 2)];
    let offset = 2;

    while (offset + 1 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        throw new HttpError(400, "CORRUPTED_IMAGE_METADATA", "Cabeçalho JPEG inválido.");
      }
      // Ignora bytes de preenchimento 0xFF consecutivos permitidos pela spec JPEG
      while (offset + 1 < buffer.length && buffer[offset + 1] === 0xff) {
        offset += 1;
      }
      if (offset + 1 >= buffer.length) break;

      const marker = buffer[offset + 1];

      // Start of Scan (SOS) ou EOI: copia o restante da imagem intacto
      if (marker === 0xda || marker === 0xd9) {
        chunks.push(buffer.subarray(offset));
        return Buffer.concat(chunks);
      }
      // Marcadores sem comprimento
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        chunks.push(buffer.subarray(offset, offset + 2));
        offset += 2;
        continue;
      }

      if (offset + 3 >= buffer.length) {
        throw new HttpError(400, "CORRUPTED_IMAGE_METADATA", "Segmento JPEG truncado.");
      }
      const segmentLength = buffer.readUInt16BE(offset + 2);
      if (segmentLength < 2 || offset + 2 + segmentLength > buffer.length) {
        throw new HttpError(400, "CORRUPTED_IMAGE_METADATA", "Comprimento de segmento JPEG inválido.");
      }

      // Descarta APP1..APP15 (EXIF/XMP/GPS/ICC) exceto APP0 (JFIF), e descarta COM (0xFE)
      const isMetadataSegment =
        (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;

      if (!isMetadataSegment) {
        chunks.push(buffer.subarray(offset, offset + 2 + segmentLength));
      }
      offset += 2 + segmentLength;
    }
    throw new HttpError(400, "CORRUPTED_IMAGE_METADATA", "Imagem JPEG incompleta sem marcador SOS/EOI.");
  }

  if (mimeType === "image/png") {
    if (buffer.length < 8) {
      throw new HttpError(400, "INVALID_IMAGE_FORMAT", "Arquivo PNG inválido.");
    }
    const out: Buffer[] = [buffer.subarray(0, 8)];
    let offset = 8;
    const STRIP_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt"]);

    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      const chunkEnd = offset + 12 + length;
      if (chunkEnd > buffer.length) {
        throw new HttpError(400, "CORRUPTED_IMAGE_METADATA", "Chunk PNG truncado.");
      }
      const chunkType = buffer.subarray(offset + 4, offset + 8).toString("ascii");

      if (!STRIP_CHUNKS.has(chunkType)) {
        out.push(buffer.subarray(offset, chunkEnd));
      }
      offset = chunkEnd;
      if (chunkType === "IEND") {
        return Buffer.concat(out);
      }
    }
    throw new HttpError(400, "CORRUPTED_IMAGE_METADATA", "Arquivo PNG incompleto sem chunk IEND.");
  }

  if (mimeType === "image/webp") {
    if (
      buffer.length < 12 ||
      buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
      buffer.subarray(8, 12).toString("ascii") !== "WEBP"
    ) {
      throw new HttpError(400, "INVALID_IMAGE_FORMAT", "Arquivo WebP inválido.");
    }
    const keptChunks: Buffer[] = [];
    let offset = 12;
    while (offset + 8 <= buffer.length) {
      const fourCc = buffer.subarray(offset, offset + 4).toString("ascii");
      const chunkSize = buffer.readUInt32LE(offset + 4);
      const paddedSize = chunkSize + (chunkSize & 1);
      const chunkEnd = offset + 8 + paddedSize;
      if (chunkEnd > buffer.length) {
        throw new HttpError(400, "CORRUPTED_IMAGE_METADATA", "Chunk WebP truncado.");
      }

      if (fourCc !== "EXIF" && fourCc !== "XMP ") {
        const chunkCopy = Buffer.from(buffer.subarray(offset, chunkEnd));
        // Em VP8X, limpa os bits de EXIF (0x08) e XMP (0x04) no campo de flags
        if (fourCc === "VP8X" && chunkSize >= 4) {
          chunkCopy[8] = chunkCopy[8] & ~(0x08 | 0x04);
        }
        keptChunks.push(chunkCopy);
      }
      offset = chunkEnd;
    }

    const body = Buffer.concat(keptChunks);
    const header = Buffer.alloc(12);
    header.write("RIFF", 0, "ascii");
    header.writeUInt32LE(4 + body.length, 4);
    header.write("WEBP", 8, "ascii");
    return Buffer.concat([header, body]);
  }

  throw new HttpError(400, "INVALID_IMAGE_FORMAT", "Formato de imagem não suportado.");
}

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET || process.env.AUTH_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET or AUTH_SECRET must be configured in production");
  }
  return DEV_EPHEMERAL_PHOTO_SECRET;
}

export function signPhotoAccessToken(
  photoId: string,
  viewerUserId: string,
  ttlSeconds = 900,
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${photoId}.${viewerUserId}.${exp}`;
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${exp}.${sig}`;
}

export function verifyPhotoAccessToken(
  token: string,
  photoId: string,
  viewerUserId: string,
): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const payload = `${photoId}.${viewerUserId}.${exp}`;
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");

  const actualBuf = Buffer.from(parts[1]);
  const expectedBuf = Buffer.from(expectedSig);
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export async function savePrivatePhotoBuffer(params: {
  studentId: string;
  buffer: Buffer;
}): Promise<{
  storageKey: string;
  mimeType: AllowedImageMime;
  sizeBytes: number;
}> {
  if (params.buffer.length === 0 || params.buffer.length > MAX_PROGRESS_PHOTO_BYTES) {
    throw new HttpError(
      400,
      "INVALID_PHOTO_SIZE",
      "A imagem deve ter até 5 MB.",
    );
  }

  const detected = detectImageFormatFromMagicBytes(params.buffer);
  if (!detected) {
    throw new HttpError(
      400,
      "INVALID_IMAGE_FORMAT",
      "Formato inválido. Envie apenas JPG, PNG ou WebP válidos.",
    );
  }

  const cleanedBuffer = stripUnnecessaryImageMetadata(
    params.buffer,
    detected.mimeType,
  );

  const safeStudentDir = params.studentId.replace(/[^a-zA-Z0-9_-]/g, "");
  const fileName = `${crypto.randomUUID()}.${detected.extension}`;
  const storageKey = `${safeStudentDir}/${fileName}`;
  const targetDir = path.join(PRIVATE_PHOTOS_ROOT, safeStudentDir);
  const fullPath = path.resolve(PRIVATE_PHOTOS_ROOT, storageKey);

  if (!fullPath.startsWith(PRIVATE_PHOTOS_PREFIX)) {
    throw new HttpError(400, "INVALID_STORAGE_PATH", "Caminho inválido.");
  }

  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(fullPath, cleanedBuffer);

  return {
    storageKey,
    mimeType: detected.mimeType,
    sizeBytes: cleanedBuffer.length,
  };
}

export async function readPrivatePhotoBuffer(storageKey: string): Promise<Buffer> {
  const resolved = path.resolve(PRIVATE_PHOTOS_ROOT, storageKey);
  if (!resolved.startsWith(PRIVATE_PHOTOS_PREFIX)) {
    throw new HttpError(403, "FORBIDDEN_STORAGE_PATH", "Acesso inválido.");
  }
  try {
    return await fs.readFile(resolved);
  } catch {
    throw new HttpError(404, "PHOTO_FILE_NOT_FOUND", "Arquivo de foto não encontrado.");
  }
}

export async function removePrivatePhotoFile(storageKey: string): Promise<void> {
  const resolved = path.resolve(PRIVATE_PHOTOS_ROOT, storageKey);
  if (!resolved.startsWith(PRIVATE_PHOTOS_PREFIX)) return;
  await fs.unlink(resolved).catch(() => undefined);
}
