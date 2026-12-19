import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getNutritionistPatientDetail } from "@/modules/nutrition/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const { studentId } = await context.params;
    const detail = await getNutritionistPatientDetail(nutritionistId, studentId, user.id);
    return NextResponse.json(detail);
  } catch (error) {
    return handleApiError(error);
  }
}
