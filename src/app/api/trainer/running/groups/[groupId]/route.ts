import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  deleteRunningGroup,
  updateRunningGroupMembers,
} from "@/modules/running/pro-service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

const patchSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(400).nullable().optional(),
  targetLevel: z.string().max(60).nullable().optional(),
  defaultWeeklyKm: z.number().min(0).max(500).nullable().optional(),
  memberStudentIds: z.array(z.string()).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const { groupId } = await context.params;
    const body = patchSchema.parse(await request.json());
    const group = await updateRunningGroupMembers(trainerId, groupId, user.id, body);
    return NextResponse.json({ group });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const { groupId } = await context.params;
    const result = await deleteRunningGroup(trainerId, groupId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
