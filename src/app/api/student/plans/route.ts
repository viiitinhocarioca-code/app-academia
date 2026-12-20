import { publishDueScheduledPlans } from "@/modules/periodization/service";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentPlansData } from "@/modules/student/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    await publishDueScheduledPlans(undefined, studentId);
    const data = await getStudentPlansData(studentId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}