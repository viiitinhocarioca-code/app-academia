import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { listStudentNutritionHistory } from "@/modules/nutrition/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const sp = request.nextUrl.searchParams;
    const rawPeriod = sp.get("period");
    const period =
      rawPeriod === "day" || rawPeriod === "week" || rawPeriod === "month"
        ? rawPeriod
        : "week";
    const anchorDate = sp.get("date") ?? undefined;
    const data = await listStudentNutritionHistory(studentId, { period, anchorDate });
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
