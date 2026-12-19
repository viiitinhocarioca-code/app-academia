import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { FoodCategory } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/api-utils";
import {
  createCustomFoodItem,
  searchFoods,
} from "@/modules/nutrition/food-service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

const createFoodSchema = z.object({
  name: z.string().min(2).max(120),
  synonyms: z.array(z.string()).optional(),
  category: z.enum([
    "CEREAL",
    "CARB",
    "PROTEIN",
    "FRUIT",
    "VEGETABLE",
    "LEGUME",
    "DAIRY",
    "FAT",
    "BEVERAGE",
    "INDUSTRIALIZED",
    "PREPARATION",
    "OTHER",
  ]),
  shoppingCategory: z
    .enum(["PRODUCE", "PROTEINS", "CEREALS", "DAIRY", "GROCERY", "OTHER"])
    .optional(),
  preparationState: z
    .enum(["RAW", "COOKED", "GRILLED", "BAKED", "BOILED", "ROASTED", "FRESH", "PREPARED"])
    .optional(),
  sourceName: z.string().min(2).max(80),
  referenceGrams: z.number().positive().optional(),
  energyKcal: z.number().min(0),
  carbsGrams: z.number().min(0),
  proteinGrams: z.number().min(0),
  fatGrams: z.number().min(0),
  fiberGrams: z.number().min(0).nullable().optional(),
  sodiumMg: z.number().min(0).nullable().optional(),
  householdMeasures: z
    .array(
      z.object({
        label: z.string().min(1),
        grams: z.number().positive(),
        validated: z.boolean(),
      }),
    )
    .optional(),
  allergenTags: z.array(z.string()).optional(),
  intoleranceTags: z.array(z.string()).optional(),
  ingredientsList: z.array(z.string()).optional(),
  purchaseConversionFactor: z.number().positive().nullable().optional(),
  notes: z.string().max(400).nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const sp = request.nextUrl.searchParams;
    const category = (sp.get("category") || undefined) as FoodCategory | undefined;
    const result = await searchFoods({
      nutritionistId,
      query: sp.get("q") || undefined,
      category,
      onlyCustom: sp.get("custom") === "1",
      onlyFavorites: sp.get("favorites") === "1",
      page: Number(sp.get("page") || 1),
      pageSize: Number(sp.get("pageSize") || 24),
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const body = await request.json();
    const parsed = createFoodSchema.parse(body);
    const food = await createCustomFoodItem(nutritionistId, parsed);
    return NextResponse.json({ food }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
