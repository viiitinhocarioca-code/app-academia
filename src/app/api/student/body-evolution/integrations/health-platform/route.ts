import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  configureHealthPlatform,
  ingestHealthPlatformBatch,
  revokeIntegration,
} from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const configSchema = z.object({
  provider: z.enum(["APPLE_HEALTHKIT", "ANDROID_HEALTH_CONNECT"]),
  selectedMetrics: z.array(z.string()).max(20),
  enabled: z.boolean(),
});

const batchSchema = z.object({
  provider: z.enum(["APPLE_HEALTHKIT", "ANDROID_HEALTH_CONNECT"]),
  records: z
    .array(
      z.object({
        externalMeasurementId: z.string().min(1).max(160),
        measuredAt: z.string(),
        weightKg: z.number().finite().min(15).max(450),
        heightCm: z.number().finite().min(50).max(260).nullable().optional(),
        deviceManufacturer: z.string().max(100).nullable().optional(),
        measurements: z
          .array(
            z.object({
              metricCode: z.string().min(1).max(60),
              value: z.number().finite(),
              unit: z.string().max(20).optional(),
              origin: z.enum(["MEASURED", "ESTIMATED", "CALCULATED", "MANUAL"]).optional(),
              manufacturerScaleTag: z.string().max(80).nullable().optional(),
            }),
          )
          .max(24)
          .optional(),
      }),
    )
    .max(200),
});

export async function PUT(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const parsed = configSchema.parse(await req.json());
    const integration = await configureHealthPlatform(studentId, parsed);
    return NextResponse.json({ integration });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const parsed = batchSchema.parse(await req.json());
    const result = await ingestHealthPlatformBatch(user, studentId, parsed);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { searchParams } = new URL(req.url);
    const provider = searchParams.get("provider");
    if (provider !== "APPLE_HEALTHKIT" && provider !== "ANDROID_HEALTH_CONNECT") {
      return NextResponse.json({ error: "Provedor inválido." }, { status: 400 });
    }
    const integration = await revokeIntegration(studentId, provider);
    return NextResponse.json({ integration });
  } catch (error) {
    return handleApiError(error);
  }
}
