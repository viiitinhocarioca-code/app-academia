import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { syncWithingsNow } from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function POST() {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const result = await syncWithingsNow({ id: user.id, role: user.role }, studentId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
