import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { createMealPlan, type MealPlanMealInput } from "@/modules/nutrition/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

const planSchema = z.object({
  studentId: z.string().min(1),
  name: z.string().min(2).max(140),
  goal: z.string().max(200).nullable().optional(),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  generalGuidelines: z.string().max(2000).nullable().optional(),
  restrictions: z.array(z.string()).optional(),
  targets: z.record(z.string(), z.unknown()).optional(),
  showCaloriesToStudent: z.boolean().optional(),
  showMacrosToStudent: z.boolean().optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
  meals: z
    .array(
      z.object({
        slotType: z.enum([
          "BREAKFAST",
          "MORNING_SNACK",
          "LUNCH",
          "AFTERNOON_SNACK",
          "PRE_WORKOUT",
          "POST_WORKOUT",
          "DINNER",
          "SUPPER",
          "CUSTOM",
        ]),
        title: z.string().min(1).max(100),
        scheduledTime: z.string().max(10).nullable().optional(),
        orderIndex: z.number().int().min(0),
        modality: z.enum(["FIXED", "MULTIPLE_OPTIONS", "FLEXIBLE_GROUPS"]),
        notes: z.string().max(1000).nullable().optional(),
        config: z.record(z.string(), z.unknown()),
      }),
    )
    .min(1),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const body = await request.json();
    const parsed = planSchema.parse(body);

    const result = await createMealPlan(nutritionistId, user.id, {
      ...parsed,
      meals: parsed.meals as unknown as MealPlanMealInput[],
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
