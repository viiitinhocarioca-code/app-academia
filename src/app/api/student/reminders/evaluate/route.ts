import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { evaluateDueRoutineReminders } from "@/modules/reminders/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

export async function POST() {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const result = await evaluateDueRoutineReminders(user);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
