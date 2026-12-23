import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getRunnerMonthlyDashboard } from "@/modules/running/pro-service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const month = request.nextUrl.searchParams.get("month") ?? undefined;
    const data = await getRunnerMonthlyDashboard(studentId, month);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
