import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getStudentRunningDashboard,
  recordManualRunningSession,
  startRunningSession,
} from "@/modules/running/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

import { RUNNING_WORKOUT_TYPES } from "@/modules/running/schemas";

const createRunningSessionSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("TIMER"),
    environment: z.enum(["STREET", "TREADMILL"]),
    workoutType: z.enum(RUNNING_WORKOUT_TYPES).optional(),
    scheduledWorkoutId: z.string().nullable().optional(),
    linkedWorkoutDayId: z.string().nullable().optional(),
    clientSessionUuid: z.string().min(1).max(120).optional(),
    notes: z.string().max(400).nullable().optional(),
  }),
  z.object({
    mode: z.literal("MANUAL"),
    environment: z.enum(["STREET", "TREADMILL"]),
    workoutType: z.enum(RUNNING_WORKOUT_TYPES).optional(),
    scheduledWorkoutId: z.string().nullable().optional(),
    localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    distanceKm: z.number().min(0.05).max(250),
    durationSeconds: z.number().int().min(10).max(43200),
    treadmillSpeedKmH: z.number().min(1).max(35).nullable().optional(),
    treadmillInclinePct: z.number().min(0).max(30).nullable().optional(),
    rpe: z.number().int().min(0).max(10).nullable().optional(),
    feedbackComment: z.string().max(400).nullable().optional(),
    linkedWorkoutDayId: z.string().nullable().optional(),
    clientSessionUuid: z.string().min(1).max(120).optional(),
    notes: z.string().max(400).nullable().optional(),
  }),
]);

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = createRunningSessionSchema.parse(body);

    const session =
      parsed.mode === "TIMER"
        ? await startRunningSession(studentId, {
            environment: parsed.environment,
            workoutType: parsed.workoutType,
            scheduledWorkoutId: parsed.scheduledWorkoutId,
            linkedWorkoutDayId: parsed.linkedWorkoutDayId,
            clientSessionUuid: parsed.clientSessionUuid,
            notes: parsed.notes,
          })
        : await recordManualRunningSession(studentId, {
            environment: parsed.environment,
            workoutType: parsed.workoutType,
            scheduledWorkoutId: parsed.scheduledWorkoutId,
            localDate: parsed.localDate,
            distanceKm: parsed.distanceKm,
            durationSeconds: parsed.durationSeconds,
            treadmillSpeedKmH: parsed.treadmillSpeedKmH,
            treadmillInclinePct: parsed.treadmillInclinePct,
            rpe: parsed.rpe,
            feedbackComment: parsed.feedbackComment,
            linkedWorkoutDayId: parsed.linkedWorkoutDayId,
            clientSessionUuid: parsed.clientSessionUuid,
            notes: parsed.notes,
          });

    const dashboard = await getStudentRunningDashboard(studentId);
    return NextResponse.json({ session, dashboard }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
