import "dotenv/config";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { db } from "../src/lib/db";
import {
  formatFoodQuantity,
  resolveNutritionImage,
} from "../src/modules/nutrition/media-catalog";
import {
  allowsStudentGramAdjustment,
  calculateFlexibleGroupPortions,
  calculateMealBuilderPlate,
  computeNutritionTotals,
  validatePlateAgainstActiveMeal,
  type FlexibleGroupSpec,
} from "../src/modules/nutrition/calculator";
import {
  createStudentFavoriteMeal,
  deleteStudentFavoriteMeal,
  deleteStudentMealLog,
  getStudentNutritionOverview,
  listStudentNutritionHistory,
  logStudentMeal,
  updateStudentMealLog,
  validateRepeatOrFavorite,
} from "../src/modules/nutrition/service";

const CARB_GRP: FlexibleGroupSpec = {
  id: "carb",
  label: "Carboidratos",
  required: true,
  allowCombination: true,
  maxChoices: 2,
  allowedSplits: [
    [50, 50],
    [25, 75],
    [75, 25],
  ],
  roundingStepGrams: 5,
  options: [
    {
      foodItemId: "f-rice",
      name: "Arroz branco cozido",
      equivalentPortionGrams: 120,
      energyKcalPer100g: 128,
      carbsPer100g: 28.1,
      proteinPer100g: 2.5,
      fatPer100g: 0.2,
      fiberPer100g: 1.6,
    },
    {
      foodItemId: "f-sweet-potato",
      name: "Batata-doce cozida",
      equivalentPortionGrams: 160,
      energyKcalPer100g: 77,
      carbsPer100g: 18.4,
      proteinPer100g: 0.6,
      fatPer100g: 0.1,
      fiberPer100g: 2.2,
    },
  ],
};

const PROTEIN_GRP: FlexibleGroupSpec = {
  id: "protein",
  label: "Proteínas",
  required: true,
  allowCombination: false,
  maxChoices: 1,
  roundingStepGrams: 5,
  options: [
    {
      foodItemId: "f-chicken",
      name: "Peito de frango grelhado",
      equivalentPortionGrams: 140,
      energyKcalPer100g: 159,
      carbsPer100g: 0,
      proteinPer100g: 32,
      fatPer100g: 2.5,
      fiberPer100g: 0,
    },
  ],
};

const VEGGIE_GRP: FlexibleGroupSpec = {
  id: "veggie",
  label: "Legumes",
  required: true,
  allowCombination: false,
  maxChoices: 1,
  roundingStepGrams: 5,
  options: [
    {
      foodItemId: "f-broccoli",
      name: "Brócolis cozido",
      equivalentPortionGrams: 90,
      energyKcalPer100g: 25,
      carbsPer100g: 4.4,
      proteinPer100g: 2.1,
      fatPer100g: 0.5,
      fiberPer100g: 3.4,
    },
  ],
};

