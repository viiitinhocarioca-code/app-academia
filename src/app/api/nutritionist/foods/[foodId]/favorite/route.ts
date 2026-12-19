import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { toggleFoodFavorite } from "@/modules/nutrition/food-service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ foodId: string }> },
) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const { foodId } = await context.params;
    const result = await toggleFoodFavorite(nutritionistId, foodId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
