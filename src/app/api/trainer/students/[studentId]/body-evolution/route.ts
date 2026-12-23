import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  assertHealthDataPermission,
  createBodyAssessment,
  getBodyEvolutionForTrainer,
} from "@/modules/body-evolution/service";
import {
  assertTrainerOwnsStudent,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const proCreateSchema = z.object({
  weightKg: z.number().finite().min(15).max(450),
  heightCm: z.number().finite().min(50).max(260).nullable().optional(),
  measuredAt: z.string().optional(),
  notes: z.string().max(1000).nullable().optional(),
  measurements: z
    .array(
      z.object({
        metricCode: z.string().min(1).max(60),
        value: z.number().finite(),
        unit: z.string().max(20).optional(),
        origin: z.enum(["MEASURED", "ESTIMATED", "CALCULATED", "MANUAL"]).optional(),
      }),
    )
    .max(24)
    .optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;
    const data = await getBodyEvolutionForTrainer(user, trainerId, studentId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;
    await assertTrainerOwnsStudent(trainerId, studentId, user.id);
    await assertHealthDataPermission(studentId, "TRAINER", trainerId);

    const parsed = proCreateSchema.parse(await req.json());
    const result = await createBodyAssessment(user, studentId, {
      ...parsed,
      sourceType: "PROFESSIONAL_ASSESSMENT",
      measurementOrigin: "MEASURED",
      deviceManufacturer: "Avaliação Profissional",
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
