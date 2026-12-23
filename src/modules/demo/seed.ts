import type { Prisma } from "@/generated/prisma/client";
import { hashPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import type { DemoStep } from "@/lib/demo";
import { addDaysToLocalDate, formatLocalDate, getLocalDayOfWeek, getWeekDateRange } from "@/lib/timezone";
import type { HealthDataCategory } from "@/modules/body-evolution/access";
import {
  createBodyAssessment,
  upsertHealthDataPermission,
} from "@/modules/body-evolution/service";
import {
  computeNutritionTotals,
  type MealConfigSpec,
  type MealLogItemSpec,
} from "@/modules/nutrition/calculator";
import { ensureTacoFoodLibrarySeeded } from "@/modules/nutrition/taco-seed";
import type { RaioXViewer } from "@/modules/raio-x/service";
import { HttpError } from "@/modules/tenant/guard";

/**
 * Demonstração do Raio-X: 1 personal, 1 nutricionista e 4 alunos FICTÍCIOS.
 * Pode rodar de novo: apaga e recria somente as contas demo.*@raiox.dev.
 * Só funciona com banco local.
 */
export const DEMO_PASSWORD = "Demo@123456";
const email = (key: string) => `demo.${key}@raiox.dev`;
const PEOPLE = ["personal", "nutri", "marina", "joao", "ana", "camila"] as const;

function assertLocalDatabase() {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://ausente").hostname;
  if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(host)) {
    throw new Error(`A demonstração só roda em banco local (host atual: ${host}).`);
  }
}

const ago = (days: number) => addDaysToLocalDate(formatLocalDate(new Date()), -days);
/** Horário de Brasília (UTC-3). */
const at = (days: number, hour: number) =>
  new Date(`${ago(days)}T${String(hour).padStart(2, "0")}:00:00-03:00`);
/** Variação fixa, para o resultado ser igual em toda execução. */
const wobble = (seed: number, size: number) => Math.sin(seed * 12.9898) * size;
const roundTo = (value: number, step: number) => Math.round(value / step) * step;

/** Exercícios da biblioteca base, para a aluna conseguir treinar ao vivo. */
const EXERCISES = [
  { slug: "agachamento-livre-barra", load: 60 },
  { slug: "supino-reto-barra", load: 35 },
  { slug: "remada-curvada-barra", load: 40 },
];
const SETS = 2;
const HISTORY_DAYS = 77;

/** Gramas por refeição; a porção muda conforme o aluno. */
const MENU = [
  {
    slotType: "BREAKFAST" as const,
    title: "Café da manhã",
    time: "07:30",
    foods: [["taco-ovo-galinha-cozido", 100], ["taco-pao-frances", 50], ["taco-leite-desnatado", 200]],
  },
  {
    slotType: "LUNCH" as const,
    title: "Almoço",
    time: "12:30",
    foods: [["taco-frango-peito-grelhado", 130], ["taco-arroz-branco-cozido", 120], ["taco-feijao-carioca-cozido", 100]],
  },
  {
    slotType: "DINNER" as const,
    title: "Jantar",
    time: "19:30",
    foods: [["taco-tilapia-grelhada", 130], ["taco-batata-doce-cozida", 150], ["taco-brocolis-cozido", 100]],
  },
] as const;

interface Story {
  key: "marina" | "joao" | "ana" | "camila";
  name: string;
  goal: string;
  heightCm: number;
  loadScale: number;
  /** Fator de carga por exercício, conforme quantos dias atrás foi o treino. */
  load: (daysAgo: number) => number[];
  runKm: { before: number; now: number };
  /** Tamanho da porção do plano. */
  portion: number;
  /** Quanto da porção foi comido no dia. */
  eaten: (day: number) => number;
  sleep: number;
  weight: { start: number; weeklyChange: number };
  shareTrainer: HealthDataCategory[];
  shareNutri: HealthDataCategory[];
  /** Ajuste já feito no passado, para mostrar o resultado. */
  pastAdjustmentDaysAgo?: number;
}

