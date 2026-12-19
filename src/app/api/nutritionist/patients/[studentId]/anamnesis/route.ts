import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { upsertNutritionAnamnesis } from "@/modules/nutrition/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

const anamnesisSchema = z.object({
  goals: z.string().max(500).nullable().optional(),
  eatingHabits: z.string().max(1500).nullable().optional(),
  dailyRoutine: z.string().max(1500).nullable().optional(),
  mealTimesJson: z.array(z.object({ label: z.string(), time: z.string() })).optional(),
  foodPreferences: z.string().max(1000).nullable().optional(),
  foodAversions: z.string().max(1000).nullable().optional(),
  dietaryRestrictions: z.array(z.string()).optional(),
  allergies: z.array(z.string()).optional(),
  intolerances: z.array(z.string()).optional(),
  clinicalNotes: z.string().max(1500).nullable().optional(),
  medicationsSupplements: z.string().max(1000).nullable().optional(),
  professionalNotes: z.string().max(1500).nullable().optional(),
  customQuestionsJson: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .optional(),
});

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const { studentId } = await context.params;
    const body = await request.json();
    const parsed = anamnesisSchema.parse(body);

    const anamnesis = await upsertNutritionAnamnesis(
      nutritionistId,
      studentId,
      user.id,
      parsed,
    );
    return NextResponse.json({ anamnesis });
  } catch (error) {
    return handleApiError(error);
  }
}
