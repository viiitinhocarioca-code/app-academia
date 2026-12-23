export type ShoppingCategoryKey =
  | "PRODUCE"
  | "PROTEINS"
  | "CEREALS"
  | "DAIRY"
  | "GROCERY"
  | "OTHER";

export interface HouseholdMeasureSpec {
  label: string;
  grams: number;
  validated: boolean;
}

export interface AuthorizedSubstitutionSpec {
  foodItemId: string;
  foodSlug?: string | null;
  name: string;
  equivalentGrams: number;
  unitLabel?: string;
  preparationState?: string;
  imageUrl?: string | null;
  imageKey?: string | null;
  energyKcalPer100g?: number;
  carbsPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  fiberPer100g?: number;
}

export interface FlexibleFoodOptionSpec {
  foodItemId: string;
  foodSlug?: string | null;
  name: string;
  equivalentPortionGrams: number;
  unitLabel?: string;
  preparationState?: string;
  imageUrl?: string | null;
  imageKey?: string | null;
  minProportionPct?: number;
  maxProportionPct?: number;
  householdMeasure?: HouseholdMeasureSpec | null;
  shoppingCategory?: ShoppingCategoryKey;
  purchaseConversionFactor?: number | null;
  allergenTags?: string[];
  intoleranceTags?: string[];
  ingredientsList?: string[];
  energyKcalPer100g?: number;
  carbsPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  fiberPer100g?: number;
}

export interface FlexibleGroupSpec {
  id: string;
  label: string; // Ex.: Carboidratos, Proteínas, Legumes
  required: boolean;
  allowCombination: boolean;
  maxChoices: number;
  allowedProportionsPct?: number[]; // Ex.: [100], [50, 50], [70, 30]
  allowedSplits?: number[][]; // Ex.: [[50, 50], [25, 75], [75, 25]]
  roundingStepGrams?: number; // Ex.: 5g ou 1g
  minGramsPerItem?: number;
  maxGramsPerItem?: number;
  options: FlexibleFoodOptionSpec[];
}

export interface FlexibleSelectionItem {
  foodItemId: string;
  proportionPct: number;
}

export interface CalculatedPortionItem {
  foodItemId: string;
  name: string;
  unitLabel: string;
  preparationState: string | null;
  proportionPct: number;
  equivalentPortionGrams: number;
  exactGrams: number;
  roundedGrams: number;
  householdMeasureLabel: string | null;
  purchaseGrams: number | null;
  macros: {
    energyKcal: number;
    carbsGrams: number;
    proteinGrams: number;
    fatGrams: number;
    fiberGrams: number | null;
  } | null;
}

export interface FlexibleCalculationResult {
  ok: boolean;
  errorCode?: string;
  errorMessage?: string;
  items: CalculatedPortionItem[];
  totalGrams: number;
  totalMacros: {
    energyKcal: number;
    carbsGrams: number;
    proteinGrams: number;
    fatGrams: number;
    fiberGrams: number | null;
  } | null;
}

function roundToStep(value: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  return Math.round(value / safeStep) * safeStep;
}

/**
 * Converte medida caseira em gramas SOMENTE quando existe relação cadastrada e validada.
 */
export function convertHouseholdMeasureToGrams(
  quantity: number,
  measure?: HouseholdMeasureSpec | null,
): number | null {
  if (!measure || !measure.validated || !Number.isFinite(measure.grams) || measure.grams <= 0) {
    return null;
  }
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  return Number((quantity * measure.grams).toFixed(1));
}

/**
 * Motor determinístico de cálculo e combinação proporcional de alimentos por equivalência.
 * REGRA OBRIGATÓRIA:
 *   NUNCA divide o peso total igualmente entre alimentos distintos.
 *   Cada alimento recebe: equivalentPortionGrams * (proportionPct / 100).
 *
 * Exemplo de validação:
 *   Alimento A (120 g) + Alimento B (200 g) em 50% / 50%:
 *   -> A = 60 g, B = 100 g.
 */
