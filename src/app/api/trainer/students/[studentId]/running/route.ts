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

const WORKOUT_TYPES = [
  "CONTINUOUS",
  "DISTANCE",
  "DURATION",
  "RECOVERY",
  "LONG_RUN",
  "INTERVAL",
  "FARTLEK",
  "PROGRESSIVE",
  "TEMPO_RUN",
  "WALK",
  "RUN_WALK",
  "TREADMILL",
  "HYBRID",
] as const;

const stageSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["WARMUP", "RUN", "INTERVAL", "WALK", "RECOVERY", "COOLDOWN"]),
  label: z.string().min(1).max(120),
  distanceKm: z.number().min(0.05).max(100).nullable().optional(),
  durationSeconds: z.number().int().min(5).max(43200).nullable().optional(),
  targetPaceSecPerKm: z.number().int().min(120).max(1200).nullable().optional(),
  intensityLabel: z.string().max(60).nullable().optional(),
  repetitions: z.number().int().min(1).max(50).optional(),
  recoverySeconds: z.number().int().min(0).max(3600).nullable().optional(),
  notes: z.string().max(300).nullable().optional(),
});

const prescriptionSchema = z.object({
  title: z.string().max(120).nullable().optional(),
  goal: z.string().max(240).nullable().optional(),
  scheduledDate: z.string().max(20).nullable().optional(),
  workoutType: z.enum(WORKOUT_TYPES).optional(),
  dailyGoalKm: z.number().min(0.5).max(100),
  weeklyGoalKm: z.number().min(0.5).max(500),
  runDaysOfWeek: z.array(z.number().int().min(0).max(6)).max(7),
  restDaysOfWeek: z.array(z.number().int().min(0).max(6)).max(7),
  allowedEnvironment: z.enum(["STREET", "TREADMILL", "BOTH"]),
  expectedDurationMin: z.number().int().min(5).max(600).nullable().optional(),
  targetPaceSecPerKm: z.number().int().min(120).max(1200).nullable().optional(),
  paceMinSecPerKm: z.number().int().min(120).max(1200).nullable().optional(),
  paceMaxSecPerKm: z.number().int().min(120).max(1200).nullable().optional(),
  intensityLabel: z.string().max(80).nullable().optional(),
  targetRpe: z.number().int().min(1).max(10).nullable().optional(),
  stages: z.array(stageSchema).max(30).optional(),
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
