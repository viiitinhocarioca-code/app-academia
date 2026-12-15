import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentProfileData } from "@/modules/student/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const data = await getStudentProfileData(studentId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