export function calculateFlexibleGroupPortions(
  group: FlexibleGroupSpec,
  selections: FlexibleSelectionItem[],
): FlexibleCalculationResult {
  if (selections.length === 0) {
    if (group.required) {
      return {
        ok: false,
        errorCode: "GROUP_REQUIRED",
        errorMessage: `Selecione pelo menos uma opção no grupo "${group.label}".`,
        items: [],
        totalGrams: 0,
        totalMacros: null,
      };
    }
    return { ok: true, items: [], totalGrams: 0, totalMacros: null };
  }

  // Deduplica seleções repetidas do mesmo alimento
  const seen = new Set<string>();
  for (const sel of selections) {
    if (seen.has(sel.foodItemId)) {
      return {
        ok: false,
        errorCode: "DUPLICATE_FOOD_SELECTION",
        errorMessage: "O mesmo alimento foi selecionado mais de uma vez neste grupo.",
        items: [],
        totalGrams: 0,
        totalMacros: null,
      };
    }
    seen.add(sel.foodItemId);
  }

  if (!group.allowCombination && selections.length > 1) {
    return {
      ok: false,
      errorCode: "COMBINATION_NOT_ALLOWED",
      errorMessage: `O grupo "${group.label}" permite apenas 1 alimento por refeição.`,
      items: [],
      totalGrams: 0,
      totalMacros: null,
    };
  }

  const maxAllowed = Math.max(1, group.maxChoices || 1);
  if (selections.length > maxAllowed) {
    return {
      ok: false,
      errorCode: "MAX_CHOICES_EXCEEDED",
      errorMessage: `Máximo de ${maxAllowed} opção(ões) permitida(s) em "${group.label}".`,
      items: [],
      totalGrams: 0,
      totalMacros: null,
    };
  }

  // Soma das proporções deve fechar 100% (tolerância 0.01% para floats decimais)
  const sumPct = selections.reduce((acc, s) => acc + s.proportionPct, 0);
  if (Math.abs(sumPct - 100) > 0.01) {
    return {
      ok: false,
      errorCode: "INVALID_PROPORTION_SUM",
      errorMessage: `A soma das proporções deve ser 100% (atual: ${Number(sumPct.toFixed(2))}%).`,
      items: [],
      totalGrams: 0,
      totalMacros: null,
    };
  }

  // Quando o nutricionista define splits autorizados explícitos (ex.: [50,50], [25,75], [75,25]),
  // bloqueia proporções não autorizadas na combinação de múltiplos alimentos.
  if (
    selections.length > 1 &&
    Array.isArray(group.allowedSplits) &&
    group.allowedSplits.length > 0
  ) {
    const requestedSorted = [...selections]
      .map((s) => Math.round(s.proportionPct))
      .sort((a, b) => a - b);
    const matchesAllowed = group.allowedSplits.some((split) => {
      if (split.length !== requestedSorted.length) return false;
      const allowedSorted = [...split].map((v) => Math.round(v)).sort((a, b) => a - b);
      return allowedSorted.every((v, i) => v === requestedSorted[i]);
    });
    if (!matchesAllowed) {
      return {
        ok: false,
        errorCode: "PROPORTION_NOT_AUTHORIZED",
        errorMessage: `Proporção não autorizada em "${group.label}". Utilize apenas as divisões liberadas pelo nutricionista.`,
        items: [],
        totalGrams: 0,
        totalMacros: null,
      };
    }
  }

  const optionMap = new Map(group.options.map((o) => [o.foodItemId, o]));
  const step = group.roundingStepGrams && group.roundingStepGrams > 0 ? group.roundingStepGrams : 1;

  const calculated: CalculatedPortionItem[] = [];
  let sumKcal = 0;
  let sumCarbs = 0;
  let sumProtein = 0;
  let sumFat = 0;
  let sumFiber = 0;
  let hasMacros = true;
  let hasFiber = true;

  for (const sel of selections) {
    if (!Number.isFinite(sel.proportionPct) || sel.proportionPct <= 0 || sel.proportionPct > 100) {
      return {
        ok: false,
        errorCode: "INVALID_PROPORTION_VALUE",
        errorMessage: "Todas as proporções devem estar entre 0,01% e 100%.",
        items: [],
        totalGrams: 0,
        totalMacros: null,
      };
    }

    const opt = optionMap.get(sel.foodItemId);
    if (!opt) {
      return {
        ok: false,
        errorCode: "FOOD_NOT_ALLOWED",
        errorMessage: "Um dos alimentos escolhidos não está autorizado neste plano.",
        items: [],
        totalGrams: 0,
        totalMacros: null,
      };
    }

    if (!Number.isFinite(opt.equivalentPortionGrams) || opt.equivalentPortionGrams <= 0) {
      return {
        ok: false,
        errorCode: "MISSING_EQUIVALENCE",
        errorMessage: `Não há porção equivalente válida cadastrada para "${opt.name}".`,
        items: [],
        totalGrams: 0,
        totalMacros: null,
      };
    }

    if (opt.minProportionPct !== undefined && sel.proportionPct < opt.minProportionPct - 0.01) {
      return {
        ok: false,
        errorCode: "BELOW_MIN_PROPORTION",
        errorMessage: `"${opt.name}" exige no mínimo ${opt.minProportionPct}% da porção.`,
        items: [],
        totalGrams: 0,
        totalMacros: null,
      };
    }
    if (opt.maxProportionPct !== undefined && sel.proportionPct > opt.maxProportionPct + 0.01) {
      return {
        ok: false,
        errorCode: "ABOVE_MAX_PROPORTION",
        errorMessage: `"${opt.name}" permite no máximo ${opt.maxProportionPct}% da porção.`,
        items: [],
        totalGrams: 0,
        totalMacros: null,
      };
    }

    const exactGrams = Number(((opt.equivalentPortionGrams * sel.proportionPct) / 100).toFixed(2));
    const roundedGrams = Math.max(0, Number(roundToStep(exactGrams, step).toFixed(1)));

    if (group.minGramsPerItem !== undefined && roundedGrams < group.minGramsPerItem) {
      return {
        ok: false,
        errorCode: "BELOW_MIN_GRAMS",
        errorMessage: `Porção calculada de "${opt.name}" (${roundedGrams} g) está abaixo do limite mínimo (${group.minGramsPerItem} g).`,
        items: [],
        totalGrams: 0,
        totalMacros: null,
      };
    }
    if (group.maxGramsPerItem !== undefined && roundedGrams > group.maxGramsPerItem) {
      return {
        ok: false,
        errorCode: "ABOVE_MAX_GRAMS",
        errorMessage: `Porção calculada de "${opt.name}" (${roundedGrams} g) excede o limite máximo (${group.maxGramsPerItem} g).`,
        items: [],
        totalGrams: 0,
        totalMacros: null,
      };
    }

    const householdMeasureLabel =
      opt.householdMeasure &&
      opt.householdMeasure.validated &&
      opt.householdMeasure.grams > 0
        ? `${Number((roundedGrams / opt.householdMeasure.grams).toFixed(1))}x ${opt.householdMeasure.label}`
        : null;

    const purchaseGrams =
      opt.purchaseConversionFactor && opt.purchaseConversionFactor > 0
        ? Number((roundedGrams * opt.purchaseConversionFactor).toFixed(0))
        : null;

    let macros: CalculatedPortionItem["macros"] = null;
    if (
      opt.energyKcalPer100g !== undefined &&
      opt.carbsPer100g !== undefined &&
      opt.proteinPer100g !== undefined &&
      opt.fatPer100g !== undefined
    ) {
      const factor = roundedGrams / 100;
      const fiberVal =
        opt.fiberPer100g !== undefined && opt.fiberPer100g !== null
          ? Number((opt.fiberPer100g * factor).toFixed(1))
          : null;
      if (fiberVal !== null) {
        sumFiber += fiberVal;
      } else {
        hasFiber = false;
      }
      macros = {
        energyKcal: Number((opt.energyKcalPer100g * factor).toFixed(1)),
        carbsGrams: Number((opt.carbsPer100g * factor).toFixed(1)),
        proteinGrams: Number((opt.proteinPer100g * factor).toFixed(1)),
        fatGrams: Number((opt.fatPer100g * factor).toFixed(1)),
        fiberGrams: fiberVal,
      };
      sumKcal += macros.energyKcal;
      sumCarbs += macros.carbsGrams;
      sumProtein += macros.proteinGrams;
      sumFat += macros.fatGrams;
    } else {
      hasMacros = false;
      hasFiber = false;
    }

    calculated.push({
      foodItemId: opt.foodItemId,
      name: opt.name,
      unitLabel: opt.unitLabel ?? "g",
      preparationState: opt.preparationState ?? null,
      proportionPct: Number(sel.proportionPct.toFixed(2)),
      equivalentPortionGrams: opt.equivalentPortionGrams,
      exactGrams,
      roundedGrams,
      householdMeasureLabel,
      purchaseGrams,
      macros,
    });
  }

  const totalGrams = Number(
    calculated.reduce((acc, item) => acc + item.roundedGrams, 0).toFixed(1),
  );

  return {
    ok: true,
    items: calculated,
    totalGrams,
    totalMacros: hasMacros
      ? {
          energyKcal: Number(sumKcal.toFixed(1)),
          carbsGrams: Number(sumCarbs.toFixed(1)),
          proteinGrams: Number(sumProtein.toFixed(1)),
          fatGrams: Number(sumFat.toFixed(1)),
          fiberGrams: hasFiber ? Number(sumFiber.toFixed(1)) : null,
        }
      : null,
  };
}

