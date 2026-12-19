import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { updateEventParticipation } from "@/modules/events/service";
import { requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  status: z.enum(["INTERESTED", "CONFIRMED", "CANCELLED"]),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ eventId: string }> },
) {
  try {
    const user = await requireAuth();
    const { eventId } = await context.params;
    const body = await request.json();
    const { status } = schema.parse(body);
    const participation = await updateEventParticipation({
      eventId,
      userId: user.id,
      studentId: user.studentId,
      status,
    });
    return NextResponse.json({ participation });
  } catch (error) {
    return handleApiError(error);
  }
}
