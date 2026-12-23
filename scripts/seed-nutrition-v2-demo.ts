import "dotenv/config";
import type { Prisma } from "../src/generated/prisma/client";
import { db } from "../src/lib/db";
import type {
  AuthorizedSubstitutionSpec,
  FlexibleFoodOptionSpec,
  MealConfigSpec,
} from "../src/modules/nutrition/calculator";
import { ensureTacoFoodLibrarySeeded } from "../src/modules/nutrition/taco-seed";

async function main() {
  const tacoCount = await ensureTacoFoodLibrarySeeded();
  const foods = await db.foodItem.findMany({
    where: { slug: { startsWith: "taco-" } },
  });
  const bySlug = new Map(foods.map((f) => [f.slug, f]));

  // Atualiza imageUrl apenas nos 7 alimentos individuais com fotografia oficial correspondente
  const IMAGE_KEY_BY_SLUG: Record<string, string> = {
    "taco-arroz-branco-cozido": "alimento-arroz-branco",
    "taco-arroz-integral-cozido": "alimento-arroz-integral",
    "taco-macarrao-cozido": "alimento-macarrao",
    "taco-frango-peito-grelhado": "alimento-frango-grelhado",
    "taco-tilapia-grelhada": "alimento-peixe-grelhado",
    "taco-salmao-grelhado": "alimento-peixe-grelhado",
    "taco-brocolis-cozido": "alimento-brocolis",
    "taco-alface-crespa": "alimento-salada-verde",
  };
  for (const [slug, key] of Object.entries(IMAGE_KEY_BY_SLUG)) {
    const f = bySlug.get(slug);
    if (f) {
      await db.foodItem.update({
        where: { id: f.id },
        data: { imageUrl: key },
      });
      f.imageUrl = key;
    }
  }

  const req = (slug: string) => {
    const f = bySlug.get(slug);
    if (!f) throw new Error(`Alimento TACO não encontrado: ${slug}`);
    return f;
  };

  const toFlex = (slug: string, equivalentPortionGrams: number, minPct?: number, maxPct?: number): FlexibleFoodOptionSpec => {
    const f = req(slug);
    return {
      foodItemId: f.id,
      foodSlug: f.slug,
      name: f.name,
      equivalentPortionGrams,
      unitLabel: "g",
      preparationState: f.preparationState,
      imageUrl: f.imageUrl,
      imageKey: f.imageUrl,
      minProportionPct: minPct,
      maxProportionPct: maxPct,
      shoppingCategory: f.shoppingCategory,
      purchaseConversionFactor: f.purchaseConversionFactor,
      allergenTags: f.allergenTags,
      intoleranceTags: f.intoleranceTags,
      energyKcalPer100g: f.energyKcal,
      carbsPer100g: f.carbsGrams,
      proteinPer100g: f.proteinGrams,
      fatPer100g: f.fatGrams,
      fiberPer100g: f.fiberGrams ?? undefined,
    };
  };

  const toSub = (slug: string, equivalentGrams: number): AuthorizedSubstitutionSpec => {
    const f = req(slug);
    return {
      foodItemId: f.id,
      name: f.name,
      equivalentGrams,
      unitLabel: "g",
      preparationState: f.preparationState,
      imageUrl: f.imageUrl,
      energyKcalPer100g: f.energyKcal,
      carbsPer100g: f.carbsGrams,
      proteinPer100g: f.proteinGrams,
      fatPer100g: f.fatGrams,
      fiberPer100g: f.fiberGrams ?? undefined,
    };
  };

  const toFixed = (
    slug: string,
    grams: number,
    prepNotes?: string,
    substitutions?: AuthorizedSubstitutionSpec[],
    unitLabel = "g",
  ) => {
    const f = req(slug);
    return {
      foodItemId: f.id,
      foodSlug: f.slug,
      name: f.name,
      grams,
      unitLabel,
      preparationState: f.preparationState,
      imageUrl: f.imageUrl,
      imageKey: f.imageUrl,
      prepNotes: prepNotes ?? null,
      shoppingCategory: f.shoppingCategory,
      purchaseConversionFactor: f.purchaseConversionFactor,
      allergenTags: f.allergenTags,
      intoleranceTags: f.intoleranceTags,
      energyKcalPer100g: f.energyKcal,
      carbsPer100g: f.carbsGrams,
      proteinPer100g: f.proteinGrams,
      fatPer100g: f.fatGrams,
      fiberPer100g: f.fiberGrams ?? undefined,
      substitutions,
    };
  };

  const student = await db.user.findUnique({
    where: { email: "aluno1@academia.dev" },
    include: { studentProfile: true },
  });
  if (!student?.studentProfile) {
    throw new Error("aluno1@academia.dev não encontrado.");
  }

  const plan = await db.mealPlan.findFirst({
    where: { studentId: student.studentProfile.id, status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
    include: { meals: { orderBy: { orderIndex: "asc" } } },
  });
  if (!plan) {
    throw new Error("Nenhum plano alimentar publicado encontrado para aluno1@academia.dev.");
  }

  await db.mealPlan.update({
    where: { id: plan.id },
    data: {
      showCaloriesToStudent: true,
      showMacrosToStudent: true,
      targetsJson: {
        energyKcal: 2450,
        proteinGrams: 180,
        carbsGrams: 270,
        fatGrams: 72,
        fiberGrams: 30,
      } as Prisma.InputJsonValue,
      generalGuidelines:
        "Beba pelo menos 2,5 L de água ao longo do dia. Pese os alimentos já preparados (cozidos/grelhados) conforme indicado em cada item.",
    },
  });

  // Atualiza cada refeição mantendo o ID estável para preservar todos os MealLogs existentes!
  const updatedMeals: string[] = [];

  for (const meal of plan.meals) {
    let newModality = meal.modality;
    let newConfig: MealConfigSpec | null = null;
    let notes = meal.notes;

    if (meal.slotType === "BREAKFAST") {
      newModality = "MULTIPLE_OPTIONS";
      notes = "Escolha uma das opções completas prescritas pelo nutricionista.";
      newConfig = {
        options: [
          {
            id: "opt-cafe-mamao",
            name: "Mamão, aveia e fruta",
            imageKey: "opcao-mamao-aveia-suco",
            prepInstructions: "Sirva o mamão em cubos com aveia em flocos por cima.",
            items: [
              toFixed("taco-mamao-papaya", 120, "Fresco em cubos", [
                toSub("taco-banana-prata", 75),
                toSub("taco-morango", 150),
              ]),
              toFixed("taco-aveia-flocos-crua", 20, "Flocos finos ou grossos", [
                toSub("taco-tapioca-goma", 30),
              ]),
              toFixed("taco-abacaxi", 120, "Ou suco natural 200 ml sem açúcar"),
            ],
          },
          {
            id: "opt-cafe-pao-ovos",
            name: "Pão francês e ovos",
            imageKey: "opcao-pao-ovos-cafe",
            prepInstructions: "Prepare os ovos mexidos ou cozidos sem excesso de óleo.",
            items: [
              toFixed("taco-pao-frances", 50, "1 unidade média", [
                toSub("taco-pao-integral", 50),
                toSub("taco-cuscuz-milho-cozido", 100),
              ]),
              toFixed("taco-ovo-galinha-cozido", 100, "2 unidades", [
                toSub("taco-clara-ovo-cozida", 150),
                toSub("taco-queijo-minas-frescal", 60),
              ]),
              toFixed("taco-leite-desnatado", 150, "Com café sem açúcar", undefined, "ml"),
            ],
          },
          {
            id: "opt-cafe-iogurte",
            name: "Iogurte natural com banana",
            imageKey: "opcao-iogurte-banana-granola",
            prepInstructions: "Misture o iogurte com banana em rodelas e aveia/granola.",
            items: [
              toFixed("taco-iogurte-natural-desnatado", 170, "Bem gelado", [
                toSub("taco-whey-concentrado-ref", 30),
              ]),
              toFixed("taco-banana-prata", 80, "1 unidade média", [
                toSub("taco-maca-fuji", 110),
              ]),
              toFixed("taco-aveia-flocos-crua", 30, "Ou granola sem açúcar"),
            ],
          },
        ],
      };
    } else if (meal.slotType === "LUNCH") {
      newModality = "FLEXIBLE_GROUPS";
      notes = "Monte seu almoço combinando até 2 carboidratos equivalentes (50/50, 25/75 ou 75/25).";
      newConfig = {
        groups: [
          {
            id: "grp-carb",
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
              toFlex("taco-arroz-branco-cozido", 120),
              toFlex("taco-arroz-integral-cozido", 130),
              toFlex("taco-macarrao-cozido", 140),
              toFlex("taco-batata-doce-cozida", 160),
              toFlex("taco-mandioca-cozida", 110),
            ],
          },
          {
            id: "grp-protein",
            label: "Proteínas",
            required: true,
            allowCombination: false,
            maxChoices: 1,
            roundingStepGrams: 5,
            options: [
              toFlex("taco-frango-peito-grelhado", 140),
              toFlex("taco-patinho-grelhado", 130),
              toFlex("taco-tilapia-grelhada", 160),
              toFlex("taco-tofu-fresco", 180),
            ],
          },
          {
            id: "grp-legumes",
            label: "Leguminosas",
            required: false,
            allowCombination: false,
            maxChoices: 1,
            roundingStepGrams: 5,
            options: [
              toFlex("taco-feijao-carioca-cozido", 100),
              toFlex("taco-feijao-preto-cozido", 100),
              toFlex("taco-lentilha-cozida", 110),
              toFlex("taco-grao-de-bico-cozido", 90),
            ],
          },
          {
            id: "grp-veggies",
            label: "Legumes e verduras",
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
              toFlex("taco-brocolis-cozido", 90),
              toFlex("taco-cenoura-cozida", 80),
              toFlex("taco-abobrinha-cozida", 100),
              toFlex("taco-couve-flor-cozida", 90),
            ],
          },
        ],
      };
    } else if (meal.slotType === "AFTERNOON_SNACK") {
      newModality = "MULTIPLE_OPTIONS";
      notes = "Escolha uma das combinações completas abaixo para comparar os alimentos e registrar.";
      newConfig = {
        options: [
          {
            id: "opt-lanche-morango",
            name: "Iogurte natural com morangos",
            imageKey: "opcao-iogurte-morango",
            prepInstructions: "Sirva o iogurte gelado com os morangos fatiados.",
            items: [
              toFixed("taco-iogurte-natural-desnatado", 170, "Bem gelado", [
                toSub("taco-leite-desnatado", 220),
                toSub("taco-whey-concentrado-ref", 30),
              ]),
              toFixed("taco-morango", 100, "Lavados e fatiados", [
                toSub("taco-maca-fuji", 110),
              ]),
            ],
          },
          {
            id: "opt-lanche-banana-cast",
            name: "Banana com castanhas",
            imageKey: "opcao-banana-castanhas",
            prepInstructions: "Lanche prático para levar na mochila.",
            items: [
              toFixed("taco-banana-prata", 80, "1 unidade média", [
                toSub("taco-mamao-papaya", 130),
              ]),
              toFixed("taco-castanha-para", 15, "3 a 4 unidades", [
                toSub("taco-pasta-amendoim", 18),
              ]),
            ],
          },
          {
            id: "opt-lanche-sanduiche",
            name: "Sanduíche natural de frango",
            imageKey: "opcao-pao-ovos-cafe",
            prepInstructions: "Monte com frango desfiado temperado com ervas e requeijão light.",
            items: [
              toFixed("taco-pao-integral", 60, "2 fatias", [
                toSub("taco-tapioca-goma", 55),
              ]),
              toFixed("taco-frango-peito-grelhado", 90, "Desfiado", [
                toSub("taco-atum-agua", 95),
                toSub("taco-ovo-galinha-cozido", 120),
              ]),
              toFixed("taco-requeijao-light", 25, "1 colher de sopa rasa", [
                toSub("taco-queijo-minas-frescal", 35),
              ]),
            ],
          },
        ],
      };
    } else if (meal.slotType === "DINNER") {
      newModality = "FLEXIBLE_GROUPS";
      notes = "Jantar mais leve com proteína magra, carboidrato opcionalmente combinado e vegetais.";
      newConfig = {
        groups: [
          {
            id: "grp-din-protein",
            label: "Proteínas",
            required: true,
            allowCombination: false,
            maxChoices: 1,
            roundingStepGrams: 5,
            options: [
              toFlex("taco-salmao-grelhado", 150),
              toFlex("taco-tilapia-grelhada", 170),
              toFlex("taco-frango-peito-grelhado", 150),
              toFlex("taco-patinho-grelhado", 130),
            ],
          },
          {
            id: "grp-din-carb",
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
              toFlex("taco-batata-doce-cozida", 150),
              toFlex("taco-batata-inglesa-cozida", 180),
              toFlex("taco-arroz-integral-cozido", 120),
              toFlex("taco-mandioca-cozida", 100),
            ],
          },
          {
            id: "grp-din-veggies",
            label: "Legumes",
            required: true,
            allowCombination: true,
            maxChoices: 2,
            allowedSplits: [[50, 50]],
            roundingStepGrams: 5,
            options: [
              toFlex("taco-brocolis-cozido", 100),
              toFlex("taco-abobrinha-cozida", 110),
              toFlex("taco-couve-flor-cozida", 100),
            ],
          },
        ],
      };
    }

    if (newConfig) {
      await db.mealPlanMeal.update({
        where: { id: meal.id },
        data: {
          modality: newModality,
          notes,
          configJson: newConfig as unknown as Prisma.InputJsonValue,
        },
      });
      updatedMeals.push(`${meal.title} (${newModality})`);
    }
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        tacoSeeded: tacoCount,
        planId: plan.id,
        planName: plan.name,
        updatedMeals,
      },
      null,
      2,
    ),
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[SEED_NUTRITION_V2_DEMO_ERROR]", err);
    process.exit(1);
  });
