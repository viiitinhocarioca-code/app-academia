import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { publishMealPlan } from "@/modules/nutrition/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ planId: string }> },
) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const { planId } = await context.params;
    const plan = await publishMealPlan(nutritionistId, planId, user.id);
    return NextResponse.json({ plan });
  } catch (error) {
    return handleApiError(error);
  }
}
