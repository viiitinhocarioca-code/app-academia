import crypto from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(crypto.scrypt);
const SCRYPT_KEYLEN = 64;

/**
 * Gera um hash seguro da senha com scrypt + salt aleatório de 16 bytes.
 * Formato armazenado: `<saltHex>:<derivedKeyHex>`
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

/**
 * Verifica a senha em tempo constante contra o hash armazenado.
 */
export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  const expected = Buffer.from(keyHex, "hex");
  const derived = (await scryptAsync(password, salt, expected.length)) as Buffer;
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Gera um token opaco criptograficamente seguro (hex).
 */
export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

/**
 * Gera hash SHA-256 para persistir tokens de sessão, convite e reset sem expor o valor bruto.
 */
export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function getIntegrationEncryptionKey(): Buffer {
  const raw =
    process.env.INTEGRATION_ENCRYPTION_KEY ||
    process.env.SESSION_SECRET ||
    "apexfit-local-dev-integration-key";
  return crypto.createHash("sha256").update(raw).digest();
}

/**
 * Criptografa segredos/tokens OAuth com AES-256-GCM.
 * Formato: v1:<ivHex>:<authTagHex>:<cipherHex>
 */
export function encryptSecret(plaintext: string): string {
  const key = getIntegrationEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Descriptografa segredo cifrado com encryptSecret (AES-256-GCM).
 */
export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Formato de segredo criptografado inválido.");
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const key = getIntegrationEncryptionKey();
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const encrypted = Buffer.from(dataHex, "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}
