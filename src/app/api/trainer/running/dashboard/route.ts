import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getRunningCoachingDashboard } from "@/modules/running/pro-service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const data = await getRunningCoachingDashboard(trainerId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
