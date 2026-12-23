import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { syncBleReading } from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const bleSyncSchema = z.object({
  bleDeviceId: z.string().min(1).max(160),
  deviceName: z.string().min(1).max(120),
  manufacturer: z.string().min(1).max(100),
  weightKg: z.number().finite().min(15).max(450),
  heightCm: z.number().finite().min(50).max(260).nullable().optional(),
  measuredAt: z.string().optional(),
  isSharedScale: z.boolean().optional(),
  measurements: z
    .array(
      z.object({
        metricCode: z.string().min(1).max(60),
        value: z.number().finite(),
        unit: z.string().max(20).optional(),
        origin: z.enum(["MEASURED", "ESTIMATED", "CALCULATED", "MANUAL"]).optional(),
        manufacturerScaleTag: z.string().max(80).nullable().optional(),
        rawPayloadKey: z.string().max(100).nullable().optional(),
      }),
    )
    .max(24)
    .optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const parsed = bleSyncSchema.parse(await req.json());
    const result = await syncBleReading(user, studentId, parsed);
    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
