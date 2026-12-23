import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createStudentFavoriteMeal,
  listStudentFavoriteMeals,
} from "@/modules/nutrition/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const createFavoriteSchema = z.object({
  mealPlanId: z.string().nullable().optional(),
  mealPlanMealId: z.string().nullable().optional(),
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
  name: z.string().min(1).max(100),
  modality: z.enum(["FIXED", "MULTIPLE_OPTIONS", "FLEXIBLE_GROUPS"]),
  selectedOptionId: z.string().nullable().optional(),
  selectedOptionName: z.string().nullable().optional(),
  selectionJson: z.record(z.string(), z.unknown()),
  totalsSnapshotJson: z
    .object({
      grams: z.number(),
      energyKcal: z.number(),
      carbsGrams: z.number(),
      proteinGrams: z.number(),
      fatGrams: z.number(),
      fiberGrams: z.number(),
      hasCompleteComposition: z.boolean(),
    })
    .nullable()
    .optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const favorites = await listStudentFavoriteMeals(studentId);
    return NextResponse.json({ favorites });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const parsed = createFavoriteSchema.parse(await request.json());
    const favorite = await createStudentFavoriteMeal(studentId, parsed);
    return NextResponse.json({ favorite }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
