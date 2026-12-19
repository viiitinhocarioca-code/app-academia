import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildShoppingListFromEntries,
  calculateFlexibleGroupPortions,
  checkFoodSafetyWarnings,
  convertHouseholdMeasureToGrams,
  validateMealPlanRules,
  type FlexibleGroupSpec,
} from "../src/modules/nutrition/calculator";

const CARB_GROUP: FlexibleGroupSpec = {
  id: "carb",
  label: "Carboidratos",
  required: true,
  allowCombination: true,
  maxChoices: 2,
  roundingStepGrams: 5,
  options: [
    {
      foodItemId: "rice",
      name: "Arroz branco cozido",
      equivalentPortionGrams: 120,
      energyKcalPer100g: 128,
      carbsPer100g: 28.1,
      proteinPer100g: 2.5,
      fatPer100g: 0.2,
    },
    {
      foodItemId: "potato",
      name: "Batata inglesa cozida",
      equivalentPortionGrams: 200,
      energyKcalPer100g: 52,
      carbsPer100g: 11.9,
      proteinPer100g: 1.2,
      fatPer100g: 0,
    },
    {
      foodItemId: "sweet-potato",
      name: "Batata-doce cozida",
      equivalentPortionGrams: 150,
    },
  ],
};

describe("Fase 3 — Motor Determinístico de Nutrição", () => {
  it("calcula 50%/50% de 120g arroz + 200g batata como 60g + 100g (NUNCA divide peso médio)", () => {
    const res = calculateFlexibleGroupPortions(CARB_GROUP, [
      { foodItemId: "rice", proportionPct: 50 },
      { foodItemId: "potato", proportionPct: 50 },
    ]);
    assert.equal(res.ok, true);
    const rice = res.items.find((i) => i.foodItemId === "rice")!;
    const potato = res.items.find((i) => i.foodItemId === "potato")!;
    assert.equal(rice.exactGrams, 60);
    assert.equal(rice.roundedGrams, 60);
    assert.equal(potato.exactGrams, 100);
    assert.equal(potato.roundedGrams, 100);
    assert.notEqual(rice.roundedGrams, potato.roundedGrams);
    assert.equal(res.totalGrams, 160);
  });

  it("calcula 70%/30% com arredondamento transparente para múltiplo de 5g", () => {
    const res = calculateFlexibleGroupPortions(CARB_GROUP, [
      { foodItemId: "rice", proportionPct: 70 },
      { foodItemId: "potato", proportionPct: 30 },
    ]);
    assert.equal(res.ok, true);
    const rice = res.items.find((i) => i.foodItemId === "rice")!;
    const potato = res.items.find((i) => i.foodItemId === "potato")!;
    assert.equal(rice.exactGrams, 84);
    assert.equal(rice.roundedGrams, 85);
    assert.equal(potato.exactGrams, 60);
    assert.equal(potato.roundedGrams, 60);
  });

  it("rejeita soma de proporções diferente de 100%", () => {
    const res = calculateFlexibleGroupPortions(CARB_GROUP, [
      { foodItemId: "rice", proportionPct: 60 },
      { foodItemId: "potato", proportionPct: 30 },
    ]);
    assert.equal(res.ok, false);
    assert.equal(res.errorCode, "INVALID_PROPORTION_SUM");
  });

  it("rejeita alimento duplicado no mesmo grupo", () => {
    const res = calculateFlexibleGroupPortions(CARB_GROUP, [
      { foodItemId: "rice", proportionPct: 50 },
      { foodItemId: "rice", proportionPct: 50 },
    ]);
    assert.equal(res.ok, false);
    assert.equal(res.errorCode, "DUPLICATE_FOOD_SELECTION");
  });

  it("respeita allowCombination=false e maxChoices", () => {
    const singleGroup: FlexibleGroupSpec = {
      ...CARB_GROUP,
      allowCombination: false,
    };
    const r1 = calculateFlexibleGroupPortions(singleGroup, [
      { foodItemId: "rice", proportionPct: 50 },
      { foodItemId: "potato", proportionPct: 50 },
    ]);
    assert.equal(r1.ok, false);
    assert.equal(r1.errorCode, "COMBINATION_NOT_ALLOWED");

    const r2 = calculateFlexibleGroupPortions(CARB_GROUP, [
      { foodItemId: "rice", proportionPct: 40 },
      { foodItemId: "potato", proportionPct: 30 },
      { foodItemId: "sweet-potato", proportionPct: 30 },
    ]);
    assert.equal(r2.ok, false);
    assert.equal(r2.errorCode, "MAX_CHOICES_EXCEEDED");
  });

  it("rejeita alimento sem equivalentPortionGrams válido", () => {
    const brokenGroup: FlexibleGroupSpec = {
      ...CARB_GROUP,
      options: [{ foodItemId: "x", name: "Teste", equivalentPortionGrams: 0 }],
    };
    const res = calculateFlexibleGroupPortions(brokenGroup, [
      { foodItemId: "x", proportionPct: 100 },
    ]);
    assert.equal(res.ok, false);
  });

  it("converte medida caseira SOMENTE quando validated=true", () => {
    assert.equal(
      convertHouseholdMeasureToGrams(2, {
        label: "colher de sopa cheia",
        grams: 25,
        validated: true,
      }),
      50,
    );
    assert.equal(
      convertHouseholdMeasureToGrams(2, {
        label: "copo americano",
        grams: 200,
        validated: false,
      }),
      null,
    );
    assert.equal(convertHouseholdMeasureToGrams(1, null), null);
  });

  it("detecta alertas de alergia, intolerância e restrição alimentar", () => {
    const warnings = checkFoodSafetyWarnings(
      [
        {
          title: "Lanche",
          config: {
            fixedItems: [
              {
                foodItemId: "pb",
                name: "Pasta de amendoim integral",
                grams: 20,
                allergenTags: ["amendoim"],
              },
              {
                foodItemId: "milk",
                name: "Iogurte natural",
                grams: 170,
                intoleranceTags: ["lactose"],
              },
              {
                foodItemId: "chicken",
                name: "Peito de frango grelhado",
                grams: 150,
                ingredientsList: ["frango", "carne"],
              },
            ],
          },
        },
      ],
      {
        allergies: ["amendoim"],
        intolerances: ["lactose"],
        dietaryRestrictions: ["carne"],
      },
    );
    assert.equal(warnings.some((w) => w.reason === "ALLERGY"), true);
    assert.equal(warnings.some((w) => w.reason === "INTOLERANCE"), true);
    assert.equal(warnings.some((w) => w.reason === "RESTRICTION"), true);
  });

  it("valida regras do plano alimentar com 3 modalidades e rejeita erros", () => {
    const ok = validateMealPlanRules([
      {
        title: "Café",
        modality: "FIXED",
        config: { fixedItems: [{ foodItemId: "f1", name: "Ovos", grams: 120 }] },
      },
      {
        title: "Lanche",
        modality: "MULTIPLE_OPTIONS",
        config: {
          options: [
            {
              id: "a",
              name: "Opção A",
              items: [{ foodItemId: "f2", name: "Banana", grams: 100 }],
            },
          ],
        },
      },
      {
        title: "Almoço",
        modality: "FLEXIBLE_GROUPS",
        config: { groups: [CARB_GROUP] },
      },
    ]);
    assert.equal(ok.valid, true);

    const bad = validateMealPlanRules([
      {
        title: "Almoço Quebrado",
        modality: "FIXED",
        config: { fixedItems: [{ foodItemId: "f1", name: "Arroz", grams: 0 }] },
      },
    ]);
    assert.equal(bad.valid, false);
  });

  it("agrega lista de compras por período e aplica fator de conversão cru/cozido", () => {
    const list = buildShoppingListFromEntries(
      [
        {
          name: "Peito de frango grelhado",
          grams: 150,
          category: "PROTEINS",
          purchaseConversionFactor: 1.3,
        },
        {
          name: "Arroz branco cozido",
          grams: 120,
          category: "CEREALS",
          purchaseConversionFactor: 0.4,
        },
        {
          name: "Arroz branco cozido",
          grams: 120,
          category: "CEREALS",
          purchaseConversionFactor: 0.4,
        },
      ],
      7,
    );
    const chicken = list.find((i) => i.name.includes("frango"))!;
    const rice = list.find((i) => i.name.includes("Arroz"))!;
    assert.equal(chicken.consumedGrams, 1050);
    assert.equal(chicken.purchaseGrams, 1365);
    assert.equal(rice.consumedGrams, 1680);
    assert.equal(rice.purchaseGrams, 672);
  });
});
