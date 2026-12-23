import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { deleteScheduledWorkout } from "@/modules/running/pro-service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ workoutId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const { workoutId } = await context.params;
    const result = await deleteScheduledWorkout(trainerId, workoutId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
