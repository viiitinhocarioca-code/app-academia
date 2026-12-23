/**
 * Cofre de saúde — armazenamento privado (fora de public/), reutilizando as rotinas
 * já usadas nas fotos de avaliação: validação por assinatura binária, remoção de
 * metadados de imagem e token HMAC de curta duração para acesso.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  detectImageFormatFromMagicBytes,
  signPhotoAccessToken,
  stripUnnecessaryImageMetadata,
  verifyPhotoAccessToken,
} from "@/modules/assessments/photo-storage";
import { HttpError } from "@/modules/tenant/guard";

export const MAX_HEALTH_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const ROOT = path.resolve(process.cwd(), "data", "private-health-docs");

export type HealthDocMime = "application/pdf" | "image/jpeg" | "image/png" | "image/webp";

/** Confere o CONTEÚDO (não a extensão nem o tipo informado pelo navegador). */
export function detectDocumentType(buffer: Buffer): { mimeType: HealthDocMime; extension: string } | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { mimeType: "application/pdf", extension: "pdf" };
  }
  const img = detectImageFormatFromMagicBytes(buffer);
  return img ? { mimeType: img.mimeType, extension: img.extension } : null;
}

function resolveKey(storageKey: string): string {
  if (!/^[a-z0-9]+\/[a-f0-9]{40}\.(pdf|jpg|png|webp)$/.test(storageKey)) {
    throw new HttpError(400, "INVALID_STORAGE_KEY", "Arquivo inválido.");
  }
  const full = path.resolve(ROOT, storageKey);
  if (!full.startsWith(ROOT + path.sep)) throw new HttpError(400, "INVALID_STORAGE_KEY", "Arquivo inválido.");
  return full;
}

export async function saveHealthDocument(studentId: string, input: Buffer) {
  if (input.length === 0) throw new HttpError(400, "EMPTY_FILE", "Arquivo vazio.");
  if (input.length > MAX_HEALTH_DOCUMENT_BYTES) {
    throw new HttpError(413, "FILE_TOO_LARGE", "O arquivo passa de 10 MB.");
  }
  const type = detectDocumentType(input);
  if (!type) throw new HttpError(415, "UNSUPPORTED_FILE", "Envie PDF, JPEG, PNG ou WebP.");
  const buffer =
    type.mimeType === "application/pdf" ? input : stripUnnecessaryImageMetadata(input, type.mimeType);
  const safeStudent = studentId.toLowerCase().replace(/[^a-z0-9]/g, "");
  const name = crypto.randomBytes(20).toString("hex");
  const storageKey = `${safeStudent}/${name}.${type.extension}`;
  const full = resolveKey(storageKey);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buffer, { mode: 0o600 });
  return {
    storageKey,
    mimeType: type.mimeType,
    sizeBytes: buffer.length,
    sha256: crypto.createHash("sha256").update(buffer).digest("hex"),
  };
}

export async function readHealthDocument(storageKey: string): Promise<Buffer> {
  return fs.readFile(resolveKey(storageKey));
}

export async function removeHealthDocument(storageKey: string): Promise<void> {
  await fs.rm(resolveKey(storageKey), { force: true });
}

/** URL temporária: vale 5 minutos e só para o usuário que a pediu. */
export function signDocumentToken(documentId: string, userId: string): string {
  return signPhotoAccessToken(`hdoc:${documentId}`, userId, 300);
}

export function verifyDocumentToken(token: string, documentId: string, userId: string): boolean {
  return verifyPhotoAccessToken(token, `hdoc:${documentId}`, userId);
}
