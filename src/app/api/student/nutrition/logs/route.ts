import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { logStudentMeal } from "@/modules/nutrition/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const itemSchema = z.object({
  foodItemId: z.string().optional(),
  groupId: z.string().optional(),
  groupLabel: z.string().optional(),
  name: z.string().min(1),
  unit: z.string().max(30).optional(),
  preparationState: z.string().max(30).nullable().optional(),
  grams: z.number().min(0).max(5000),
  prescribedGrams: z.number().min(0).max(5000).optional(),
  plannedGrams: z.number().min(0).max(5000).optional(),
  consumedGrams: z.number().min(0).max(5000).optional(),
  proportionPct: z.number().min(0).max(100).optional(),
  substitutedFrom: z.string().max(120).nullable().optional(),
  energyKcalPer100g: z.number().min(0).optional(),
  carbsPer100g: z.number().min(0).optional(),
  proteinPer100g: z.number().min(0).optional(),
  fatPer100g: z.number().min(0).optional(),
  fiberPer100g: z.number().min(0).optional(),
});

const logMealSchema = z.object({
  mealPlanId: z.string().nullable().optional(),
  mealPlanMealId: z.string().nullable().optional(),
  mealTitleSnapshot: z.string().min(1).max(120),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  loggedTime: z.string().max(10).nullable().optional(),
  selectedOption: z.string().max(120).nullable().optional(),
  status: z.enum(["PENDING", "BUILDING", "PARTIAL", "COMPLETED", "SKIPPED"]).optional(),
  items: z.array(itemSchema),
  offPlanItems: z
    .array(
      z.object({
        name: z.string().min(1),
        grams: z.number().min(0).max(5000).optional(),
        notes: z.string().max(200).optional(),
      }),
    )
    .optional(),
  substitutions: z
    .array(
      z.object({
        fromName: z.string().min(1),
        toName: z.string().min(1),
        fromFoodItemId: z.string().optional(),
        toFoodItemId: z.string().optional(),
        grams: z.number().min(0).max(5000).optional(),
        reason: z.string().max(200).optional(),
      }),
    )
    .optional(),
  isPartial: z.boolean().optional(),
  notes: z.string().max(400).nullable().optional(),
  repeatedFromLogId: z.string().nullable().optional(),
  favoriteId: z.string().nullable().optional(),
  replaceExistingForSlot: z.boolean().optional(),
  clientMutationId: z.string().max(120).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = logMealSchema.parse(body);

    const log = await logStudentMeal(studentId, parsed);
    return NextResponse.json({ log }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
