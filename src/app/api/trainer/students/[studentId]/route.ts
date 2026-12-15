import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import { getTrainerStudentDetail } from "@/modules/workouts/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { studentId } = await context.params;

    const student = await getTrainerStudentDetail({
      trainerId,
      studentId,
      actorUserId: user.id,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ student });
  } catch (error) {
    return handleApiError(error);
  }
}
