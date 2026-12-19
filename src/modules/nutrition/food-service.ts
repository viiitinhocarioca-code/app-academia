import crypto from "node:crypto";
import type {
  FoodCategory,
  FoodPreparationState,
  Prisma,
  ShoppingCategory,
} from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";
import type { HouseholdMeasureSpec } from "./calculator";
import { ensureTacoFoodLibrarySeeded } from "./taco-seed";

export interface FoodItemDTO {
  id: string;
  slug: string;
  nutritionistId: string | null;
  name: string;
  synonyms: string[];
  category: FoodCategory;
  shoppingCategory: ShoppingCategory;
  preparationState: FoodPreparationState;
  sourceName: string;
  sourceAttribution: string | null;
  referenceGrams: number;
  energyKcal: number;
  carbsGrams: number;
  proteinGrams: number;
  fatGrams: number;
  fiberGrams: number | null;
  sodiumMg: number | null;
  householdMeasures: HouseholdMeasureSpec[];
  allergenTags: string[];
  intoleranceTags: string[];
  ingredientsList: string[];
  purchaseConversionFactor: number | null;
  imageUrl: string | null;
  notes: string | null;
  isFavorite?: boolean;
}

function parseMeasures(raw: unknown): HouseholdMeasureSpec[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (m): m is HouseholdMeasureSpec =>
        Boolean(
          m &&
            typeof m === "object" &&
            typeof (m as HouseholdMeasureSpec).label === "string" &&
            typeof (m as HouseholdMeasureSpec).grams === "number" &&
            (m as HouseholdMeasureSpec).grams > 0,
        ),
    )
    .map((m) => ({
      label: m.label.trim().slice(0, 60),
      grams: Number(m.grams),
      validated: Boolean(m.validated),
    }));
}

function serializeFood(
  row: {
    id: string;
    slug: string;
    nutritionistId: string | null;
    name: string;
    synonyms: string[];
    category: FoodCategory;
    shoppingCategory: ShoppingCategory;
    preparationState: FoodPreparationState;
    sourceName: string;
    sourceAttribution: string | null;
    referenceGrams: number;
    energyKcal: number;
    carbsGrams: number;
    proteinGrams: number;
    fatGrams: number;
    fiberGrams: number | null;
    sodiumMg: number | null;
    householdMeasuresJson: unknown;
    allergenTags: string[];
    intoleranceTags: string[];
    ingredientsList: string[];
    purchaseConversionFactor: number | null;
    imageUrl: string | null;
    notes: string | null;
  },
  favSet?: Set<string>,
): FoodItemDTO {
  return {
    id: row.id,
    slug: row.slug,
    nutritionistId: row.nutritionistId,
    name: row.name,
    synonyms: row.synonyms,
    category: row.category,
    shoppingCategory: row.shoppingCategory,
    preparationState: row.preparationState,
    sourceName: row.sourceName,
    sourceAttribution: row.sourceAttribution,
    referenceGrams: row.referenceGrams,
    energyKcal: row.energyKcal,
    carbsGrams: row.carbsGrams,
    proteinGrams: row.proteinGrams,
    fatGrams: row.fatGrams,
    fiberGrams: row.fiberGrams,
    sodiumMg: row.sodiumMg,
    householdMeasures: parseMeasures(row.householdMeasuresJson),
    allergenTags: row.allergenTags,
    intoleranceTags: row.intoleranceTags,
    ingredientsList: row.ingredientsList,
    purchaseConversionFactor: row.purchaseConversionFactor,
    imageUrl: row.imageUrl,
    notes: row.notes,
    isFavorite: favSet ? favSet.has(row.id) : false,
  };
}

