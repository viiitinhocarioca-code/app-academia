import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { handlePolarWebhook } from "@/modules/activities/polar";

/**
 * Aviso automático da Polar (EXERCISE e PING). Assinatura HMAC-SHA256 do corpo bruto
 * no cabeçalho Polar-Webhook-Signature; o corpo é lido como texto antes de qualquer parse.
 */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconhecido";
  if (!checkRateLimit(`polar:webhook:${ip}`, 120, 60 * 1000).allowed) {
    return NextResponse.json({ error: "Muitas requisições." }, { status: 429 });
  }
  const raw = await request.text();
  const result = await handlePolarWebhook(raw, {
    event: request.headers.get("polar-webhook-event"),
    signature: request.headers.get("polar-webhook-signature"),
  });
  return NextResponse.json({ ok: result.status === 200 }, { status: result.status });
}
