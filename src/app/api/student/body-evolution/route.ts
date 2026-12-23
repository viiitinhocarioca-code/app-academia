import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import type { EvolutionPeriodFilter } from "@/modules/body-evolution/contracts";
import {
  createBodyAssessment,
  getStudentBodyEvolutionOverview,
} from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const measurementSchema = z.object({
  metricCode: z.string().min(1).max(60),
  value: z.number().finite(),
  unit: z.string().max(20).optional(),
  origin: z.enum(["MEASURED", "ESTIMATED", "CALCULATED", "MANUAL"]).optional(),
  manufacturerScaleTag: z.string().max(80).nullable().optional(),
  rawPayloadKey: z.string().max(100).nullable().optional(),
});

const createAssessmentSchema = z.object({
  weightKg: z.number().finite().min(15).max(450),
  heightCm: z.number().finite().min(50).max(260).nullable().optional(),
  measuredAt: z.string().optional(),
  sourceType: z
    .enum([
      "MANUAL_SIMPLE",
      "MANUAL_COMPLETE",
      "PROFESSIONAL_ASSESSMENT",
      "BLUETOOTH_SCALE",
      "WITHINGS_API",
      "APPLE_HEALTHKIT",
      "ANDROID_HEALTH_CONNECT",
      "GARMIN_API",
      "OTHER_API",
    ])
    .optional(),
  measurementOrigin: z.enum(["MEASURED", "ESTIMATED", "CALCULATED", "MANUAL"]).optional(),
  deviceManufacturer: z.string().max(100).nullable().optional(),
  deviceModel: z.string().max(100).nullable().optional(),
  connectedDeviceId: z.string().nullable().optional(),
  externalMeasurementId: z.string().max(160).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  measurements: z.array(measurementSchema).max(24).optional(),
});

const ALLOWED_PERIODS: EvolutionPeriodFilter[] = [
  "7d",
  "30d",
  "90d",
  "6m",
  "1y",
  "all",
  "custom",
];

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { searchParams } = new URL(req.url);
    const rawPeriod = searchParams.get("period") as EvolutionPeriodFilter | null;
    const period =
      rawPeriod && ALLOWED_PERIODS.includes(rawPeriod) ? rawPeriod : "90d";

    const data = await getStudentBodyEvolutionOverview(studentId, {
      period,
      customStart: searchParams.get("startDate"),
      customEnd: searchParams.get("endDate"),
      metricCode: searchParams.get("metricCode"),
    });
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const parsed = createAssessmentSchema.parse(await req.json());
    const result = await createBodyAssessment(user, studentId, parsed);
    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
