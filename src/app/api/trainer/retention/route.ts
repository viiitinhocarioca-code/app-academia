import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getTrainerRetentionDashboard,
  updateRetentionConfig,
} from "@/modules/retention/service";
import {
  assertRole,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const configSchema = z.object({
  daysWithoutAccessAlert: z.number().int().min(1).max(90).optional(),
  daysWithoutWorkoutAlert: z.number().int().min(1).max(90).optional(),
  lowFrequencyMinPerWeek: z.number().int().min(1).max(14).optional(),
  planExpiringDaysAhead: z.number().int().min(1).max(60).optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const dashboard = await getTrainerRetentionDashboard(trainerId);
    return NextResponse.json(dashboard);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const body = await request.json();
    const parsed = configSchema.parse(body);

    await updateRetentionConfig(trainerId, user.id, parsed);
    const dashboard = await getTrainerRetentionDashboard(trainerId);
    return NextResponse.json(dashboard);
  } catch (error) {
    return handleApiError(error);
  }
}
