import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentCheckInsForTrainer } from "@/modules/routine/service";
import {
  assertRole,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;

    const checkIns = await getStudentCheckInsForTrainer(trainerId, studentId, user.id);
    return NextResponse.json({ checkIns });
  } catch (error) {
    return handleApiError(error);
  }
}
