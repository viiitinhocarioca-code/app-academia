import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getNutritionistRetentionDashboard } from "@/modules/nutrition/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const data = await getNutritionistRetentionDashboard(nutritionistId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
