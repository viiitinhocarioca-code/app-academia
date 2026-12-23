import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { resolveRunningAlert } from "@/modules/running/pro-service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ alertId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const { alertId } = await context.params;
    const alert = await resolveRunningAlert(trainerId, alertId, user.id);
    return NextResponse.json({ alert });
  } catch (error) {
    return handleApiError(error);
  }
}
