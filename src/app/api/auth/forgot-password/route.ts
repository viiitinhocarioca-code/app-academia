import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { requestPasswordReset } from "@/modules/workouts/service";

const schema = z.object({
  email: z.string().email("Informe um e-mail válido."),
});

export async function POST(request: Request) {
  try {
    const meta = await getRequestMeta();
    const rl = checkRateLimit(`forgot:${meta.ipAddress ?? "local"}`, 5, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: "Limite de solicitações atingido. Tente novamente em instantes.",
          code: "RATE_LIMITED",
        },
        { status: 429 },
      );
    }

    const body = await request.json();
    const { email } = schema.parse(body);

    const result = await requestPasswordReset(email, meta.ipAddress);

    return NextResponse.json({
      ok: true,
      message:
        "Se o e-mail estiver cadastrado e ativo, você receberá instruções de recuperação.",
      // Apenas em ambiente de desenvolvimento para facilitar testes locais sem servidor SMTP
      ...(process.env.NODE_ENV !== "production" && result.rawToken
        ? { devPreviewToken: result.rawToken }
        : {}),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
