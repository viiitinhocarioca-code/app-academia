import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listConversationMessages,
  sendChatMessage,
} from "@/modules/chat/service";
import { requireAuth } from "@/modules/tenant/guard";

const sendSchema = z.object({
  body: z.string().min(1).max(2000),
  attachmentUrl: z.string().max(500).nullable().optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ conversationId: string }> },
) {
  try {
    const user = await requireAuth();
    const { conversationId } = await context.params;
    const data = await listConversationMessages(user.id, conversationId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ conversationId: string }> },
) {
  try {
    const user = await requireAuth();
    const { conversationId } = await context.params;
    const body = await request.json();
    const parsed = sendSchema.parse(body);
    const message = await sendChatMessage({
      senderUserId: user.id,
      conversationId,
      ...parsed,
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