export interface FixedFoodItemSpec {
  foodItemId: string;
  foodSlug?: string | null;
  name: string;
  grams: number;
  unitLabel?: string;
  preparationState?: string;
  imageUrl?: string | null;
  imageKey?: string | null;
  householdMeasureLabel?: string | null;
  prepNotes?: string | null;
  shoppingCategory?: ShoppingCategoryKey;
  purchaseConversionFactor?: number | null;
  allergenTags?: string[];
  intoleranceTags?: string[];
  ingredientsList?: string[];
  energyKcalPer100g?: number;
  carbsPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  fiberPer100g?: number;
  substitutions?: AuthorizedSubstitutionSpec[];
}

export interface MealOptionSpec {
  id: string;
  name: string;
  imageUrl?: string | null;
  imageKey?: string | null;
  prepInstructions?: string | null;
  items: FixedFoodItemSpec[];
}

export interface MealConfigSpec {
  fixedItems?: FixedFoodItemSpec[];
  options?: MealOptionSpec[];
  groups?: FlexibleGroupSpec[];
}

export interface FoodSafetyWarning {
  mealTitle: string;
  foodName: string;
  matchedTag: string;
  reason: "ALLERGY" | "INTOLERANCE" | "RESTRICTION";
  message: string;
}

function normalizeToken(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

/**
 * Checa alergias, intolerâncias e restrições cadastradas contra tags e ingredientes conhecidos.
 * IMPORTANTE: a ausência de alertas NÃO garante segurança clínica absoluta.
 */
export function checkFoodSafetyWarnings(
  meals: Array<{ title: string; config: MealConfigSpec }>,
  patientProfile: {
    allergies?: string[];
    intolerances?: string[];
    dietaryRestrictions?: string[];
  },
): FoodSafetyWarning[] {
  const warnings: FoodSafetyWarning[] = [];
  const allergies = (patientProfile.allergies ?? []).map(normalizeToken).filter(Boolean);
  const intolerances = (patientProfile.intolerances ?? []).map(normalizeToken).filter(Boolean);
  const restrictions = (patientProfile.dietaryRestrictions ?? [])
    .map(normalizeToken)
    .filter(Boolean);

  if (allergies.length === 0 && intolerances.length === 0 && restrictions.length === 0) {
    return warnings;
  }

  const scanItem = (
    mealTitle: string,
    item: {
      name: string;
      allergenTags?: string[];
      intoleranceTags?: string[];
      ingredientsList?: string[];
    },
  ) => {
    const haystack = [
      item.name,
      ...(item.allergenTags ?? []),
      ...(item.intoleranceTags ?? []),
      ...(item.ingredientsList ?? []),
    ]
      .map(normalizeToken)
      .filter(Boolean);

    for (const a of allergies) {
      if (haystack.some((t) => t.includes(a) || a.includes(t))) {
        warnings.push({
          mealTitle,
          foodName: item.name,
          matchedTag: a,
          reason: "ALLERGY",
          message: `Possível alérgeno "${a}" identificado em "${item.name}" (${mealTitle}).`,
        });
      }
    }
    for (const intol of intolerances) {
      if (haystack.some((t) => t.includes(intol) || intol.includes(t))) {
        warnings.push({
          mealTitle,
          foodName: item.name,
          matchedTag: intol,
          reason: "INTOLERANCE",
          message: `Possível intolerância "${intol}" identificada em "${item.name}" (${mealTitle}).`,
        });
      }
    }
    for (const r of restrictions) {
      if (haystack.some((t) => t.includes(r))) {
        warnings.push({
          mealTitle,
          foodName: item.name,
          matchedTag: r,
          reason: "RESTRICTION",
          message: `Restrição cadastrada "${r}" pode conflitar com "${item.name}" (${mealTitle}).`,
        });
      }
    }
  };

  for (const meal of meals) {
    for (const it of meal.config.fixedItems ?? []) scanItem(meal.title, it);
    for (const opt of meal.config.options ?? []) {
      for (const it of opt.items) scanItem(`${meal.title} (${opt.name})`, it);
    }
    for (const grp of meal.config.groups ?? []) {
      for (const opt of grp.options) scanItem(`${meal.title} (${grp.label})`, opt);
    }
  }

  return warnings;
}

export function validateMealPlanRules(
  meals: Array<{
    title: string;
    modality: "FIXED" | "MULTIPLE_OPTIONS" | "FLEXIBLE_GROUPS";
    config: MealConfigSpec;
  }>,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (meals.length === 0) {
    errors.push("O plano alimentar precisa conter pelo menos uma refeição.");
    return { valid: false, errors };
  }

  for (const meal of meals) {
    if (meal.modality === "FIXED") {
      if (!Array.isArray(meal.config?.fixedItems) || meal.config.fixedItems.length === 0) {
        errors.push(`A refeição fixa "${meal.title}" precisa ter ao menos um alimento.`);
      } else {
        for (const it of meal.config.fixedItems) {
          if (!Number.isFinite(it.grams) || it.grams <= 0) {
            errors.push(`Quantidade inválida para "${it.name}" em "${meal.title}".`);
          }
        }
      }
    } else if (meal.modality === "MULTIPLE_OPTIONS") {
      if (!Array.isArray(meal.config?.options) || meal.config.options.length === 0) {
        errors.push(`A refeição "${meal.title}" precisa de ao menos uma opção completa.`);
      } else {
        for (const opt of meal.config.options) {
          if (!Array.isArray(opt.items) || opt.items.length === 0) {
            errors.push(`A opção "${opt.name}" em "${meal.title}" precisa de ao menos um alimento.`);
          } else {
            for (const it of opt.items) {
              if (!Number.isFinite(it.grams) || it.grams <= 0) {
                errors.push(`Quantidade inválida para "${it.name}" na opção "${opt.name}".`);
              }
            }
          }
        }
      }
    } else if (meal.modality === "FLEXIBLE_GROUPS") {
      if (!Array.isArray(meal.config?.groups) || meal.config.groups.length === 0) {
        errors.push(`A refeição flexível "${meal.title}" precisa de ao menos um grupo alimentar.`);
      } else {
        for (const grp of meal.config.groups) {
          if (!Array.isArray(grp.options) || grp.options.length === 0) {
            errors.push(`O grupo "${grp.label}" em "${meal.title}" não possui alimentos permitidos.`);
            continue;
          }
          if (grp.roundingStepGrams !== undefined && (!Number.isFinite(grp.roundingStepGrams) || grp.roundingStepGrams <= 0)) {
            errors.push(`Passo de arredondamento inválido no grupo "${grp.label}".`);
          }
          if (grp.maxChoices !== undefined && (!Number.isFinite(grp.maxChoices) || grp.maxChoices < 1)) {
            errors.push(`Número máximo de escolhas inválido no grupo "${grp.label}".`);
          }
          const seenIds = new Set<string>();
          for (const opt of grp.options) {
            if (seenIds.has(opt.foodItemId)) {
              errors.push(`Alimento duplicado "${opt.name}" no grupo "${grp.label}".`);
            }
            seenIds.add(opt.foodItemId);
            if (!Number.isFinite(opt.equivalentPortionGrams) || opt.equivalentPortionGrams <= 0) {
              errors.push(
                `Porção equivalente inválida para "${opt.name}" no grupo "${grp.label}".`,
              );
            }
            if (
              opt.minProportionPct !== undefined &&
              opt.maxProportionPct !== undefined &&
              opt.minProportionPct > opt.maxProportionPct
            ) {
              errors.push(`Limites mínimo/máximo inválidos para "${opt.name}" no grupo "${grp.label}".`);
            }
          }
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export interface ShoppingListItemDTO {
  id: string;
  name: string;
  category: ShoppingCategoryKey;
  consumedGrams: number;
  purchaseGrams: number | null;
  displayLabel: string;
  checked: boolean;
  isManual: boolean;
}

export function buildShoppingListFromEntries(
  entries: Array<{
    name: string;
    grams: number;
    category: ShoppingCategoryKey;
    purchaseConversionFactor?: number | null;
  }>,
  daysCount: number,
): ShoppingListItemDTO[] {
  const safeDays = Math.max(1, Math.min(60, Math.round(daysCount)));
  const grouped = new Map<
    string,
    {
      name: string;
      category: ShoppingCategoryKey;
      consumedGrams: number;
      purchaseGrams: number | null;
      hasFactor: boolean;
    }
  >();

  for (const e of entries) {
    const key = `${e.category}:${normalizeToken(e.name)}`;
    const hasValidFactor = Boolean(e.purchaseConversionFactor && e.purchaseConversionFactor > 0);
    const prev = grouped.get(key) ?? {
      name: e.name,
      category: e.category,
      consumedGrams: 0,
      purchaseGrams: hasValidFactor ? 0 : null,
      hasFactor: hasValidFactor,
    };
    const addConsumed = Math.max(0, e.grams) * safeDays;
    prev.consumedGrams += addConsumed;
    if (prev.hasFactor && hasValidFactor) {
      prev.purchaseGrams =
        (prev.purchaseGrams ?? 0) + addConsumed * (e.purchaseConversionFactor as number);
    } else {
      // Se qualquer ocorrência mesclada não tiver fator, não exibe peso de compra parcial enganoso
      prev.hasFactor = false;
      prev.purchaseGrams = null;
    }
    grouped.set(key, prev);
  }

  const order: Record<ShoppingCategoryKey, number> = {
    PRODUCE: 0,
    PROTEINS: 1,
    CEREALS: 2,
    DAIRY: 3,
    GROCERY: 4,
    OTHER: 5,
  };

  return Array.from(grouped.entries())
    .map(([key, item]) => {
      const cGrams = Math.round(item.consumedGrams);
      const pGrams = item.hasFactor && item.purchaseGrams ? Math.round(item.purchaseGrams) : null;
      const formatKgOrG = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${g} g`);
      return {
        id: `auto-${key}`,
        name: item.name,
        category: item.category,
        consumedGrams: cGrams,
        purchaseGrams: pGrams,
        displayLabel: pGrams
          ? `${formatKgOrG(pGrams)} compra (${formatKgOrG(cGrams)} consumo)`
          : formatKgOrG(cGrams),
        checked: false,
        isManual: false,
      };
    })
    .sort((a, b) => order[a.category] - order[b.category] || a.name.localeCompare(b.name));
}

// ─── Nutrition V2: Prescrito vs Planejado vs Consumido & Validação ───

/**
 * Define se o aluno pode ajustar manualmente as gramas/quantidades da refeição.
 * Regra de produto: permitido apenas para Almoço (LUNCH) e Jantar (DINNER).
 * Nas demais refeições vale somente o que foi estipulado pelo nutricionista.
 */
export function allowsStudentGramAdjustment(
  slotType?: string | null,
  mealTitleFallback?: string | null,
): boolean {
  const normalizedSlot = slotType?.trim().toUpperCase();
  if (normalizedSlot) {
    return normalizedSlot === "LUNCH" || normalizedSlot === "DINNER";
  }
  if (!mealTitleFallback) return false;
  const normalizedTitle = mealTitleFallback
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return (
    normalizedTitle.includes("almoco") ||
    normalizedTitle.includes("jantar") ||
    normalizedTitle.includes("janta")
  );
}

export interface NutritionTotals {
  grams: number;
  energyKcal: number;
  carbsGrams: number;
  proteinGrams: number;
  fatGrams: number;
  fiberGrams: number;
  hasCompleteComposition: boolean;
}

export interface MealLogItemSpec {
  foodItemId?: string;
  foodSlug?: string | null;
  imageKey?: string | null;
  imageUrl?: string | null;
  groupId?: string;
  groupLabel?: string;
  name: string;
  unit?: string;
  unitLabel?: string;
  preparationState?: string | null;
  grams: number; // mantido para retrocompatibilidade = consumedGrams
  prescribedGrams?: number;
  plannedGrams?: number;
  consumedGrams?: number;
  proportionPct?: number;
  substitutedFrom?: string | null;
  energyKcalPer100g?: number;
  carbsPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  fiberPer100g?: number;
}

export function computeNutritionTotals(
  items: MealLogItemSpec[],
  mode: "prescribed" | "planned" | "consumed",
): NutritionTotals {
  let grams = 0;
  let energyKcal = 0;
  let carbsGrams = 0;
  let proteinGrams = 0;
  let fatGrams = 0;
  let fiberGrams = 0;
  let hasCompleteComposition = items.length > 0;

  for (const it of items) {
    const g =
      mode === "prescribed"
        ? it.prescribedGrams ?? it.grams
        : mode === "planned"
          ? it.plannedGrams ?? it.prescribedGrams ?? it.grams
          : it.consumedGrams ?? it.grams;
    const safeG = Number.isFinite(g) && g > 0 ? g : 0;
    grams += safeG;

    if (
      it.energyKcalPer100g !== undefined &&
      it.carbsPer100g !== undefined &&
      it.proteinPer100g !== undefined &&
      it.fatPer100g !== undefined
    ) {
      const f = safeG / 100;
      energyKcal += it.energyKcalPer100g * f;
      carbsGrams += it.carbsPer100g * f;
      proteinGrams += it.proteinPer100g * f;
      fatGrams += it.fatPer100g * f;
      if (it.fiberPer100g !== undefined) {
        fiberGrams += it.fiberPer100g * f;
      }
    } else {
      hasCompleteComposition = false;
    }
  }

  return {
    grams: Number(grams.toFixed(1)),
    energyKcal: Number(energyKcal.toFixed(1)),
    carbsGrams: Number(carbsGrams.toFixed(1)),
    proteinGrams: Number(proteinGrams.toFixed(1)),
    fatGrams: Number(fatGrams.toFixed(1)),
    fiberGrams: Number(fiberGrams.toFixed(1)),
    hasCompleteComposition,
  };
}

export interface MealBuilderPlateResult {
  ok: boolean;
  errors: string[];
  items: MealLogItemSpec[];
  groupResults: Record<string, FlexibleCalculationResult>;
  totals: NutritionTotals;
}

export function calculateMealBuilderPlate(
  groups: FlexibleGroupSpec[],
  selectionsByGroup: Record<string, FlexibleSelectionItem[]>,
): MealBuilderPlateResult {
  const errors: string[] = [];
  const items: MealLogItemSpec[] = [];
  const groupResults: Record<string, FlexibleCalculationResult> = {};

  for (const grp of groups) {
    const sels = selectionsByGroup[grp.id] ?? [];
    const res = calculateFlexibleGroupPortions(grp, sels);
    groupResults[grp.id] = res;
    if (!res.ok) {
      if (res.errorMessage) errors.push(res.errorMessage);
      continue;
    }
    const optMap = new Map(grp.options.map((o) => [o.foodItemId, o]));
    for (const calc of res.items) {
      const opt = optMap.get(calc.foodItemId);
      items.push({
        foodItemId: calc.foodItemId,
        groupId: grp.id,
        groupLabel: grp.label,
        name: calc.name,
        unit: calc.unitLabel,
        preparationState: calc.preparationState,
        grams: calc.roundedGrams,
        prescribedGrams: calc.roundedGrams,
        plannedGrams: calc.roundedGrams,
        consumedGrams: calc.roundedGrams,
        proportionPct: calc.proportionPct,
        energyKcalPer100g: opt?.energyKcalPer100g,
        carbsPer100g: opt?.carbsPer100g,
        proteinPer100g: opt?.proteinPer100g,
        fatPer100g: opt?.fatPer100g,
        fiberPer100g: opt?.fiberPer100g,
      });
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    items,
    groupResults,
    totals: computeNutritionTotals(items, "prescribed"),
  };
}

export interface RepeatValidationResult {
  valid: boolean;
  versionChanged: boolean;
  reasons: string[];
}

export function validatePlateAgainstActiveMeal(
  saved: {
    planVersion?: number | null;
    modality?: string;
    selectedOptionId?: string | null;
    items: Array<{
      foodItemId?: string;
      groupId?: string;
      name: string;
      proportionPct?: number;
      substitutedFrom?: string | null;
    }>;
  },
  activeMeal: {
    modality: "FIXED" | "MULTIPLE_OPTIONS" | "FLEXIBLE_GROUPS";
    config: MealConfigSpec;
  },
  activePlanVersion: number,
): RepeatValidationResult {
  const reasons: string[] = [];
  const versionChanged =
    saved.planVersion !== undefined &&
    saved.planVersion !== null &&
    saved.planVersion !== activePlanVersion;

  if (saved.modality && saved.modality !== activeMeal.modality) {
    reasons.push("A modalidade desta refeição foi alterada no plano alimentar vigente.");
    return { valid: false, versionChanged, reasons };
  }

  if (activeMeal.modality === "FIXED") {
    const allowedItems = activeMeal.config.fixedItems ?? [];
    for (const item of saved.items) {
      const match = allowedItems.find(
        (a) =>
          (item.foodItemId && a.foodItemId === item.foodItemId) ||
          normalizeToken(a.name) === normalizeToken(item.name) ||
          a.substitutions?.some(
            (sub) =>
              (item.foodItemId && sub.foodItemId === item.foodItemId) ||
              normalizeToken(sub.name) === normalizeToken(item.name),
          ),
      );
      if (!match) {
        reasons.push(`"${item.name}" não está mais autorizado nesta refeição.`);
      }
    }
  } else if (activeMeal.modality === "MULTIPLE_OPTIONS") {
    const options = activeMeal.config.options ?? [];
    const matchedOption = saved.selectedOptionId
      ? options.find((o) => o.id === saved.selectedOptionId)
      : null;
    const pool = matchedOption
      ? matchedOption.items
      : options.flatMap((o) => o.items);
    if (saved.selectedOptionId && !matchedOption) {
      reasons.push("A opção anteriormente escolhida não existe mais no plano vigente.");
    } else {
      for (const item of saved.items) {
        const match = pool.find(
          (a) =>
            (item.foodItemId && a.foodItemId === item.foodItemId) ||
            normalizeToken(a.name) === normalizeToken(item.name) ||
            a.substitutions?.some(
              (sub) =>
                (item.foodItemId && sub.foodItemId === item.foodItemId) ||
                normalizeToken(sub.name) === normalizeToken(item.name),
            ),
        );
        if (!match) {
          reasons.push(`"${item.name}" não está mais liberado nesta opção.`);
        }
      }
    }
  } else if (activeMeal.modality === "FLEXIBLE_GROUPS") {
    const groups = activeMeal.config.groups ?? [];
    const byGroup = new Map<string, FlexibleSelectionItem[]>();

    for (const item of saved.items) {
      const grp = item.groupId
        ? groups.find((g) => g.id === item.groupId)
        : groups.find((g) =>
            g.options.some(
              (o) =>
                (item.foodItemId && o.foodItemId === item.foodItemId) ||
                normalizeToken(o.name) === normalizeToken(item.name),
            ),
          );
      if (!grp) {
        reasons.push(`"${item.name}" não pertence a nenhum grupo liberado no plano atual.`);
        continue;
      }
      const opt = grp.options.find(
        (o) =>
          (item.foodItemId && o.foodItemId === item.foodItemId) ||
          normalizeToken(o.name) === normalizeToken(item.name),
      );
      if (!opt) {
        reasons.push(`"${item.name}" não está mais autorizado no grupo "${grp.label}".`);
        continue;
      }
      const list = byGroup.get(grp.id) ?? [];
      list.push({
        foodItemId: opt.foodItemId,
        proportionPct: item.proportionPct ?? 100,
      });
      byGroup.set(grp.id, list);
    }

    for (const [grpId, sels] of byGroup.entries()) {
      const grp = groups.find((g) => g.id === grpId)!;
      const calc = calculateFlexibleGroupPortions(grp, sels);
      if (!calc.ok && calc.errorMessage) {
        reasons.push(calc.errorMessage);
      }
    }
  }

  return {
    valid: reasons.length === 0,
    versionChanged,
    reasons,
  };
}
