import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { authenticateBridge, ingestRecords, recordInput } from "@/modules/saude/devices";
import { isFeatureEnabled } from "@/modules/saude/flags";
import { HttpError } from "@/modules/tenant/guard";

/**
 * Entrada da ponte nativa (app iOS com HealthKit / app Android com Health Connect).
 * Autenticação por token de dispositivo (Bearer hb_...), nunca por cookie.
 * O app nativo envia só o que o usuário autorizou no sistema operacional.
 */
const body = z.object({ records: z.array(recordInput).min(1).max(1000) });

export async function POST(request: Request) {
  try {
    const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    const token = await authenticateBridge(bearer);
    const flag = token.provider === "APPLE_HEALTHKIT" ? "HEALTHKIT_BRIDGE" : "HEALTH_CONNECT_BRIDGE";
    if (!(await isFeatureEnabled(flag))) throw new HttpError(503, "BRIDGE_UNAVAILABLE", "Integração desativada.");
    if (!checkRateLimit(`bridge:${token.id}`, 60, 60_000).allowed) throw new HttpError(429, "RATE_LIMITED", "Muitas requisições.");
    const input = body.parse(await request.json());
    return NextResponse.json(await ingestRecords(token.studentId, token.provider, input.records, ["OWNER", "SHARE_WITH_AUTHORIZED"]));
  } catch (error) {
    return handleApiError(error);
  }
}
