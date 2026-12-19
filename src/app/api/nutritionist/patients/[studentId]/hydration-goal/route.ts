import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { updatePatientHydrationGoalByNutritionist } from "@/modules/nutrition/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  dailyTargetMl: z.number().int().min(500).max(8000),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const { studentId } = await context.params;
    const body = await request.json();
    const parsed = schema.parse(body);

    const goal = await updatePatientHydrationGoalByNutritionist(
      nutritionistId,
      studentId,
      user.id,
      parsed.dailyTargetMl,
    );
    return NextResponse.json({ goal });
  } catch (error) {
    return handleApiError(error);
  }
}
