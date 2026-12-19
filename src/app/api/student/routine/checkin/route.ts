import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getStudentRoutine,
  upsertDailyCheckIn,
} from "@/modules/routine/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const checkInSchema = z.object({
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  mood: z.number().int().min(1).max(5),
  energyLevel: z.number().int().min(1).max(5),
  sleepQuality: z.number().int().min(1).max(5),
  sleepHours: z.number().min(0).max(24).nullable().optional(),
  fatigueLevel: z.number().int().min(1).max(5),
  muscleRecovery: z.number().int().min(1).max(5),
  motivationLevel: z.number().int().min(1).max(5),
  notes: z.string().max(500).nullable().optional(),
  shareWithTrainer: z.boolean().optional(),
  clientMutationId: z.string().min(1).max(120).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = checkInSchema.parse(body);

    const checkIn = await upsertDailyCheckIn(studentId, parsed);
    const routine = await getStudentRoutine(studentId, checkIn.localDate);
    return NextResponse.json({ checkIn, routine }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
