import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentRunningDashboard } from "@/modules/running/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const dateParam = request.nextUrl.searchParams.get("date") ?? undefined;
    const dashboard = await getStudentRunningDashboard(studentId, dateParam);
    return NextResponse.json(dashboard);
  } catch (error) {
    return handleApiError(error);
  }
}