const STORIES: Story[] = [
  {
    key: "marina",
    name: "Marina Alves",
    goal: "Emagrecer e correr 10 km",
    heightCm: 165,
    loadScale: 1,
    load: (d) => (d <= 27 ? [0.875, 0.9, 1] : [1, 1, 1]),
    runKm: { before: 4, now: 6.4 },
    portion: 1,
    eaten: (d) => (d % 5 < 3 ? 0.68 : 0.97),
    sleep: 5.6,
    weight: { start: 74, weeklyChange: -1.0 },
    shareTrainer: ["WEIGHT", "NUTRITION", "SLEEP", "SYMPTOMS", "MEDICATION"],
    shareNutri: ["WEIGHT", "SLEEP", "TRAINING", "SYMPTOMS", "MEDICATION"],
  },
  {
    key: "joao",
    name: "João Prado",
    goal: "Ganhar força",
    heightCm: 178,
    loadScale: 1.6,
    load: (d) => (d <= 27 ? [1.05, 1.04, 1.05] : [1, 1, 1]),
    runKm: { before: 4, now: 4.2 },
    portion: 1.4,
    eaten: (d) => (d % 6 === 0 ? 0.8 : 1),
    sleep: 7.2,
    weight: { start: 82, weeklyChange: -0.1 },
    shareTrainer: ["WEIGHT", "NUTRITION", "SLEEP"],
    shareNutri: ["WEIGHT", "SLEEP", "TRAINING"],
  },
  {
    key: "ana",
    name: "Ana Ribeiro",
    goal: "Voltar a treinar",
    heightCm: 170,
    loadScale: 0.8,
    load: () => [1, 1, 1],
    runKm: { before: 3, now: 3.2 },
    portion: 0.95,
    eaten: () => 1,
    sleep: 6.8,
    weight: { start: 68, weeklyChange: -0.2 },
    shareTrainer: [],
    shareNutri: [],
  },
  {
    // A história depois do ajuste: a força caiu, a dieta foi revista e a força voltou.
    key: "camila",
    name: "Camila Torres",
    goal: "Emagrecer sem perder força",
    heightCm: 168,
    loadScale: 1.1,
    load: (d) => {
      const weeksAfter = (42 - d) / 7;
      if (weeksAfter < 0) return [0.9, 0.91, 0.92].map((f) => f - (d < 56 ? 0.02 : 0));
      const gain = Math.min(0.14, weeksAfter * 0.028);
      return [0.89 + gain, 0.9 + gain, 0.91 + gain * 0.8];
    },
    runKm: { before: 4, now: 4.1 },
    portion: 1.05,
    eaten: (d) => (d % 7 === 0 ? 0.8 : 1),
    sleep: 7,
    weight: { start: 71, weeklyChange: -0.4 },
    shareTrainer: ["WEIGHT", "NUTRITION", "SLEEP"],
    shareNutri: ["WEIGHT", "SLEEP", "TRAINING"],
    pastAdjustmentDaysAgo: 42,
  },
];

type Library = Awaited<ReturnType<typeof loadLibrary>>;

async function loadLibrary() {
  const exercises = await db.exercise.findMany({
    where: { slug: { in: EXERCISES.map((e) => e.slug) } },
    include: { primaryMuscle: true, equipment: true },
  });
  if (exercises.length < EXERCISES.length) {
    throw new Error("Faltam os exercícios básicos. Rode antes: npm run db:seed");
  }
  await ensureTacoFoodLibrarySeeded();
  const slugs = MENU.flatMap((m) => m.foods.map(([slug]) => slug as string));
  const foods = await db.foodItem.findMany({ where: { slug: { in: slugs } } });
  return {
    exercises: EXERCISES.map((e) => ({ ...e, row: exercises.find((x) => x.slug === e.slug)! })),
    food: (slug: string) => {
      const found = foods.find((f) => f.slug === slug);
      if (!found) throw new Error(`Alimento não encontrado: ${slug}`);
      return found;
    },
  };
}

