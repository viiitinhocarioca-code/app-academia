import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  detectImageFormatFromMagicBytes,
  stripUnnecessaryImageMetadata,
} from "@/modules/assessments/photo-storage";
import { HttpError } from "@/modules/tenant/guard";

export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const MERCHANT_PUBLIC_DIR = path.resolve(process.cwd(), "public", "uploads", "products");
const MERCHANT_PUBLIC_PREFIX = MERCHANT_PUBLIC_DIR.endsWith(path.sep)
  ? MERCHANT_PUBLIC_DIR
  : `${MERCHANT_PUBLIC_DIR}${path.sep}`;

/**
 * Salva imagem real enviada pelo lojista após validar magic bytes (JPG/PNG/WebP)
 * e remover metadados EXIF/XMP/GPS desnecessários.
 */
export async function saveMerchantProductImage(params: {
  merchantId: string;
  buffer: Buffer;
}): Promise<{ url: string; mimeType: string; sizeBytes: number }> {
  if (params.buffer.length === 0 || params.buffer.length > MAX_PRODUCT_IMAGE_BYTES) {
    throw new HttpError(
      400,
      "INVALID_IMAGE_SIZE",
      "A imagem deve ter entre 1 byte e 5 MB.",
    );
  }

  const detected = detectImageFormatFromMagicBytes(params.buffer);
  if (!detected) {
    throw new HttpError(
      400,
      "INVALID_IMAGE_FORMAT",
      "Formato inválido. Envie apenas JPG, PNG ou WebP reais.",
    );
  }

  const cleaned = stripUnnecessaryImageMetadata(params.buffer, detected.mimeType);
  const safeMerchantDir = params.merchantId.replace(/[^a-zA-Z0-9_-]/g, "") || "merchant";
  const fileName = `${crypto.randomUUID()}.${detected.extension}`;
  const targetDir = path.join(MERCHANT_PUBLIC_DIR, safeMerchantDir);
  const fullPath = path.resolve(targetDir, fileName);

  if (!fullPath.startsWith(MERCHANT_PUBLIC_PREFIX)) {
    throw new HttpError(400, "INVALID_STORAGE_PATH", "Caminho inválido.");
  }

  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(fullPath, cleaned);

  return {
    url: `/uploads/products/${safeMerchantDir}/${fileName}`,
    mimeType: detected.mimeType,
    sizeBytes: cleaned.length,
  };
}
