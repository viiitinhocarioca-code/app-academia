import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import { getTrainerDashboardData } from "@/modules/trainer/service";

export async function GET() {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const dashboard = await getTrainerDashboardData(trainerId);
    return NextResponse.json(dashboard);
  } catch (error) {
    return handleApiError(error);
  }
}
