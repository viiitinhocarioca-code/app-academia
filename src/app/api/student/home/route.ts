import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentHomeData } from "@/modules/student/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const data = await getStudentHomeData(studentId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
