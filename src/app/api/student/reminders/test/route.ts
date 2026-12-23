import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { sendTestRoutineReminder } from "@/modules/reminders/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const testSchema = z.object({
  reminderId: z.string().min(1).max(80).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const body = await request.json().catch(() => ({}));
    const parsed = testSchema.parse(body);
    const result = await sendTestRoutineReminder(user, parsed.reminderId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