describe("Nutrição V2 — Meal Builder, Equivalência, Consumo Real e Persistência", () => {
  it("1. Seleção de um único carboidrato retorna porção integral (120g) + fibra real", () => {
    const res = calculateFlexibleGroupPortions(CARB_GRP, [
      { foodItemId: "f-rice", proportionPct: 100 },
    ]);
    assert.equal(res.ok, true);
    assert.equal(res.items[0].roundedGrams, 120);
    assert.ok(res.totalMacros?.fiberGrams && res.totalMacros.fiberGrams > 0);
  });

  it("2. Combinação 50/50 de arroz (120g) e batata-doce (160g) resulta exatamente em 60g + 80g", () => {
    const res = calculateFlexibleGroupPortions(CARB_GRP, [
      { foodItemId: "f-rice", proportionPct: 50 },
      { foodItemId: "f-sweet-potato", proportionPct: 50 },
    ]);
    assert.equal(res.ok, true);
    assert.equal(res.items[0].roundedGrams, 60);
    assert.equal(res.items[1].roundedGrams, 80);
    assert.equal(res.totalGrams, 140);
  });

  it("3. Alteração de proporção 25/75 e bloqueio de proporção NÃO autorizada (40/60)", () => {
    const okSplit = calculateFlexibleGroupPortions(CARB_GRP, [
      { foodItemId: "f-rice", proportionPct: 25 },
      { foodItemId: "f-sweet-potato", proportionPct: 75 },
    ]);
    assert.equal(okSplit.ok, true);
    assert.equal(okSplit.items[0].roundedGrams, 30);
    assert.equal(okSplit.items[1].roundedGrams, 120);

    const blocked = calculateFlexibleGroupPortions(CARB_GRP, [
      { foodItemId: "f-rice", proportionPct: 40 },
      { foodItemId: "f-sweet-potato", proportionPct: 60 },
    ]);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.errorCode, "PROPORTION_NOT_AUTHORIZED");
  });

  it("4. Meal Builder multi-grupo (Carboidratos + Proteínas + Legumes) calcula totais e fibras", () => {
    const plate = calculateMealBuilderPlate([CARB_GRP, PROTEIN_GRP, VEGGIE_GRP], {
      carb: [
        { foodItemId: "f-rice", proportionPct: 50 },
        { foodItemId: "f-sweet-potato", proportionPct: 50 },
      ],
      protein: [{ foodItemId: "f-chicken", proportionPct: 100 }],
      veggie: [{ foodItemId: "f-broccoli", proportionPct: 100 }],
    });
    assert.equal(plate.ok, true);
    assert.equal(plate.items.length, 4);
    assert.equal(plate.totals.grams, 370); // 60+80+140+90
    assert.equal(plate.totals.hasCompleteComposition, true);
    assert.ok(plate.totals.energyKcal > 350);
    assert.ok(plate.totals.proteinGrams > 45);
    assert.ok(plate.totals.fiberGrams > 5);
  });

  it("5. Diferencia prescrito vs planejado vs consumido sem alterar a prescrição", () => {
    const items = [
      {
        name: "Arroz branco cozido",
        grams: 90,
        prescribedGrams: 120,
        plannedGrams: 120,
        consumedGrams: 90,
        energyKcalPer100g: 128,
        carbsPer100g: 28.1,
        proteinPer100g: 2.5,
        fatPer100g: 0.2,
        fiberPer100g: 1.6,
      },
    ];
    const presc = computeNutritionTotals(items, "prescribed");
    const cons = computeNutritionTotals(items, "consumed");
    assert.equal(presc.grams, 120);
    assert.equal(cons.grams, 90);
    assert.ok(cons.energyKcal < presc.energyKcal);
  });

  it("6. Bloqueia repetição quando alimento ou proporção não estão mais autorizados no plano", () => {
    const check = validatePlateAgainstActiveMeal(
      {
        planVersion: 1,
        modality: "FLEXIBLE_GROUPS",
        items: [{ foodItemId: "removed-food", groupId: "carb", name: "Pão doce", proportionPct: 100 }],
      },
      { modality: "FLEXIBLE_GROUPS", config: { groups: [CARB_GRP] } },
      2,
    );
    assert.equal(check.valid, false);
    assert.equal(check.versionChanged, true);
    assert.ok(check.reasons.length > 0);
  });

  it("7. Fluxo completo no PostgreSQL: log parcial, correção com changeLog, sem duplicidade, favoritos, validação de repetição e separação por data", async () => {
    const student = await db.user.findUnique({
      where: { email: "aluno1@academia.dev" },
      include: { studentProfile: true },
    });
    assert.ok(student?.studentProfile);
    const studentId = student.studentProfile.id;

    const overview = await getStudentNutritionOverview(studentId, "2099-01-15");
    assert.ok(overview.activePlan, "Plano demo deve existir");
    const lunch = overview.activePlan.meals.find((m) => m.slotType === "LUNCH")!;
    assert.ok(lunch, "Almoço demo deve existir");
    const carbGroup = lunch.config.groups![0];
    const optA = carbGroup.options[0];
    const optB = carbGroup.options[1];

    const testDate = "2099-01-15";
    const otherDate = "2099-01-16";

    // Registra parcial (consumido < prescrito)
    const created = await logStudentMeal(studentId, {
      mealPlanId: overview.activePlan.id,
      mealPlanMealId: lunch.id,
      mealTitleSnapshot: lunch.title,
      localDate: testDate,
      loggedTime: "12:30",
      status: "PARTIAL",
      replaceExistingForSlot: true,
      items: [
        {
          foodItemId: optA.foodItemId,
          groupId: carbGroup.id,
          name: optA.name,
          grams: 45,
          prescribedGrams: 60,
          plannedGrams: 60,
          consumedGrams: 45,
          proportionPct: 50,
        },
        {
          foodItemId: optB.foodItemId,
          groupId: carbGroup.id,
          name: optB.name,
          grams: 60,
          prescribedGrams: 80,
          plannedGrams: 80,
          consumedGrams: 60,
          proportionPct: 50,
        },
      ],
      substitutions: [
        { fromName: "Arroz integral", toName: optA.name, grams: 45 },
      ],
      notes: "Teste parcial V2",
      clientMutationId: "test-nutri-v2-partial",
    });

    // Idempotência: mesma clientMutationId não duplica
    const dup = await logStudentMeal(studentId, {
      mealPlanId: overview.activePlan.id,
      mealPlanMealId: lunch.id,
      mealTitleSnapshot: lunch.title,
      localDate: testDate,
      items: [],
      clientMutationId: "test-nutri-v2-partial",
    });
    assert.equal(dup.id, created.id);

    // Correção de quantidade + auditoria em changeLogJson
    const corrected = await updateStudentMealLog(studentId, created.id, {
      status: "COMPLETED",
      items: [
        {
          foodItemId: optA.foodItemId,
          groupId: carbGroup.id,
          name: optA.name,
          grams: 60,
          prescribedGrams: 60,
          plannedGrams: 60,
          consumedGrams: 60,
          proportionPct: 50,
        },
        {
          foodItemId: optB.foodItemId,
          groupId: carbGroup.id,
          name: optB.name,
          grams: 80,
          prescribedGrams: 80,
          plannedGrams: 80,
          consumedGrams: 80,
          proportionPct: 50,
        },
      ],
      reason: "Completei o prato",
    });
    assert.equal(corrected.status, "COMPLETED");
    const changeLog = corrected.changeLogJson as Array<{ action: string }>;
    assert.ok(changeLog.some((c) => c.action === "CORRECTED"));

    // Separação por data: dia seguinte não vê registro de testDate
    const otherOverview = await getStudentNutritionOverview(studentId, otherDate);
    assert.equal(
      otherOverview.dayLogs.some((l) => l.id === created.id),
      false,
    );

    // Histórico por dia inclui substituição e kcal reais
    const histDay = await listStudentNutritionHistory(studentId, {
      period: "day",
      anchorDate: testDate,
    });
    assert.equal(histDay.totalLogs, 1);
    assert.equal(histDay.substitutionsCount, 1);
    assert.ok(histDay.totals.energyKcal > 0);

    // Favorito + validação contra plano vigente
    const fav = await createStudentFavoriteMeal(studentId, {
      mealPlanId: overview.activePlan.id,
      mealPlanMealId: lunch.id,
      slotType: "LUNCH",
      name: "Almoço Teste V2",
      modality: "FLEXIBLE_GROUPS",
      selectionJson: {
        items: [
          {
            foodItemId: optA.foodItemId,
            groupId: carbGroup.id,
            name: optA.name,
            grams: 60,
            proportionPct: 50,
          },
          {
            foodItemId: optB.foodItemId,
            groupId: carbGroup.id,
            name: optB.name,
            grams: 80,
            proportionPct: 50,
          },
        ],
      },
    });

    const valOk = await validateRepeatOrFavorite(studentId, { favoriteId: fav.id });
    assert.equal(valOk.valid, true);

    // Limpeza dos registros de teste
    await deleteStudentFavoriteMeal(studentId, fav.id);
    await deleteStudentMealLog(studentId, created.id);
  });

  it("8. resolveNutritionImage respeita slugs TACO (peixe != frango), fallback neutro e formatFoodQuantity", () => {
    const fish = resolveNutritionImage({
      kind: "food",
      foodSlug: "taco-tilapia-grelhada",
    });
    assert.equal(fish.assetKey, "alimento-peixe-grelhado");
    assert.notEqual(fish.assetKey, "alimento-frango-grelhado");
    assert.ok(fish.srcSet?.includes("128w"));
    assert.ok(fish.srcSet?.includes("256w"));
    assert.ok(fish.srcSet?.includes("512w"));

    const unknownFood = resolveNutritionImage({
      kind: "food",
      foodSlug: "alimento-inexistente",
      slotType: "LUNCH",
    });
    assert.equal(unknownFood.assetKey, "placeholder-refeicao");

    const invalidKey = resolveNutritionImage({
      kind: "option",
      imageKey: "chave-nao-catalogada",
    });
    assert.equal(invalidKey.assetKey, "placeholder-refeicao");

    const lunchMeal = resolveNutritionImage({
      kind: "meal",
      slotType: "LUNCH",
    });
    assert.equal(lunchMeal.assetKey, "refeicao-almoco");

    const breakfastMeal = resolveNutritionImage({
      kind: "meal",
      slotType: "BREAKFAST",
    });
    assert.equal(breakfastMeal.assetKey, "placeholder-refeicao");

    assert.equal(formatFoodQuantity(120, "g"), "120 g");
    assert.equal(formatFoodQuantity(200, "ml"), "200 ml");
    assert.equal(formatFoodQuantity(1, "unidade"), "1 unidade");
    assert.equal(formatFoodQuantity(2, "unidade"), "2 unidades");
    assert.equal(formatFoodQuantity(1, "fatia"), "1 fatia");
    assert.equal(formatFoodQuantity(2, "fatia"), "2 fatias");
    assert.equal(formatFoodQuantity(1.5, "colher"), "1,5 colheres");
  });

  it("9. allowsStudentGramAdjustment permite somente Almoço e Jantar e backend bloqueia demais refeições", async () => {
    assert.equal(allowsStudentGramAdjustment("LUNCH"), true);
    assert.equal(allowsStudentGramAdjustment("DINNER"), true);
    assert.equal(allowsStudentGramAdjustment("BREAKFAST"), false);
    assert.equal(allowsStudentGramAdjustment("MORNING_SNACK"), false);
    assert.equal(allowsStudentGramAdjustment("AFTERNOON_SNACK"), false);
    assert.equal(allowsStudentGramAdjustment("PRE_WORKOUT"), false);
    assert.equal(allowsStudentGramAdjustment("POST_WORKOUT"), false);
    assert.equal(allowsStudentGramAdjustment("SUPPER"), false);
    assert.equal(allowsStudentGramAdjustment("CUSTOM"), false);
    assert.equal(allowsStudentGramAdjustment(null, "Almoço"), true);
    assert.equal(allowsStudentGramAdjustment(null, "Janta leve"), true);
    assert.equal(allowsStudentGramAdjustment(null, "Café da manhã"), false);
    assert.equal(allowsStudentGramAdjustment("BREAKFAST", "Almoço tardio"), false);

    const student = await db.user.findUnique({
      where: { email: "aluno1@academia.dev" },
      include: { studentProfile: true },
    });
    assert.ok(student?.studentProfile);
    const studentId = student.studentProfile.id;

    const overview = await getStudentNutritionOverview(studentId, "2099-01-17");
    assert.ok(overview.activePlan);
    const breakfast = overview.activePlan.meals.find((m) => m.slotType === "BREAKFAST");
    assert.ok(breakfast, "Café da manhã demo deve existir");

    const breakfastLog = await logStudentMeal(studentId, {
      mealPlanId: overview.activePlan.id,
      mealPlanMealId: breakfast.id,
      mealTitleSnapshot: breakfast.title,
      localDate: "2099-01-17",
      status: "COMPLETED",
      replaceExistingForSlot: true,
      items: [{ name: "Iogurte natural", grams: 170, prescribedGrams: 170, consumedGrams: 170 }],
      clientMutationId: "test-nutri-v2-breakfast-lock",
    });

    try {
      await assert.rejects(
        () =>
          updateStudentMealLog(studentId, breakfastLog.id, {
            items: [{ name: "Iogurte natural", grams: 220, consumedGrams: 220 }],
          }),
        (err: unknown) => {
          const e = err as { code?: string };
          return e.code === "GRAM_ADJUSTMENT_NOT_ALLOWED";
        },
      );
    } finally {
      await deleteStudentMealLog(studentId, breakfastLog.id);
    }
  });
});
