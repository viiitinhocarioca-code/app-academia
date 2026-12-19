import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentNutritionOverview } from "@/modules/nutrition/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const dateParam = request.nextUrl.searchParams.get("date") ?? undefined;
    const data = await getStudentNutritionOverview(studentId, dateParam);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
