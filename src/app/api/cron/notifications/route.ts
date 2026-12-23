import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { sha256 } from "@/lib/crypto";
import { runNotificationTick } from "@/modules/push/tick";

/** Chamado por um agendador a cada minuto: Authorization: Bearer CRON_SECRET. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (
    !secret ||
    secret.length < 24 ||
    !crypto.timingSafeEqual(Buffer.from(sha256(given)), Buffer.from(sha256(secret)))
  ) {
    return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  }
  try {
    return NextResponse.json(await runNotificationTick());
  } catch (error) {
    return handleApiError(error);
  }
}
