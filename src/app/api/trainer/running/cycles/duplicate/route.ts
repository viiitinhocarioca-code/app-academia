import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { duplicateRunningCycle } from "@/modules/running/pro-service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  studentId: z.string().min(1),
  sourceCycleName: z.string().max(120).nullable().optional(),
  targetCycleName: z.string().min(2).max(120),
  shiftDays: z.number().int().min(-365).max(365),
  lockUntilScheduledDate: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const body = schema.parse(await request.json());
    const result = await duplicateRunningCycle(trainerId, user.id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
