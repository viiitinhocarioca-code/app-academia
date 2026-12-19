import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { updateConversationStatus } from "@/modules/chat/service";
import { requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  action: z.enum(["CLOSE", "REOPEN", "BLOCK", "UNBLOCK"]),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ conversationId: string }> },
) {
  try {
    const user = await requireAuth();
    const { conversationId } = await context.params;
    const body = await request.json();
    const { action } = schema.parse(body);
    const conversation = await updateConversationStatus({
      actorUserId: user.id,
      conversationId,
      action,
    });
    return NextResponse.json({ conversation });
  } catch (error) {
    return handleApiError(error);
  }
}
