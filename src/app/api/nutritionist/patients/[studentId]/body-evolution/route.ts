import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  assertHealthDataPermission,
  createBodyAssessment,
  getBodyEvolutionForNutritionist,
} from "@/modules/body-evolution/service";
import {
  assertNutritionistOwnsPatient,
  getNutritionistScopeId,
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
    const nutritionistId = getNutritionistScopeId(user);
    const { studentId } = await context.params;
    const data = await getBodyEvolutionForNutritionist(user, nutritionistId, studentId);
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
    const nutritionistId = getNutritionistScopeId(user);
    const { studentId } = await context.params;
    await assertNutritionistOwnsPatient(nutritionistId, studentId, user.id);
    await assertHealthDataPermission(studentId, "NUTRITIONIST", nutritionistId);

    const parsed = proCreateSchema.parse(await req.json());
    // Nota: nunca altera planos alimentares ou metas calóricas automaticamente.
    const result = await createBodyAssessment(user, studentId, {
      ...parsed,
      sourceType: "PROFESSIONAL_ASSESSMENT",
      measurementOrigin: "MEASURED",
      deviceManufacturer: "Consulta Nutricional",
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
