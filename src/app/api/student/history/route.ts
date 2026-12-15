import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentHistory } from "@/modules/student/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const sessions = await getStudentHistory(studentId);
    return NextResponse.json({ sessions });
  } catch (error) {
    return handleApiError(error);
  }
}
