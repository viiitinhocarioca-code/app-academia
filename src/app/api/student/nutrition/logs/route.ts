import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { logStudentMeal } from "@/modules/nutrition/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const logMealSchema = z.object({
  mealPlanId: z.string().nullable().optional(),
  mealPlanMealId: z.string().nullable().optional(),
  mealTitleSnapshot: z.string().min(1).max(120),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  loggedTime: z.string().max(10).nullable().optional(),
  selectedOption: z.string().max(120).nullable().optional(),
  items: z.array(
    z.object({
      foodItemId: z.string().optional(),
      name: z.string().min(1),
      grams: z.number().min(0).max(5000),
    }),
  ),
  offPlanItems: z
    .array(
      z.object({
        name: z.string().min(1),
        grams: z.number().min(0).max(5000).optional(),
        notes: z.string().max(200).optional(),
      }),
    )
    .optional(),
  isPartial: z.boolean().optional(),
  notes: z.string().max(400).nullable().optional(),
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
