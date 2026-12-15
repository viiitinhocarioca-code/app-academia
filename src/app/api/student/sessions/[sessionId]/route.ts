import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";
import { getStudentSessionDetail } from "@/modules/workouts/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const meta = await getRequestMeta();
    const { sessionId } = await context.params;

    const session = await getStudentSessionDetail({
      studentId,
      sessionId,
      actorUserId: user.id,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ session });
  } catch (error) {
    return handleApiError(error);
  }
}
