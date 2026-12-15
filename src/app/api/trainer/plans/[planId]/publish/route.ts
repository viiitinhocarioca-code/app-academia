import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import { publishTrainerPlan } from "@/modules/trainer/service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ planId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { planId } = await context.params;

    const plan = await publishTrainerPlan({
      trainerId,
      actorUserId: user.id,
      planId,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ plan });
  } catch (error) {
    return handleApiError(error);
  }
}
