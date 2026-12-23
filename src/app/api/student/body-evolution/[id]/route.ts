import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  deleteBodyAssessment,
  getBodyAssessmentDetail,
  updateBodyAssessment,
} from "@/modules/body-evolution/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const measurementSchema = z.object({
  metricCode: z.string().min(1).max(60),
  value: z.number().finite(),
  unit: z.string().max(20).optional(),
  origin: z.enum(["MEASURED", "ESTIMATED", "CALCULATED", "MANUAL"]).optional(),
  manufacturerScaleTag: z.string().max(80).nullable().optional(),
});

const patchSchema = z.object({
  weightKg: z.number().finite().min(15).max(450).optional(),
  heightCm: z.number().finite().min(50).max(260).nullable().optional(),
  measuredAt: z.string().optional(),
  notes: z.string().max(1000).nullable().optional(),
  connectedDeviceId: z.string().nullable().optional(),
  confirmMeasurement: z.boolean().optional(),
  measurements: z.array(measurementSchema).max(24).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT", "TRAINER", "NUTRITIONIST", "ADMIN"]);
    const { id } = await context.params;
    const data = await getBodyAssessmentDetail(user, id);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT", "TRAINER", "NUTRITIONIST", "ADMIN"]);
    const { id } = await context.params;
    const parsed = patchSchema.parse(await req.json());
    const updated = await updateBodyAssessment(user, id, parsed);
    return NextResponse.json({ assessment: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT", "ADMIN"]);
    const { id } = await context.params;
    const res = await deleteBodyAssessment(user, id);
    return NextResponse.json(res);
  } catch (error) {
    return handleApiError(error);
  }
}
