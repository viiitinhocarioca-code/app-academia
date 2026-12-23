import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getOrInitWeighingSchedule,
  upsertWeighingSchedule,
} from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const scheduleSchema = z.object({
  enabled: z.boolean().optional(),
  frequency: z.enum(["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM"]).optional(),
  customIntervalDays: z.number().int().min(1).max(365).nullable().optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  timeOfDay: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  reminderEnabled: z.boolean().optional(),
  showHomeCard: z.boolean().optional(),
  homeCardMetricCodes: z.array(z.string()).max(3).optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const schedule = await getOrInitWeighingSchedule(studentId);
    return NextResponse.json({ schedule });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const parsed = scheduleSchema.parse(await req.json());
    const schedule = await upsertWeighingSchedule(studentId, parsed);
    return NextResponse.json({ schedule });
  } catch (error) {
    return handleApiError(error);
  }
}
