import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { reportChatConversation } from "@/modules/chat/service";
import { requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  conversationId: z.string().min(1),
  reason: z.string().min(3).max(120),
  details: z.string().max(600).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = schema.parse(body);
    const report = await reportChatConversation({
      reporterId: user.id,
      ...parsed,
    });
    return NextResponse.json({ report }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
