import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { revokeIntegration } from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function DELETE() {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const integration = await revokeIntegration(studentId, "WITHINGS");
    return NextResponse.json({ integration });
  } catch (error) {
    return handleApiError(error);
  }
}
