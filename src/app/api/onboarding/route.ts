import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  completeOnboardingStep,
  DEFAULT_ONBOARDING_STEPS,
  getOnboardingProgress,
} from "@/modules/referrals/service";
import { HttpError, requireAuth } from "@/modules/tenant/guard";

const patchSchema = z.object({
  roleKey: z.enum(["TRAINER", "NUTRITIONIST", "MERCHANT", "ORGANIZATION"]),
  stepKey: z.string().min(1).max(60),
  completed: z.boolean(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const roleKey = (request.nextUrl.searchParams.get("roleKey") ?? user.role).toUpperCase();
    const progress = await getOnboardingProgress(user.id, roleKey);
    return NextResponse.json(progress);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    // L-09: valida stepKey contra a lista oficial da modalidade
    const validSteps = DEFAULT_ONBOARDING_STEPS[parsed.roleKey] ?? [];
    if (!validSteps.some((s) => s.key === parsed.stepKey)) {
      throw new HttpError(400, "INVALID_ONBOARDING_STEP", "Etapa de onboarding inválida.");
    }
    await completeOnboardingStep(user.id, parsed.roleKey, parsed.stepKey, parsed.completed);
    const progress = await getOnboardingProgress(user.id, parsed.roleKey);
    return NextResponse.json(progress);
  } catch (error) {
    return handleApiError(error);
  }
}