function mealItems(library: Library, menuIndex: number, portion: number, eaten = 1): MealLogItemSpec[] {
  return MENU[menuIndex].foods.map(([slug, base]) => {
    const f = library.food(slug);
    const prescribed = roundTo(base * portion, 5);
    const consumed = roundTo(prescribed * eaten, 5);
    return {
      foodItemId: f.id,
      foodSlug: f.slug,
      name: f.name,
      unitLabel: "g",
      preparationState: f.preparationState,
      imageUrl: f.imageUrl,
      grams: consumed,
      prescribedGrams: prescribed,
      plannedGrams: prescribed,
      consumedGrams: consumed,
      energyKcalPer100g: f.energyKcal,
      carbsPer100g: f.carbsGrams,
      proteinPer100g: f.proteinGrams,
      fatPer100g: f.fatGrams,
      fiberPer100g: f.fiberGrams ?? undefined,
    };
  });
}

async function createStudent(
  story: Story,
  passwordHash: string,
  ids: { trainer: string; nutri: string },
  library: Library,
) {
  const user = await db.user.create({
    data: {
      name: story.name,
      email: email(story.key),
      passwordHash,
      role: "STUDENT",
      lastAccessAt: new Date(),
      studentProfile: { create: { goal: story.goal, heightCm: story.heightCm } },
    },
    include: { studentProfile: true },
  });
  const studentId = user.studentProfile!.id;
  await db.trainerStudent.create({ data: { trainerId: ids.trainer, studentId } });
  await db.nutritionistPatient.create({ data: { nutritionistId: ids.nutri, studentId } });

  const proteinTarget = roundTo(
    MENU.reduce(
      (sum, _, i) =>
        sum + computeNutritionTotals(mealItems(library, i, story.portion), "prescribed").proteinGrams,
      0,
    ),
    5,
  );
  const plan = await db.mealPlan.create({
    data: {
      nutritionistId: ids.nutri,
      studentId,
      name: "Plano de demonstração",
      goal: story.goal,
      status: "PUBLISHED",
      publishedAt: at(56, 9),
      validFrom: ago(56),
      showMacrosToStudent: true,
      targetsJson: { proteinGrams: proteinTarget, maxWeeklyLossPct: 1 },
      meals: {
        create: MENU.map((m, orderIndex) => {
          const config: MealConfigSpec = {
            fixedItems: mealItems(library, orderIndex, story.portion).map((item) => ({
              ...item,
              foodItemId: item.foodItemId!,
              foodSlug: item.foodSlug ?? undefined,
            })) as MealConfigSpec["fixedItems"],
          };
          return {
            slotType: m.slotType,
            title: m.title,
            scheduledTime: m.time,
            orderIndex,
            modality: "FIXED" as const,
            configJson: config as unknown as Prisma.InputJsonValue,
          };
        }),
      },
    },
    include: { meals: { orderBy: { orderIndex: "asc" } } },
  });

  const workoutPlan = await db.workoutPlan.create({
    data: {
      trainerId: ids.trainer,
      studentId,
      name: "Força e corrida",
      goal: story.goal,
      startsAt: at(HISTORY_DAYS, 9),
      publishedAt: at(HISTORY_DAYS, 9),
      days: {
        create: {
          label: "A",
          name: "Corpo inteiro",
          orderIndex: 0,
          exercises: {
            create: library.exercises.map((e, orderIndex) => ({
              exerciseId: e.row.id,
              orderIndex,
              sets: SETS,
              repsRange: "8-10",
              restSeconds: 60,
              targetLoadKg: roundTo(e.load * story.loadScale, 2.5),
            })),
          },
        },
      },
    },
    include: { days: true },
  });
  const workoutDay = workoutPlan.days[0];

  const workouts: Prisma.WorkoutSessionCreateInput[] = [];
  const runs: Prisma.RunningSessionCreateManyInput[] = [];
  const meals: Prisma.MealLogCreateManyInput[] = [];
  const checkIns: Prisma.DailyCheckInCreateManyInput[] = [];

  for (let day = HISTORY_DAYS; day >= 1; day--) {
    const localDate = ago(day);
    const weekday = getLocalDayOfWeek(localDate);
    const recent = day <= 27;

    if ([1, 3, 5].includes(weekday)) {
      const factors = story.load(day);
      const exercises = library.exercises.map((e, i) => {
        const loadKg = roundTo(e.load * story.loadScale * factors[i], 0.5);
        return {
          exercise: { connect: { id: e.row.id } },
          exerciseNameSnapshot: e.row.namePt,
          muscleGroupSnapshot: e.row.primaryMuscle.namePt,
          equipmentSnapshot: e.row.equipment.namePt,
          orderIndex: i,
          prescribedSets: SETS,
          prescribedReps: "8-10",
          prescribedRestSeconds: 60,
          status: "COMPLETED",
          completedAt: at(day, 19),
          sets: {
            create: [9, 9].map((reps, set) => ({
              setNumber: set + 1,
              reps,
              loadKg,
              completedAt: at(day, 19),
            })),
          },
        };
      });
      workouts.push({
        trainer: { connect: { id: ids.trainer } },
        student: { connect: { id: studentId } },
        plan: { connect: { id: workoutPlan.id } },
        day: { connect: { id: workoutDay.id } },
        planVersion: 1,
        planNameSnapshot: workoutPlan.name,
        dayLabelSnapshot: `${workoutDay.label} — ${workoutDay.name}`,
        prescriptionSnapshot: {},
        status: "COMPLETED",
        machineState: "COMPLETED",
        startedAt: at(day, 18),
        finishedAt: at(day, 19),
        durationSeconds: 3600,
        totalVolumeKg: exercises.reduce(
          (sum, e) => sum + e.sets.create.reduce((v, set) => v + set.reps * set.loadKg, 0),
          0,
        ),
        exercises: { create: exercises },
      });
    }

    if ([2, 6].includes(weekday)) {
      const distanceKm = Number(
        ((recent ? story.runKm.now : story.runKm.before) + wobble(day, 0.2)).toFixed(1),
      );
      runs.push({
        trainerId: ids.trainer,
        studentId,
        localDate,
        environment: "STREET",
        status: "COMPLETED",
        distanceKm,
        durationSeconds: Math.round(distanceKm * 390),
        activeDurationSeconds: Math.round(distanceKm * 390),
        startedAt: at(day, 7),
        finishedAt: at(day, 8),
      });
    }

    // Domingo sem registro de dieta: ninguém anota todo dia.
    if (recent && weekday !== 0) {
      MENU.forEach((slot, i) => {
        const items = mealItems(library, i, story.portion, story.eaten(day));
        meals.push({
          studentId,
          mealPlanId: plan.id,
          mealPlanMealId: plan.meals[i].id,
          planVersion: 1,
          mealTitleSnapshot: slot.title,
          localDate,
          loggedTime: slot.time,
          status: "COMPLETED",
          itemsJson: items as unknown as Prisma.InputJsonValue,
          prescribedTotalsJson: { ...computeNutritionTotals(items, "prescribed") },
          consumedTotalsJson: { ...computeNutritionTotals(items, "consumed") },
          loggedAt: at(day, 8 + i * 5),
        });
      });
    }

    if (recent && day % 3 !== 0) {
      const tired = story.sleep < 6;
      checkIns.push({
        studentId,
        localDate,
        mood: tired ? 3 : 4,
        energyLevel: tired ? 2 : 4,
        sleepQuality: tired ? 2 : 4,
        sleepHours: roundTo(story.sleep + wobble(day, 0.5), 0.5),
        fatigueLevel: tired ? 4 : 2,
        muscleRecovery: tired ? 2 : 4,
        motivationLevel: tired ? 3 : 4,
        shareWithTrainer: true,
      });
    }
  }

  for (const data of workouts) await db.workoutSession.create({ data });
  await db.runningSession.createMany({ data: runs });
  await db.mealLog.createMany({ data: meals });
  await db.dailyCheckIn.createMany({ data: checkIns });

  const actor = {
    id: user.id,
    role: "STUDENT" as const,
    email: user.email,
    name: user.name,
    isActive: true,
    trainerId: null,
    studentId,
  };
  for (const day of [54, 47, 40, 33, 26, 19, 12, 5]) {
    // Antes das últimas 4 semanas o peso estava quase parado.
    const weeksRecent = Math.max(0, (33 - day) / 7);
    await createBodyAssessment(actor, studentId, {
      weightKg: Number(
        (story.weight.start + weeksRecent * story.weight.weeklyChange + wobble(day, 0.15)).toFixed(1),
      ),
      heightCm: story.heightCm,
      measuredAt: at(day, 7),
      sourceType: "MANUAL_SIMPLE",
    });
  }
  // As pesagens acima geram avisos automáticos que só atrapalham a demonstração.
  await db.notification.deleteMany({ where: { userId: user.id } });

  for (const [targetType, targetId, allowedCategories] of [
    ["TRAINER", ids.trainer, story.shareTrainer],
    ["NUTRITIONIST", ids.nutri, story.shareNutri],
  ] as const) {
    if (allowedCategories.length === 0) continue;
    await upsertHealthDataPermission(studentId, {
      targetType,
      targetId,
      granted: true,
      allowedCategories: [...allowedCategories],
    });
  }
  if (story.pastAdjustmentDaysAgo) {
    const createdAt = at(story.pastAdjustmentDaysAgo, 10);
    await db.nutritionistFollowUp.create({
      data: {
        nutritionistId: ids.nutri,
        studentId,
        category: "RAIO_X:PROTEIN",
        channel: "APP",
        summary: "Raio-X · Proteína: ajustado",
        outcome: "ADJUSTED",
        createdAt,
      },
    });
  }
  if (story.key === "marina") await seedForca(studentId, ids.nutri);
  return { id: studentId, name: story.name };
}

