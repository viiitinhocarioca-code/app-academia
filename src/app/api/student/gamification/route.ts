import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { evaluateStudentGamification } from "@/modules/gamification/service";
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
    const data = await evaluateStudentGamification(studentId, { notify: true });
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
