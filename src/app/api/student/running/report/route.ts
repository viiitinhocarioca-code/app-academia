import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentRunningReport } from "@/modules/running/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const report = await getStudentRunningReport(studentId);
    return NextResponse.json(report);
  } catch (error) {
    return handleApiError(error);
  }
}
