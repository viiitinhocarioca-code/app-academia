import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { buildWithingsAuthRedirect } from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const origin = new URL(req.url).origin;
    const authorizationUrl = buildWithingsAuthRedirect(studentId, user.id, origin);
    return NextResponse.json({ authorizationUrl });
  } catch (error) {
    return handleApiError(error);
  }
}
