import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getOrCreateConversation,
  listChatConversations,
} from "@/modules/chat/service";
import { requireAuth } from "@/modules/tenant/guard";

const startSchema = z.object({
  targetUserId: z.string().min(1),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const raw = (request.nextUrl.searchParams.get("filter") ?? "ALL").toUpperCase();
    const valid = new Set(["ALL", "UNREAD", "STUDENT", "PATIENT", "LEAD"]);
    const filter = valid.has(raw)
      ? (raw as "ALL" | "UNREAD" | "STUDENT" | "PATIENT" | "LEAD")
      : "ALL";
    const conversations = await listChatConversations(user.id, filter);
    return NextResponse.json({ conversations });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const { targetUserId } = startSchema.parse(body);
    const conversation = await getOrCreateConversation(user.id, targetUserId);
    return NextResponse.json({ conversation }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
