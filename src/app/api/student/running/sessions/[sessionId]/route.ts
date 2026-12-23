import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getStudentRunningDashboard,
  updateRunningSession,
} from "@/modules/running/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

import { executedStageSchema } from "@/modules/running/schemas";

const routePointSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(500),
  timestampMs: z.number(),
  altitudeMeters: z.number().nullable(),
  cumulativeMeters: z.number().min(0),
  gapBeforePoint: z.boolean().optional(),
});

const splitSchema = z.object({
  kmNumber: z.number().int().min(1),
  splitSeconds: z.number().int().min(1),
  cumulativeActiveSeconds: z.number().int().min(1),
  paceSecPerKm: z.number().int().min(1),
});

const patchSessionSchema = z.object({
  action: z.enum([
    "PAUSE",
    "RESUME",
    "FINISH",
    "CANCEL",
    "UPDATE_PRIVACY",
    "DELETE_LOCATION_HISTORY",
  ]),
  distanceKm: z.number().min(0.05).max(250).optional(),
  durationSeconds: z.number().int().min(1).max(43200).optional(),
  activeDurationSeconds: z.number().int().min(0).max(43200).optional(),
  autoPausedSeconds: z.number().int().min(0).max(43200).optional(),
  treadmillSpeedKmH: z.number().min(1).max(35).nullable().optional(),
  treadmillInclinePct: z.number().min(0).max(30).nullable().optional(),
  elevationGainM: z.number().min(0).max(10000).nullable().optional(),
  routePoints: z.array(routePointSchema).max(15000).nullable().optional(),
  splits: z.array(splitSchema).max(100).optional(),
  dataQualityFlag: z.enum(["COMPLETE", "PARTIAL_GPS_GAP"]).optional(),
  rpe: z.number().int().min(0).max(10).nullable().optional(),
  feedbackComment: z.string().max(400).nullable().optional(),
  routePrivate: z.boolean().optional(),
  hideStartEndOnShare: z.boolean().optional(),
  shareWithNutritionist: z.boolean().optional(),
  stageTimes: z
    .object({
      warmupSec: z.number().int().min(0),
      walkSec: z.number().int().min(0),
      runSec: z.number().int().min(0),
      sprintSec: z.number().int().min(0),
      recoverySec: z.number().int().min(0),
      restSec: z.number().int().min(0),
      cooldownSec: z.number().int().min(0),
    })
    .nullable()
    .optional(),
  executedStages: z.array(executedStageSchema).max(200).optional(),
  notes: z.string().max(400).nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { sessionId } = await context.params;
    const body = await request.json();
    const parsed = patchSessionSchema.parse(body);

    const session = await updateRunningSession(
      studentId,
      sessionId,
      parsed.action,
      {
        distanceKm: parsed.distanceKm,
        durationSeconds: parsed.durationSeconds,
        activeDurationSeconds: parsed.activeDurationSeconds,
        autoPausedSeconds: parsed.autoPausedSeconds,
        treadmillSpeedKmH: parsed.treadmillSpeedKmH,
        treadmillInclinePct: parsed.treadmillInclinePct,
        elevationGainM: parsed.elevationGainM,
        routePoints: parsed.routePoints,
        splits: parsed.splits,
        dataQualityFlag: parsed.dataQualityFlag,
        rpe: parsed.rpe,
        feedbackComment: parsed.feedbackComment,
        routePrivate: parsed.routePrivate,
        hideStartEndOnShare: parsed.hideStartEndOnShare,
        shareWithNutritionist: parsed.shareWithNutritionist,
        stageTimes: parsed.stageTimes,
        executedStages: parsed.executedStages,
        notes: parsed.notes,
      },
    );
    const dashboard = await getStudentRunningDashboard(studentId);
    return NextResponse.json({ session, dashboard });
  } catch (error) {
    return handleApiError(error);
  }
}
