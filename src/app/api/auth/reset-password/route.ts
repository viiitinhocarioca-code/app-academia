import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { completePasswordReset } from "@/modules/workouts/service";

const schema = z.object({
  token: z.string().min(10, "Token inválido."),
  newPassword: z
    .string()
    .min(8, "A nova senha deve ter no mínimo 8 caracteres."),
});

export async function POST(request: Request) {
  try {
    const meta = await getRequestMeta();
    const rl = checkRateLimit(`reset:${meta.ipAddress ?? "local"}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas tentativas. Aguarde.", code: "RATE_LIMITED" },
        { status: 429 },
      );
    }

    const body = await request.json();
    const parsed = schema.parse(body);

    await completePasswordReset(
      parsed.token,
      parsed.newPassword,
      meta.ipAddress,
    );

    return NextResponse.json({
      ok: true,
      message: "Senha redefinida com sucesso. Faça login novamente.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
