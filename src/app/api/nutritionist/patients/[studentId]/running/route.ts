import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getNutritionistPatientRunningSummary } from "@/modules/running/pro-service";
import {
  assertRole,
  getNutritionistScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["NUTRITIONIST"]);
    const nutritionistId = getNutritionistScopeId(user);
    const { studentId } = await context.params;
    const summary = await getNutritionistPatientRunningSummary(
      nutritionistId,
      studentId,
      user.id,
    );
    return NextResponse.json(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