export async function searchFoods(params: {
  nutritionistId?: string | null;
  query?: string;
  category?: FoodCategory;
  onlyCustom?: boolean;
  onlyFavorites?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const existingCount = await db.foodItem.count({
    where: { nutritionistId: null },
  });
  if (existingCount === 0) {
    await ensureTacoFoodLibrarySeeded();
  }

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(60, Math.max(1, params.pageSize ?? 24));
  const q = params.query?.trim();

  const favRows = params.nutritionistId
    ? await db.foodFavorite.findMany({
        where: { nutritionistId: params.nutritionistId },
        select: { foodItemId: true },
      })
    : [];
  const favSet = new Set(favRows.map((f) => f.foodItemId));

  const where: Prisma.FoodItemWhereInput = {
    isActive: true,
    ...(params.onlyCustom && params.nutritionistId
      ? { nutritionistId: params.nutritionistId }
      : params.nutritionistId
        ? { OR: [{ nutritionistId: null }, { nutritionistId: params.nutritionistId }] }
        : { nutritionistId: null }),
    ...(params.category ? { category: params.category } : {}),
    ...(params.onlyFavorites
      ? { id: { in: favSet.size > 0 ? Array.from(favSet) : ["__none__"] } }
      : {}),
    ...(q
      ? {
          AND: [
            {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { synonyms: { hasSome: [q.toLowerCase()] } },
              ],
            },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    db.foodItem.count({ where }),
    db.foodItem.findMany({
      where,
      orderBy: [{ name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: items.map((row) => serializeFood(row, favSet)),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function createCustomFoodItem(
  nutritionistId: string,
  input: {
    name: string;
    synonyms?: string[];
    category: FoodCategory;
    shoppingCategory?: ShoppingCategory;
    preparationState?: FoodPreparationState;
    sourceName: string;
    referenceGrams?: number;
    energyKcal: number;
    carbsGrams: number;
    proteinGrams: number;
    fatGrams: number;
    fiberGrams?: number | null;
    sodiumMg?: number | null;
    householdMeasures?: HouseholdMeasureSpec[];
    allergenTags?: string[];
    intoleranceTags?: string[];
    ingredientsList?: string[];
    purchaseConversionFactor?: number | null;
    notes?: string | null;
  },
): Promise<FoodItemDTO> {
  const baseSlug = input.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  const slug = `custom-${nutritionistId.slice(-6)}-${baseSlug}-${crypto.randomBytes(2).toString("hex")}`;

  const created = await db.foodItem.create({
    data: {
      nutritionistId,
      slug,
      name: input.name.trim().slice(0, 120),
      synonyms: (input.synonyms ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean),
      category: input.category,
      shoppingCategory: input.shoppingCategory ?? "OTHER",
      preparationState: input.preparationState ?? "PREPARED",
      sourceName: input.sourceName.trim().slice(0, 80),
      sourceAttribution: "Cadastro personalizado pelo nutricionista responsável",
      referenceGrams: input.referenceGrams && input.referenceGrams > 0 ? input.referenceGrams : 100,
      energyKcal: Math.max(0, input.energyKcal),
      carbsGrams: Math.max(0, input.carbsGrams),
      proteinGrams: Math.max(0, input.proteinGrams),
      fatGrams: Math.max(0, input.fatGrams),
      fiberGrams: input.fiberGrams ?? null,
      sodiumMg: input.sodiumMg ?? null,
      householdMeasuresJson: (input.householdMeasures ?? []) as unknown as Prisma.InputJsonValue,
      allergenTags: (input.allergenTags ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean),
      intoleranceTags: (input.intoleranceTags ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean),
      ingredientsList: (input.ingredientsList ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean),
      purchaseConversionFactor:
        input.purchaseConversionFactor && input.purchaseConversionFactor > 0
          ? input.purchaseConversionFactor
          : null,
      notes: input.notes?.trim().slice(0, 400) || null,
    },
  });

  return serializeFood(created);
}

export async function toggleFoodFavorite(nutritionistId: string, foodItemId: string) {
  const food = await db.foodItem.findUnique({ where: { id: foodItemId } });
  if (!food || (food.nutritionistId && food.nutritionistId !== nutritionistId)) {
    throw new HttpError(404, "FOOD_NOT_FOUND", "Alimento não encontrado.");
  }

  const existing = await db.foodFavorite.findUnique({
    where: {
      nutritionistId_foodItemId: { nutritionistId, foodItemId },
    },
  });
  if (existing) {
    await db.foodFavorite.delete({ where: { id: existing.id } });
    return { isFavorite: false };
  }
  await db.foodFavorite.create({
    data: { nutritionistId, foodItemId },
  });
  return { isFavorite: true };
}
