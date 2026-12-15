import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta, setSessionCookie } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { activateStudentAccount } from "@/modules/workouts/service";

const schema = z.object({
  token: z.string().min(10, "Token de convite inválido."),
  password: z.string().min(8, "A senha deve ter pelo menos 8 caracteres."),
  lgpdConsentAccepted: z.boolean(),
});

export async function POST(request: Request) {
  try {
    const meta = await getRequestMeta();
    const rl = checkRateLimit(`activate:${meta.ipAddress ?? "local"}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas tentativas. Aguarde.", code: "RATE_LIMITED" },
        { status: 429 },
      );
    }

    const body = await request.json();
    const parsed = schema.parse(body);

    const { user, rawToken, expiresAt } = await activateStudentAccount({
      token: parsed.token,
      password: parsed.password,
      lgpdConsentAccepted: parsed.lgpdConsentAccepted,
      meta,
    });

    await setSessionCookie(rawToken, expiresAt);

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
