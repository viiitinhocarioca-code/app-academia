import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { replyToRunningFeedback } from "@/modules/running/pro-service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

const schema = z.object({ reply: z.string().min(1).max(1000) });

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ feedbackId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const { feedbackId } = await context.params;
    const body = schema.parse(await request.json());
    const feedback = await replyToRunningFeedback(
      trainerId,
      feedbackId,
      user.id,
      body.reply,
    );
    return NextResponse.json({ feedback });
  } catch (error) {
    return handleApiError(error);
  }
}
