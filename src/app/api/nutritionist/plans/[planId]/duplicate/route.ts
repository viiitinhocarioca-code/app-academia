import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { duplicateMealPlan } from "@/modules/nutrition/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

const dupSchema = z.object({
  targetStudentId: z.string().min(1),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ planId: string }> },
) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const { planId } = await context.params;
    const body = await request.json();
    const parsed = dupSchema.parse(body);

    const plan = await duplicateMealPlan(
      nutritionistId,
      planId,
      parsed.targetStudentId,
      user.id,
    );
    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
