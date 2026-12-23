import "dotenv/config";
import assert from "node:assert/strict";
import { describe, it, after } from "node:test";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import { addDaysToLocalDate, formatLocalDate } from "../src/lib/timezone";
import {
  createRoutineScheduledItem,
  deleteRoutineScheduledItem,
  getStudentRoutine,
  updateRoutineScheduledItemDetails,
  upsertDailyCheckIn,
} from "../src/modules/routine/service";
import {
  createRoutineReminder,
  deleteRoutineReminder,
  evaluateDueRoutineReminders,
  reconcileMealPlanReminders,
  sendTestRoutineReminder,
  snoozeRoutineReminder,
  updateRoutineReminder,
} from "../src/modules/reminders/service";
import { logStudentMeal } from "../src/modules/nutrition/service";

const runTag = `rotv2-${Date.now()}`;
const createdUserIds: string[] = [];

async function makeStudentFixture(suffix: string) {
  const user = await db.user.create({
    data: {
      name: `Aluno Rotina ${suffix}`,
      email: `${runTag}-${suffix}@test.apexfit.local`,
      passwordHash: await hashPassword("Test@123456"),
      role: "STUDENT",
    },
  });
  createdUserIds.push(user.id);
  const profile = await db.studentProfile.create({
    data: { userId: user.id, timezone: "America/Sao_Paulo" },
  });
  return { user, profile };
}

async function makeNutriAndPlanFixture(studentId: string, mealCount: number, validUntil?: string | null) {
  const nutriUser = await db.user.create({
    data: {
      name: `Nutri ${runTag}`,
      email: `${runTag}-nutri-${Math.random().toString(36).slice(2, 6)}@test.apexfit.local`,
      passwordHash: await hashPassword("Test@123456"),
      role: "NUTRITIONIST",
    },
  });
  createdUserIds.push(nutriUser.id);
  const nutri = await db.nutritionistProfile.create({
    data: { userId: nutriUser.id },
  });
  const slotCycle = ["BREAKFAST", "MORNING_SNACK", "LUNCH", "AFTERNOON_SNACK", "DINNER", "SUPPER"] as const;
  const plan = await db.mealPlan.create({
    data: {
      nutritionistId: nutri.id,
      studentId,
      name: `Plano ${mealCount} Refeições`,
      status: "PUBLISHED",
      version: 1,
      validFrom: addDaysToLocalDate(formatLocalDate(new Date(), "America/Sao_Paulo"), -5),
      validUntil: validUntil ?? null,
      publishedAt: new Date(),
      meals: {
        create: Array.from({ length: mealCount }).map((_, idx) => ({
          slotType: slotCycle[idx % slotCycle.length],
          title: `Refeição ${idx + 1}`,
          scheduledTime: `${String(7 + idx * 2).padStart(2, "0")}:00`,
          orderIndex: idx,
          modality: "FIXED",
          configJson: { fixedItems: [{ name: "Alimento teste", grams: 100 }] },
        })),
      },
    },
    include: { meals: { orderBy: { orderIndex: "asc" } } },
  });
  return { nutri, plan };
}

