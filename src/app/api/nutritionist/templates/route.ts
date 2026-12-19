import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createMealPlanTemplate,
  listMealPlanTemplates,
  type MealPlanMealInput,
} from "@/modules/nutrition/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

const templateSchema = z.object({
  name: z.string().min(2).max(120),
  goal: z.string().max(200).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  meals: z.array(z.record(z.string(), z.unknown())).min(1),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const templates = await listMealPlanTemplates(nutritionistId);
    return NextResponse.json({ templates });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const body = await request.json();
    const parsed = templateSchema.parse(body);
    const template = await createMealPlanTemplate(nutritionistId, {
      name: parsed.name,
      goal: parsed.goal,
      notes: parsed.notes,
      meals: parsed.meals as unknown as MealPlanMealInput[],
    });
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
