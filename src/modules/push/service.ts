import webpush, { WebPushError } from "web-push";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";

const MAX_DEVICES = 8;
const pending = new Set<Promise<void>>();

function getVapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

export function isPushConfigured(): boolean {
  return getVapid() !== null;
}

/** Só serviços de push conhecidos: o servidor nunca chama um endereço escolhido por terceiros. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /(^|\.)push\.apple\.com$/,
  /(^|\.)notify\.windows\.com$/,
];
export function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.some((h) => h.test(url.hostname));
  } catch {
    return false;
  }
}

export async function savePushSubscription(
  userId: string,
  input: { endpoint: string; p256dh: string; auth: string; userAgent: string | null },
) {
  if (!isPushConfigured()) {
    throw new HttpError(503, "PUSH_NOT_CONFIGURED", "Os avisos ainda não foram ativados no servidor.");
  }
  if (!isAllowedPushEndpoint(input.endpoint)) {
    throw new HttpError(400, "INVALID_PUSH_ENDPOINT", "Este navegador não é compatível com os avisos.");
  }
  // O mesmo aparelho pode trocar de conta: a inscrição passa para quem está usando agora.
  await db.pushSubscription.upsert({
    where: { endpoint: input.endpoint },
    create: { userId, ...input },
    update: { userId, p256dh: input.p256dh, auth: input.auth, userAgent: input.userAgent },
  });
  const extra = await db.pushSubscription.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    skip: MAX_DEVICES,
    select: { id: true },
  });
  if (extra.length > 0) {
    await db.pushSubscription.deleteMany({ where: { id: { in: extra.map((e) => e.id) } } });
  }
}

export async function removePushSubscription(userId: string, endpoint: string) {
  await db.pushSubscription.deleteMany({ where: { userId, endpoint } });
}

async function deliver(userId: string, payload: { title: string; body: string; url: string; tag: string }) {
  const vapid = getVapid();
  if (!vapid) return;
  const devices = await db.pushSubscription.findMany({ where: { userId } });
  await Promise.all(
    devices.map(async (device) => {
      try {
        await webpush.sendNotification(
          { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
          JSON.stringify(payload),
          { vapidDetails: vapid, TTL: 6 * 60 * 60, timeout: 8_000 },
        );
      } catch (error) {
        const gone =
          error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410);
        if (gone) await db.pushSubscription.deleteMany({ where: { id: device.id } });
        else console.warn("[PUSH_WARNING]", error instanceof Error ? error.message : error);
      }
    }),
  );
}

/** Envia sem segurar a resposta da requisição. */
export function queuePush(userId: string, payload: { title: string; body: string; url: string; tag: string }) {
  if (!isPushConfigured()) return;
  const job: Promise<void> = deliver(userId, payload)
    .catch((error) => console.warn("[PUSH_WARNING]", error))
    .finally(() => pending.delete(job));
  pending.add(job);
}

/** Usado pelo processo em segundo plano, que precisa esperar os envios antes de encerrar. */
export async function flushPush() {
  await Promise.all(pending);
}
