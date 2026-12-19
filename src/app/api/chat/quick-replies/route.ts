import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { createQuickReply, listQuickReplies } from "@/modules/chat/service";
import { requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  title: z.string().min(1).max(60),
  body: z.string().min(1).max(600),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const replies = await listQuickReplies(user.id);
    return NextResponse.json({ replies });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = schema.parse(body);
    const reply = await createQuickReply(user.id, parsed.title, parsed.body);
    return NextResponse.json({ reply }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
