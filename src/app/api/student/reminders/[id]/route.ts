import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  deleteRoutineReminder,
  getStudentReminderContext,
  snoozeRoutineReminder,
  updateRoutineReminder,
} from "@/modules/reminders/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const patchReminderSchema = z.object({
  snoozeMinutes: z.union([z.literal(5), z.literal(10), z.literal(15)]).optional(),
  activityType: z.enum(["WORKOUT", "HYDRATION", "MEAL", "SLEEP", "CHECK_IN", "HABIT"]).optional(),
  title: z.string().min(1).max(120).optional(),
  message: z.string().min(1).max(220).optional(),
  enabled: z.boolean().optional(),
  scheduleMode: z.enum(["FIXED_TIMES", "INTERVAL"]).optional(),
  times: z.array(z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/)).max(12).optional(),
  intervalMinutes: z.number().int().min(15).max(360).nullable().optional(),
  windowStartTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).nullable().optional(),
  windowEndTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).nullable().optional(),
  leadMinutes: z.number().int().min(0).max(120).optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  recurrence: z.enum(["ONCE", "DAILY", "WEEKLY"]).optional(),
  suppressIfCompleted: z.boolean().optional(),
  allowDuringQuietHours: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchReminderSchema.parse(body);

    const reminder = parsed.snoozeMinutes
      ? await snoozeRoutineReminder(studentId, id, parsed.snoozeMinutes)
      : await updateRoutineReminder(studentId, id, parsed);

    const state = await getStudentReminderContext(studentId);
    return NextResponse.json({ reminder, ...state });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { id } = await context.params;
    await deleteRoutineReminder(studentId, id);
    const state = await getStudentReminderContext(studentId);
    return NextResponse.json({ deleted: true, ...state });
  } catch (error) {
    return handleApiError(error);
  }
}
