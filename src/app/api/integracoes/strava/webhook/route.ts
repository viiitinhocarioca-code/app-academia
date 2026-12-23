import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { stravaWebhookEvent } from "@/modules/saude/devices";

/**
 * Webhook do Strava. GET: validação da inscrição (verify_token). POST: evento — só aceito
 * com o subscription_id configurado; o corpo nunca é confiado como dado, apenas dispara sincronização.
 */
export async function GET(request: Request) {
  const p = new URL(request.url).searchParams;
  const expected = process.env.STRAVA_WEBHOOK_VERIFY_TOKEN ?? "";
  const given = p.get("hub.verify_token") ?? "";
  const ok =
    expected.length > 0 &&
    given.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (p.get("hub.mode") !== "subscribe" || !ok) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json({ "hub.challenge": p.get("hub.challenge") });
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!checkRateLimit(`strava-webhook:${ip}`, 120, 60_000).allowed) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  try {
    const event = (await request.json()) as Parameters<typeof stravaWebhookEvent>[0];
    await stravaWebhookEvent(event);
    return NextResponse.json({ ok: true });
  } catch {
    // Strava espera 200 rápido; eventos inválidos são ignorados sem detalhar o motivo.
    return NextResponse.json({ ok: true });
  }
}
