import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  publishPhysicalAssessment,
  updatePhysicalAssessment,
} from "@/modules/assessments/service";
import {
  assertRole,
  assertTrainerOwnsStudent,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const patchSchema = z.object({
  assessmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  nextAssessmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  status: z.enum(["DRAFT", "IN_REVIEW"]).optional(),
  weightKg: z.number().min(20).max(400).nullable().optional(),
  heightCm: z.number().min(80).max(260).nullable().optional(),
  goal: z.string().max(300).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  measurementUnit: z.string().max(10).optional(),
  methodology: z.string().max(160).nullable().optional(),
  measurements: z.record(z.string(), z.number().nullable()).optional(),
  composition: z
    .object({
      bodyFatPercent: z.number().min(1).max(75).nullable().optional(),
      fatMassKg: z.number().min(0).max(250).nullable().optional(),
      leanMassKg: z.number().min(0).max(250).nullable().optional(),
      muscleMassKg: z.number().min(0).max(200).nullable().optional(),
      bodyWaterPercent: z.number().min(10).max(90).nullable().optional(),
      source: z.enum(["MEASURED", "ESTIMATED", "SELF_REPORTED"]).default("MEASURED"),
      formulaUsed: z.string().max(120).nullable().optional(),
      bioimpedanceJson: z.record(z.string(), z.unknown()).nullable().optional(),
      skinfoldsMmJson: z.record(z.string(), z.unknown()).nullable().optional(),
    })
    .optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ studentId: string; assessmentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId, assessmentId } = await context.params;
    await assertTrainerOwnsStudent(trainerId, studentId, user.id);

    const body = await request.json();
    const parsed = patchSchema.parse(body);
    const assessment = await updatePhysicalAssessment(
      trainerId,
      assessmentId,
      user.id,
      parsed,
      studentId,
    );
    return NextResponse.json({ assessment });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ studentId: string; assessmentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId, assessmentId } = await context.params;
    await assertTrainerOwnsStudent(trainerId, studentId, user.id);

    const assessment = await publishPhysicalAssessment(
      trainerId,
      assessmentId,
      user.id,
      studentId,
    );
    return NextResponse.json({ assessment });
  } catch (error) {
    return handleApiError(error);
  }
}
