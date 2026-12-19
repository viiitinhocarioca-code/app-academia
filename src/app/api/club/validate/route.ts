import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { validateBenefitRedemptionByPartner } from "@/modules/club/service";
import { assertRole, HttpError, requireAuth } from "@/modules/tenant/guard";

const validateSchema = z.object({
  tokenCode: z.string().min(4).max(40),
  validationNote: z.string().max(200).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN", "MERCHANT", "TRAINER", "NUTRITIONIST"]);
    // M-05: rate limiting contra força bruta de códigos de benefício
    const rl = checkRateLimit(`club-validate:${user.id}`, 20, 5 * 60_000);
    if (!rl.allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Muitas tentativas de validação. Aguarde alguns minutos.");
    }
    const body = await request.json();
    const parsed = validateSchema.parse(body);
    const result = await validateBenefitRedemptionByPartner({
      actorUserId: user.id,
      actorRole: user.role,
      merchantId: user.merchantId ?? null,
      tokenCode: parsed.tokenCode,
      validationNote: parsed.validationNote,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