after(async () => {
  if (createdUserIds.length > 0) {
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
});

describe("Minha Rotina v2 — Integração Nutrição, Hábitos e Lembretes", () => {
  it("calcula progresso real sem plano (0 refeições), com 4 refeições e com 6 refeições, atualizando ao registrar", async () => {
    const { profile } = await makeStudentFixture("progress");
    const today = formatLocalDate(new Date(), "America/Sao_Paulo");

    // 1. Sem plano nutricional ativo -> mealPlanSection = null (0 refeições fictícias)
    const noPlanRoutine = await getStudentRoutine(profile.id, today);
    assert.equal(noPlanRoutine.mealPlanSection, null);
    const baseTotal = noPlanRoutine.dailyProgress.totalCount;
    assert.equal(noPlanRoutine.dailyProgress.completedCount, 0);

    // 2. Plano com 4 refeições -> adiciona exatamente 4 ao total
    const { plan: plan4 } = await makeNutriAndPlanFixture(profile.id, 4);
    const r4 = await getStudentRoutine(profile.id, today);
    assert.ok(r4.mealPlanSection);
    assert.equal(r4.mealPlanSection.totalCount, 4);
    assert.equal(r4.mealPlanSection.completedCount, 0);
    assert.equal(r4.dailyProgress.totalCount, baseTotal + 4);
    assert.ok(r4.mealPlanSection.meals[0].href.includes(`mealId=${plan4.meals[0].id}`));
    assert.ok(r4.mealPlanSection.meals[0].href.includes(`date=${today}`));

    // 3. Registrar 1 refeição via módulo de Nutrição -> reflete imediatamente na Rotina
    await logStudentMeal(profile.id, {
      mealPlanId: plan4.id,
      mealPlanMealId: plan4.meals[0].id,
      mealTitleSnapshot: plan4.meals[0].title,
      localDate: today,
      loggedTime: "07:10",
      items: [{ name: "Alimento teste", grams: 100 }],
    });
    const r4After = await getStudentRoutine(profile.id, today);
    assert.equal(r4After.mealPlanSection?.completedCount, 1);
    assert.equal(r4After.dailyProgress.completedCount, 1);
    assert.equal(r4After.mealPlanSection?.meals[0].completed, true);

    // 4. Novo plano ativo com 6 refeições -> total dinâmico +6
    await makeNutriAndPlanFixture(profile.id, 6);
    const r6 = await getStudentRoutine(profile.id, today);
    assert.equal(r6.mealPlanSection?.totalCount, 6);
    assert.equal(r6.dailyProgress.totalCount, baseTotal + 6);

    // 5. Data fora da vigência -> não exibe refeições
    const futureDate = addDaysToLocalDate(today, 30);
    const { plan: expiringPlan } = await makeNutriAndPlanFixture(
      profile.id,
      3,
      addDaysToLocalDate(today, 2),
    );
    assert.ok(expiringPlan.id);
    const outOfRange = await getStudentRoutine(profile.id, futureDate);
    assert.equal(outOfRange.mealPlanSection, null);
  });

  it("permite criar, editar e excluir hábito pessoal, mas bloqueia edição de item do personal e outro aluno", async () => {
    const stuA = await makeStudentFixture("hab-a");
    const stuB = await makeStudentFixture("hab-b");
    const trainerUser = await db.user.create({
      data: {
        name: `Personal ${runTag}`,
        email: `${runTag}-pt@test.apexfit.local`,
        passwordHash: await hashPassword("Test@123456"),
        role: "TRAINER",
      },
    });
    createdUserIds.push(trainerUser.id);
    const trainer = await db.trainerProfile.create({ data: { userId: trainerUser.id } });
    await db.trainerStudent.create({
      data: { trainerId: trainer.id, studentId: stuA.profile.id, status: "ACTIVE" },
    });

    const today = formatLocalDate(new Date(), "America/Sao_Paulo");

    // Hábito pessoal
    const habit = await createRoutineScheduledItem(
      null,
      stuA.profile.id,
      { type: "HABIT", title: "Mobilidade 10m", scheduledDate: today, scheduledTime: "08:00" },
      stuA.user.id,
    );
    const edited = await updateRoutineScheduledItemDetails(stuA.profile.id, habit.id, {
      title: "Mobilidade 15m",
      description: "Ombros e quadril",
      scheduledDate: today,
      scheduledTime: "08:30",
    });
    assert.equal(edited.title, "Mobilidade 15m");

    // Outro aluno não pode editar/excluir (403)
    await assert.rejects(
      () =>
        updateRoutineScheduledItemDetails(stuB.profile.id, habit.id, {
          title: "Invasão",
          scheduledDate: today,
        }),
      /Acesso negado/,
    );
    await assert.rejects(
      () => deleteRoutineScheduledItem(stuB.profile.id, habit.id),
      /Acesso negado/,
    );

    // Item gerenciado pelo personal não pode ser editado/excluído pelo aluno (403)
    const trainerItem = await createRoutineScheduledItem(
      trainer.id,
      stuA.profile.id,
      { type: "CONSULTATION", title: "Reavaliação", scheduledDate: today, scheduledTime: "10:00" },
      trainerUser.id,
    );
    await assert.rejects(
      () =>
        updateRoutineScheduledItemDetails(stuA.profile.id, trainerItem.id, {
          title: "Alterado",
          scheduledDate: today,
        }),
      /Apenas o profissional/,
    );
    await assert.rejects(
      () => deleteRoutineScheduledItem(stuA.profile.id, trainerItem.id),
      /Apenas o profissional/,
    );

    // Aluno pode excluir o próprio hábito
    const del = await deleteRoutineScheduledItem(stuA.profile.id, habit.id);
    assert.equal(del.deleted, true);
  });

  it("lembretes: CRUD, intervalo de hidratação, idempotência, supressão quando concluído, adiar, reconciliação e isolamento", async () => {
    const stuA = await makeStudentFixture("rem-a");
    const stuB = await makeStudentFixture("rem-b");
    const today = formatLocalDate(new Date(), "America/Sao_Paulo");
    const { plan } = await makeNutriAndPlanFixture(stuA.profile.id, 3);
    const meal0 = plan.meals[0];

    const sessionUserA = {
      id: stuA.user.id,
      email: stuA.user.email,
      name: stuA.user.name,
      role: "STUDENT" as const,
      isActive: true,
      trainerId: null,
      studentId: stuA.profile.id,
    };

    // 1. Criar lembretes: hidratação por intervalo, sono e refeição vinculada
    const hydroRem = await createRoutineReminder(stuA.user.id, stuA.profile.id, {
      activityType: "HYDRATION",
      scheduleMode: "INTERVAL",
      intervalMinutes: 60,
      windowStartTime: "08:00",
      windowEndTime: "20:00",
    });
    assert.equal(hydroRem.scheduleMode, "INTERVAL");
    assert.ok(hydroRem.nextTriggerAt);

    const sleepRem = await createRoutineReminder(stuA.user.id, stuA.profile.id, {
      activityType: "SLEEP",
      scheduleMode: "FIXED_TIMES",
      times: ["22:30", "22:30"], // duplicado deve ser deduplicado
      allowDuringQuietHours: true,
    });
    assert.deepEqual(sleepRem.times, ["22:30"]);

    const mealRem = await createRoutineReminder(stuA.user.id, stuA.profile.id, {
      activityType: "MEAL",
      targetRefType: "MEAL_PLAN_MEAL",
      targetRefId: meal0.id,
      scheduleMode: "FIXED_TIMES",
      times: ["07:00"],
      leadMinutes: 10,
    });
    assert.ok(mealRem.targetLinkUrl?.includes(`mealId=${meal0.id}`));

    // 2. Isolamento entre alunos (403)
    await assert.rejects(
      () => updateRoutineReminder(stuB.profile.id, sleepRem.id, { enabled: false }),
      /Acesso negado/,
    );
    await assert.rejects(
      () => deleteRoutineReminder(stuB.profile.id, sleepRem.id),
      /Acesso negado/,
    );

    // 3. Disparo idempotente (força nextTriggerAt no passado e executa duas vezes)
    const pastTrigger = new Date(Date.now() - 5 * 60 * 1000);
    await db.routineReminder.update({
      where: { id: sleepRem.id },
      data: { nextTriggerAt: pastTrigger },
    });
    const firstRun = await evaluateDueRoutineReminders(sessionUserA, new Date());
    assert.equal(firstRun.fired, 1);
    const secondRun = await evaluateDueRoutineReminders(sessionUserA, new Date());
    assert.equal(secondRun.fired, 0);

    // 4. Supressão quando atividade já foi concluída hoje (check-in)
    const checkInRem = await createRoutineReminder(stuA.user.id, stuA.profile.id, {
      activityType: "CHECK_IN",
      scheduleMode: "FIXED_TIMES",
      times: ["20:00"],
      suppressIfCompleted: true,
      allowDuringQuietHours: true,
    });
    await upsertDailyCheckIn(stuA.profile.id, {
      localDate: today,
      mood: 4,
      energyLevel: 4,
      sleepQuality: 4,
      sleepHours: 7.5,
      fatigueLevel: 2,
      muscleRecovery: 4,
      motivationLevel: 4,
    });
    await db.routineReminder.update({
      where: { id: checkInRem.id },
      data: { nextTriggerAt: new Date(Date.now() - 2 * 60 * 1000) },
    });
    const suppressedRun = await evaluateDueRoutineReminders(sessionUserA, new Date());
    assert.equal(suppressedRun.suppressed, 1);
    assert.equal(suppressedRun.fired, 0);

    // 5. Adiar (snooze) 10 min gera próxima ocorrência única
    const snoozed = await snoozeRoutineReminder(stuA.profile.id, sleepRem.id, 10);
    assert.ok(snoozed.snoozeUntil);

    // 6. Notificação de teste não cria registro de atividade
    const logsBefore = await db.mealLog.count({ where: { studentId: stuA.profile.id } });
    const testRes = await sendTestRoutineReminder(sessionUserA, mealRem.id);
    assert.equal(testRes.ok, true);
    const logsAfter = await db.mealLog.count({ where: { studentId: stuA.profile.id } });
    assert.equal(logsAfter, logsBefore);

    // 7. Reconciliação desativa lembrete quando refeição/plano deixa de existir na versão ativa
    await makeNutriAndPlanFixture(stuA.profile.id, 2); // novo plano ativo substitui o anterior
    const reconciled = await reconcileMealPlanReminders(stuA.profile.id);
    assert.equal(reconciled.disabledCount, 1);
    const reloadedMealRem = await db.routineReminder.findUnique({ where: { id: mealRem.id } });
    assert.equal(reloadedMealRem?.enabled, false);
  });
});