/** Marina usa medicamento toda semana e passa mal 1 e 2 dias depois. O dia de hoje fica em aberto. */
async function seedForca(studentId: string, nutritionistId: string) {
  const applied = [5, 12, 19, 26, 33, 40];
  const sites = ["ABDOMEN_RIGHT", "ABDOMEN_LEFT", "THIGH_RIGHT", "THIGH_LEFT"];
  await db.strengthCareEnrollment.create({
    data: { studentId, screeningJson: {}, needsClearance: false },
  });
  const treatment = await db.medicationTreatment.create({
    data: {
      studentId,
      productName: "Medicamento semanal",
      doseLabel: "Conforme a receita",
      frequency: "WEEKLY",
      dayOfWeek: getLocalDayOfWeek(ago(applied[0])),
      reminderTime: "09:00",
      startedAt: at(40, 9),
    },
  });
  await db.medicationApplication.createMany({
    data: applied.map((day, i) => ({
      treatmentId: treatment.id,
      studentId,
      localDate: ago(day),
      localTime: "09:00",
      site: sites[i % sites.length],
      doseLabel: treatment.doseLabel,
    })),
  });
  await db.dailyWellness.createMany({
    data: Array.from({ length: 40 }, (_, i) => i + 1).map((day) => {
      const since = Math.min(...applied.filter((a) => a >= day).map((a) => a - day));
      const [feeling, symptoms, decision] =
        since === 1
          ? ["BAD", ["STRONG_NAUSEA", "LOW_ENERGY"], "REST"]
          : since === 2
            ? ["SO_SO", ["LOW_ENERGY", "MILD_NAUSEA"], "SHORT"]
            : ["GOOD", [], "NORMAL"];
      return {
        studentId,
        localDate: ago(day),
        feeling: feeling as string,
        symptoms: symptoms as string[],
        redFlags: [],
        decision: decision as string,
      };
    }),
  });
  const monday = getWeekDateRange(ago(0)).startDate;
  await db.weeklyStrengthCheckIn.createMany({
    data: [
      [1, 2, 2, 3],
      [2, 2, 3, 4],
      [3, 3, 3, 5],
    ].map(([weeks, appetite, energy, daysAteAsPlanned]) => ({
      studentId,
      weekStart: addDaysToLocalDate(monday, -7 * weeks),
      appetite,
      energy,
      daysAteAsPlanned,
    })),
  });
  await db.chairStandTest.createMany({
    data: [
      [63, 16],
      [33, 15],
      [4, 13],
    ].map(([day, repetitions]) => ({ studentId, localDate: ago(day), repetitions })),
  });
  const foods = await db.foodItem.findMany({
    where: { slug: { in: ["taco-ovo-galinha-cozido", "taco-leite-desnatado"] } },
  });
  for (const [slug, portion, grams] of [
    ["taco-ovo-galinha-cozido", "2 unidades (100 g)", 100],
    ["taco-leite-desnatado", "1 copo (200 ml)", 200],
  ] as const) {
    const food = foods.find((f) => f.slug === slug);
    if (!food) continue;
    await db.easyProteinItem.create({
      data: {
        studentId,
        nutritionistId,
        name: food.name,
        portion,
        proteinGrams: Math.round((food.proteinGrams * grams) / 100),
      },
    });
  }
}

