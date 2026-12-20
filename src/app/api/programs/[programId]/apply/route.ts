import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { applyProgramToStudents } from "@/modules/programs/service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  studentIds: z.array(z.string().min(1)).min(1).max(100),
  publishImmediately: z.boolean().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ programId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const { programId } = await context.params;
    const body = await request.json();
    const parsed = schema.parse(body);
    const createdPlans = await applyProgramToStudents({
      actorUserId: user.id,
      trainerId,
      programId,
      studentIds: parsed.studentIds,
      publishImmediately: parsed.publishImmediately,
    });
    return NextResponse.json({ createdPlans }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
