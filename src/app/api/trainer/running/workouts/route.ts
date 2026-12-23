import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createScheduledRunningWorkout,
  listTrainerScheduledWorkouts,
} from "@/modules/running/pro-service";
import {
  kmTargetSchema,
  RUNNING_WORKOUT_TYPES,
  stageSchema,
} from "@/modules/running/schemas";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  studentId: z.string().nullable().optional(),
  groupId: z.string().nullable().optional(),
  templateId: z.string().nullable().optional(),
  cycleName: z.string().max(120).nullable().optional(),
  title: z.string().min(2).max(120),
  goal: z.string().max(300).nullable().optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lockedUntilDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  rescheduleAllowed: z.boolean().optional(),
  workoutType: z.enum(RUNNING_WORKOUT_TYPES).default("CONTINUOUS"),
  allowedEnvironment: z.enum(["STREET", "TREADMILL", "BOTH"]).default("BOTH"),
  targetDistanceKm: z.number().min(0.1).max(200).nullable().optional(),
  estimatedDurationSec: z.number().int().min(30).max(43200).nullable().optional(),
  targetPaceSecPerKm: z.number().int().min(120).max(2400).nullable().optional(),
  paceMinSecPerKm: z.number().int().min(120).max(2400).nullable().optional(),
  paceMaxSecPerKm: z.number().int().min(120).max(2400).nullable().optional(),
  intensityLabel: z.string().max(80).nullable().optional(),
  targetRpe: z.number().int().min(0).max(10).nullable().optional(),
  stages: z.array(stageSchema).max(60).optional(),
  kmTargets: z.array(kmTargetSchema).max(50).optional(),
  notes: z.string().max(800).nullable().optional(),
  isRestDay: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const sp = request.nextUrl.searchParams;
    const workouts = await listTrainerScheduledWorkouts(trainerId, {
      studentId: sp.get("studentId") ?? undefined,
      startDate: sp.get("startDate") ?? undefined,
      endDate: sp.get("endDate") ?? undefined,
      cycleName: sp.get("cycleName") ?? undefined,
    });
    return NextResponse.json({ workouts });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const body = createSchema.parse(await request.json());
    const result = await createScheduledRunningWorkout(trainerId, user.id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
