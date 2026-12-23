import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createRunningGroup,
  listRunningGroups,
} from "@/modules/running/pro-service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(400).nullable().optional(),
  targetLevel: z.string().max(60).nullable().optional(),
  defaultWeeklyKm: z.number().min(0).max(500).nullable().optional(),
  memberStudentIds: z.array(z.string()).optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const groups = await listRunningGroups(trainerId);
    return NextResponse.json({ groups });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const body = createSchema.parse(await request.json());
    const group = await createRunningGroup(trainerId, user.id, body);
    return NextResponse.json({ group }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
