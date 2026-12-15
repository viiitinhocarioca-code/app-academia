import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta, setSessionCookie } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { authenticateUser } from "@/modules/workouts/service";

const loginSchema = z.object({
  email: z.string().email("Informe um e-mail válido."),
  password: z.string().min(6, "A senha deve ter pelo menos 6 caracteres."),
});

export async function POST(request: Request) {
  try {
    const meta = await getRequestMeta();
    const rateKey = `login:${meta.ipAddress ?? "local"}`;
    const rl = checkRateLimit(rateKey, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: "Muitas tentativas de login. Aguarde alguns segundos.",
          code: "RATE_LIMITED",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        },
      );
    }

    const body = await request.json();
    const parsed = loginSchema.parse(body);

    const { user, rawToken, expiresAt } = await authenticateUser(
      parsed.email,
      parsed.password,
      meta,
    );

    await setSessionCookie(rawToken, expiresAt);

    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
