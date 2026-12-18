import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getTrainerStudentRunningOverview,
  upsertStudentRunningPrescription,
} from "@/modules/running/service";
import {
  assertRole,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const prescriptionSchema = z.object({
  dailyGoalKm: z.number().min(0.5).max(100),
  weeklyGoalKm: z.number().min(0.5).max(500),
  runDaysOfWeek: z.array(z.number().int().min(0).max(6)).max(7),
  restDaysOfWeek: z.array(z.number().int().min(0).max(6)).max(7),
  allowedEnvironment: z.enum(["STREET", "TREADMILL", "BOTH"]),
  expectedDurationMin: z.number().int().min(5).max(600).nullable().optional(),
  targetPaceSecPerKm: z.number().int().min(120).max(1200).nullable().optional(),
  allowMultipleSessions: z.boolean(),
  notes: z.string().max(500).nullable().optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;
    const overview = await getTrainerStudentRunningOverview(
      trainerId,
      studentId,
      user.id,
    );
    return NextResponse.json(overview);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;
    const body = await request.json();
    const parsed = prescriptionSchema.parse(body);

    await upsertStudentRunningPrescription(
      trainerId,
      studentId,
      user.id,
      parsed,
    );
    const overview = await getTrainerStudentRunningOverview(
      trainerId,
      studentId,
      user.id,
    );
    return NextResponse.json(overview);
  } catch (error) {
    return handleApiError(error);
  }
}
