import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import { duplicateTrainerPlan } from "@/modules/trainer/service";

const duplicateSchema = z.object({
  targetStudentId: z.string().optional(),
  newName: z.string().min(2).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ planId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { planId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = duplicateSchema.parse(body);

    const plan = await duplicateTrainerPlan({
      trainerId,
      actorUserId: user.id,
      sourcePlanId: planId,
      targetStudentId: parsed.targetStudentId,
      newName: parsed.newName,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
