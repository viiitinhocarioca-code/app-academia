import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { ingestExternalActivityFixture } from "@/modules/running/pro-service";
import { RUNNING_WORKOUT_TYPES } from "@/modules/running/schemas";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const importSchema = z.object({
  provider: z.enum([
    "STRAVA",
    "APPLE_WATCH",
    "APPLE_HEALTH",
    "GARMIN",
    "GALAXY_WATCH",
    "WEAR_OS",
    "HEALTH_CONNECT",
  ]),
  externalActivityId: z.string().min(1).max(160),
  deviceName: z.string().max(120).nullable().optional(),
  startedAt: z.string().min(10),
  distanceKm: z.number().min(0.05).max(250),
  durationSeconds: z.number().int().min(10).max(43200),
  movingDurationSeconds: z.number().int().min(10).max(43200).nullable().optional(),
  environment: z.enum(["STREET", "TREADMILL"]).optional(),
  workoutType: z.enum(RUNNING_WORKOUT_TYPES).optional(),
  elevationGainM: z.number().min(0).max(10000).nullable().optional(),
  physiological: z
    .object({
      caloriesActive: z.number().nullable().optional(),
      caloriesTotal: z.number().nullable().optional(),
      hrAvgBpm: z.number().nullable().optional(),
      hrMaxBpm: z.number().nullable().optional(),
      vo2MaxEstimated: z.number().nullable().optional(),
    })
    .nullable()
    .optional(),
  biomechanics: z
    .object({
      cadenceSpm: z.number().nullable().optional(),
      strideLengthM: z.number().nullable().optional(),
      verticalOscillationCm: z.number().nullable().optional(),
      groundContactTimeMs: z.number().nullable().optional(),
      powerWatts: z.number().nullable().optional(),
    })
    .nullable()
    .optional(),
  isTestFixture: z.boolean().default(true),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = importSchema.parse(await request.json());
    const result = await ingestExternalActivityFixture(studentId, body);
    return NextResponse.json({
      ...result,
      notice:
        "Endpoint de homologação da arquitetura Fase 5 (deduplicação/reconciliação). Nenhuma integração real com provedores externos está conectada nesta fase.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
