import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createRoutineReminder,
  getStudentReminderContext,
} from "@/modules/reminders/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const createReminderSchema = z.object({
  activityType: z.enum(["WORKOUT", "HYDRATION", "MEAL", "SLEEP", "CHECK_IN", "HABIT"]),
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
  targetRefType: z.string().max(60).nullable().optional(),
  targetRefId: z.string().max(80).nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const context = await getStudentReminderContext(studentId);
    return NextResponse.json(context);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = createReminderSchema.parse(body);

    const reminder = await createRoutineReminder(user.id, studentId, parsed);
    const context = await getStudentReminderContext(studentId);
    return NextResponse.json({ reminder, ...context }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