async function createPro(key: "personal" | "nutri", name: string, passwordHash: string) {
  const user = await db.user.create({
    data: {
      name,
      email: email(key),
      passwordHash,
      role: key === "personal" ? "TRAINER" : "NUTRITIONIST",
      ...(key === "personal"
        ? { trainerProfile: { create: { approvalStatus: "APPROVED" as const } } }
        : { nutritionistProfile: { create: { approvalStatus: "APPROVED" as const } } }),
    },
    include: { trainerProfile: true, nutritionistProfile: true },
  });
  return { userId: user.id, id: (user.trainerProfile ?? user.nutritionistProfile)!.id };
}

export async function seedDemo() {
  assertLocalDatabase();
  const library = await loadLibrary();
  await db.user.deleteMany({ where: { email: { in: PEOPLE.map(email) } } });
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const trainer = await createPro("personal", "Rafael Costa", passwordHash);
  const nutri = await createPro("nutri", "Beatriz Lima", passwordHash);
  const students: Array<{ id: string; name: string }> = [];
  for (const story of STORIES) {
    students.push(
      await createStudent(story, passwordHash, { trainer: trainer.id, nutri: nutri.id }, library),
    );
  }
  const viewer: RaioXViewer = {
    role: "TRAINER",
    professionalId: trainer.id,
    userId: trainer.userId,
  };
  return { trainer: viewer, students, emails: PEOPLE.map(email) };
}

/** Conta e tela de cada passo da demonstração. */
export async function getDemoTarget(step: DemoStep): Promise<{ userId: string; path: string }> {
  assertLocalDatabase();
  const users = await db.user.findMany({
    where: { email: { in: PEOPLE.map(email) } },
    select: { id: true, email: true, studentProfile: { select: { id: true } } },
  });
  const find = (key: (typeof PEOPLE)[number]) => {
    const user = users.find((u) => u.email === email(key));
    if (!user) {
      throw new HttpError(409, "DEMO_NOT_READY", "Recomece a demonstração para criar os dados.");
    }
    return user;
  };
  const marina = find("marina");
  if (step === "aluna") return { userId: marina.id, path: "/app" };
  if (step === "nutri") {
    return { userId: find("nutri").id, path: `/nutri/pacientes/${marina.studentProfile!.id}` };
  }
  const student = step === "resultado" ? find("camila") : marina;
  return { userId: find("personal").id, path: `/personal/alunos/${student.studentProfile!.id}` };
}
