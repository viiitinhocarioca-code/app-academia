import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { deleteRaceGoal } from "@/modules/running/pro-service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ raceId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const { raceId } = await context.params;
    const result = await deleteRaceGoal(trainerId, raceId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
