import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { listNutritionistPatients } from "@/modules/nutrition/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const patients = await listNutritionistPatients(nutritionistId);
    return NextResponse.json({ patients });
  } catch (error) {
    return handleApiError(error);
  }
}
