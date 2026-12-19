import "dotenv/config";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import { addDaysToLocalDate, formatLocalDate } from "../src/lib/timezone";
import { HttpError } from "../src/modules/tenant/guard";
import { DEFAULT_HYDRATION_CONTAINERS } from "../src/modules/hydration/contracts";
import {
  getStudentHydrationDashboard,
  logHydrationIntake,
  updateHydrationGoal,
  updateStudentHydrationGoalByTrainer,
} from "../src/modules/hydration/service";
import {
  createRoutineScheduledItem,
  getStudentCheckInsForTrainer,
  getStudentRoutine,
  updateRoutineItemStatus,
  upsertDailyCheckIn,
} from "../src/modules/routine/service";
import {
  listUserNotifications,
  processDueScheduledNotifications,
  scheduleNotification,
} from "../src/modules/notifications/service";
import {
  getTrainerRetentionDashboard,
  resolveRetentionAlert,
  updateRetentionConfig,
} from "../src/modules/retention/service";
import { evaluateStudentGamification } from "../src/modules/gamification/service";
import { createPhysicalAssessment, publishPhysicalAssessment } from "../src/modules/assessments/service";

describe("Fase 2 Completa — Rotina/Check-in, Hidratação 3D, Notificações, Retenção e Gamificação", () => {
  const suffix = String(Date.now());
  const createdUserIds: string[] = [];

  let trainerAId = "";
  let trainerAUserId = "";
  let trainerBId = "";
  let trainerBUserId = "";
  let studentAId = "";
  let studentAUserId = "";
  let studentBId = "";

  const tz = "America/Sao_Paulo";
  const today = formatLocalDate(new Date(), tz);
  const yesterday = addDaysToLocalDate(today, -1);

  before(async () => {
    const pwHash = await hashPassword("TesteFase2@123");

    const tA = await db.user.create({
      data: {
        name: `Personal A F2 ${suffix}`,
        email: `trainer.a.f2.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "TRAINER",
        isActive: true,
        trainerProfile: { create: { cref: "100100-G/SP" } },
      },
      include: { trainerProfile: true },
    });
    trainerAUserId = tA.id;
    trainerAId = tA.trainerProfile!.id;
    createdUserIds.push(tA.id);

    const tB = await db.user.create({
      data: {
        name: `Personal B F2 ${suffix}`,
        email: `trainer.b.f2.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "TRAINER",
        isActive: true,
        trainerProfile: { create: { cref: "200200-G/RJ" } },
      },
      include: { trainerProfile: true },
    });
    trainerBUserId = tB.id;
    trainerBId = tB.trainerProfile!.id;
    createdUserIds.push(tB.id);

    const sA = await db.user.create({
      data: {
        name: `Aluno A F2 ${suffix}`,
        email: `student.a.f2.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "STUDENT",
        isActive: true,
        lastAccessAt: new Date(),
        lgpdConsentAt: new Date(),
        studentProfile: {
          create: { goal: "Condicionamento", timezone: tz },
        },
      },
      include: { studentProfile: true },
    });
    studentAUserId = sA.id;
    studentAId = sA.studentProfile!.id;
    createdUserIds.push(sA.id);

    const sB = await db.user.create({
      data: {
        name: `Aluno B F2 ${suffix}`,
        email: `student.b.f2.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "STUDENT",
        isActive: true,
        lgpdConsentAt: new Date(),
        studentProfile: {
          create: { goal: "Força", timezone: tz },
        },
      },
      include: { studentProfile: true },
    });
    studentBId = sB.studentProfile!.id;
    createdUserIds.push(sB.id);

    await db.trainerStudent.createMany({
      data: [
        { trainerId: trainerAId, studentId: studentAId, status: "ACTIVE" },
        { trainerId: trainerBId, studentId: studentBId, status: "ACTIVE" },
      ],
    });
  });

  after(async () => {
    if (createdUserIds.length > 0) {
      await db.auditLog.deleteMany({
        where: { actorUserId: { in: createdUserIds } },
      });
      await db.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await db.$disconnect();
  });

  it("1. Minha Rotina + Check-in diário: calendário mensal, 6 status, reagendamento, idempotência e privacidade", async () => {
    const habit = await createRoutineScheduledItem(null, studentAId, {
      type: "HABIT",
      title: "Alongamento 15min",
      scheduledDate: today,
    });
    const inProg = await updateRoutineItemStatus(studentAId, habit.id, "IN_PROGRESS");
    assert.equal(inProg.status, "IN_PROGRESS");

    const tomorrow = addDaysToLocalDate(today, 1);
    const rescheduled = await updateRoutineItemStatus(
      studentAId,
      habit.id,
      "RESCHEDULED",
      tomorrow,
    );
    assert.equal(rescheduled.status, "RESCHEDULED");
    assert.equal(rescheduled.scheduledDate, tomorrow);

    // Check-in privado NÃO aparece ao personal; idempotente via clientMutationId
    const ci1 = await upsertDailyCheckIn(studentAId, {
      localDate: today,
      mood: 4,
      energyLevel: 4,
      sleepQuality: 3,
      sleepHours: 7,
      fatigueLevel: 2,
      muscleRecovery: 4,
      motivationLevel: 5,
      shareWithTrainer: false,
      clientMutationId: `ci-f2-${suffix}`,
    });
    const ciDup = await upsertDailyCheckIn(studentAId, {
      localDate: today,
      mood: 1,
      energyLevel: 1,
      sleepQuality: 1,
      fatigueLevel: 5,
      muscleRecovery: 1,
      motivationLevel: 1,
      shareWithTrainer: true,
      clientMutationId: `ci-f2-${suffix}`,
    });
    assert.equal(ciDup.id, ci1.id);
    assert.equal(ciDup.mood, 4);

    const trainerViewPrivate = await getStudentCheckInsForTrainer(
      trainerAId,
      studentAId,
      trainerAUserId,
    );
    assert.equal(trainerViewPrivate.length, 0);

    // Aluno não pode alterar compromisso gerenciado pelo personal
    const trainerAssessment = await createRoutineScheduledItem(
      trainerAId,
      studentAId,
      {
        type: "PHYSICAL_ASSESSMENT",
        title: "Avaliação Presencial",
        scheduledDate: today,
      },
      trainerAUserId,
    );
    await assert.rejects(
      () => updateRoutineItemStatus(studentAId, trainerAssessment.id, "CANCELLED"),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    // Compartilha check-in de hoje, atualiza nota sem shareWithTrainer preservando privacidade e bloqueia cross-tenant
    await upsertDailyCheckIn(studentAId, {
      localDate: today,
      mood: 3,
      energyLevel: 3,
      sleepQuality: 3,
      fatigueLevel: 2,
      muscleRecovery: 3,
      motivationLevel: 3,
      shareWithTrainer: false,
    });
    const preservedPrivate = await upsertDailyCheckIn(studentAId, {
      localDate: today,
      mood: 4,
      energyLevel: 4,
      sleepQuality: 4,
      fatigueLevel: 2,
      muscleRecovery: 4,
      motivationLevel: 4,
    });
    assert.equal(preservedPrivate.shareWithTrainer, false);

    await upsertDailyCheckIn(studentAId, {
      localDate: today,
      mood: 5,
      energyLevel: 4,
      sleepQuality: 4,
      sleepHours: 8,
      fatigueLevel: 2,
      muscleRecovery: 4,
      motivationLevel: 5,
      shareWithTrainer: true,
    });
    const trainerViewShared = await getStudentCheckInsForTrainer(
      trainerAId,
      studentAId,
      trainerAUserId,
    );
    assert.equal(trainerViewShared.length, 1);

    await assert.rejects(
      () => getStudentCheckInsForTrainer(trainerBId, studentAId, trainerBUserId),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    const routine = await getStudentRoutine(studentAId, today);
    assert.ok(routine.monthlyCalendar.days.length >= 28);
    assert.ok(routine.todayCheckIn);
    assert.equal(routine.todayCheckIn?.mood, 5);
  });

  it("2. Hidratação Inteligente + Notificações Agendadas: presets 200-1000ml, ajuste pelo personal e suspensão ao bater meta", async () => {
    const presetVolumes = DEFAULT_HYDRATION_CONTAINERS.map((c) => c.volumeMl);
    for (const v of [200, 250, 300, 500, 750, 1000]) {
      assert.ok(presetVolumes.includes(v));
    }

    // Personal A ajusta meta do aluno A; Personal B é bloqueado (403)
    const updatedGoal = await updateStudentHydrationGoalByTrainer(
      trainerAId,
      studentAId,
      trainerAUserId,
      2000,
    );
    assert.equal(updatedGoal.dailyTargetMl, 2000);

    await assert.rejects(
      () =>
        updateStudentHydrationGoalByTrainer(
          trainerBId,
          studentAId,
          trainerBUserId,
          3000,
        ),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    // Configura janela ampla para o lembrete
    await updateHydrationGoal(studentAId, {
      reminderEnabled: true,
      reminderStartTime: "00:00",
      reminderEndTime: "23:59",
      reminderDaysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      suspendWhenGoalMet: true,
    });

    const pastDue = new Date(Date.now() - 60_000);
    await scheduleNotification({
      userId: studentAUserId,
      type: "HYDRATION_REMINDER",
      title: "Hora de beber água!",
      body: "Registre seu consumo.",
      scheduledFor: pastDue,
      dedupeKey: `sched-hydro-f2-${suffix}`,
    });
    const tomorrowDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await scheduleNotification({
      userId: studentAUserId,
      type: "HYDRATION_REMINDER",
      title: "Lembrete amanhã",
      body: "Não deve ser pulado hoje.",
      scheduledFor: tomorrowDate,
      dedupeKey: `sched-hydro-tomorrow-f2-${suffix}`,
    });

    // Registra 2000 ml + 1500 ml extra no mesmo dia (excesso não gera lembrete nem XP duplicado)
    await logHydrationIntake(studentAId, {
      volumeMl: 1000,
      containerLabel: "Squeeze 1 L",
      localDate: today,
      clientMutationId: `hyd-a-${suffix}`,
    });
    await logHydrationIntake(studentAId, {
      volumeMl: 1000,
      containerLabel: "Squeeze 1 L",
      localDate: today,
      clientMutationId: `hyd-b-${suffix}`,
    });
    await logHydrationIntake(studentAId, {
      volumeMl: 1500,
      containerLabel: "Extra",
      localDate: today,
      clientMutationId: `hyd-c-${suffix}`,
    });

    const dueRes = await processDueScheduledNotifications(
      {
        id: studentAUserId,
        email: "",
        name: "",
        role: "STUDENT",
        isActive: true,
        trainerId: null,
        studentId: studentAId,
      },
      new Date(),
      tz,
    );
    assert.equal(dueRes.sentCount, 0);

    const hydroDash = await getStudentHydrationDashboard(studentAId, today);
    assert.equal(hydroDash.todayTotalMl, 3500);
    assert.ok(hydroDash.lastLoggedAt);
    assert.equal(hydroDash.weeklyStats.daysGoalMet, 1);

    // Lembrete de AMANHÃ continua PENDING (não foi pulado ao bater a meta de hoje)
    const tomorrowNotif = await db.scheduledNotification.findUnique({
      where: { dedupeKey: `sched-hydro-tomorrow-f2-${suffix}` },
    });
    assert.equal(tomorrowNotif?.status, "PENDING");

    const notifList = await listUserNotifications(
      {
        id: studentAUserId,
        email: "",
        name: "",
        role: "STUDENT",
        isActive: true,
        trainerId: null,
        studentId: studentAId,
      },
      { category: "ACHIEVEMENTS" },
    );
    assert.ok(notifList.notifications.some((n) => n.type === "ACHIEVEMENT_UNLOCKED"));
  });

  it("3. Inteligência de Retenção: regras configuráveis, classificação Verde/Amarelo/Vermelho, retorno e resolução sem duplicação", async () => {
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    // Cria duas corridas: uma há 10 dias e outra hoje -> caracteriza STUDENT_RETURNED!
    await db.runningSession.createMany({
      data: [
        {
          trainerId: trainerAId,
          studentId: studentAId,
          localDate: addDaysToLocalDate(today, -10),
          environment: "STREET",
          status: "COMPLETED",
          distanceKm: 3.0,
          durationSeconds: 1000,
          startedAt: tenDaysAgo,
          finishedAt: tenDaysAgo,
          dataQualityFlag: "COMPLETE",
        },
        {
          trainerId: trainerAId,
          studentId: studentAId,
          localDate: today,
          environment: "STREET",
          status: "COMPLETED",
          distanceKm: 5.2,
          durationSeconds: 1600,
          startedAt: new Date(),
          finishedAt: new Date(),
          dataQualityFlag: "COMPLETE",
        },
      ],
    });

    await updateRetentionConfig(trainerAId, trainerAUserId, {
      daysWithoutAccessAlert: 3,
      daysWithoutWorkoutAlert: 3,
      lowFrequencyMinPerWeek: 2,
      inactivityReturnDays: 7,
      ruleReturnedEnabled: true,
      ruleLowFrequencyEnabled: true,
    });

    const dash1 = await getTrainerRetentionDashboard(trainerAId, trainerAUserId);
    const stRow = dash1.students.find((s) => s.studentId === studentAId);
    assert.ok(stRow);
    assert.equal(stRow.returnedRecently, true);
    assert.equal(dash1.activityTrend.length, 30);
    const retAlert = stRow.alerts.find((a) => a.category === "STUDENT_RETURNED");
    assert.ok(retAlert);

    // Marca alerta como tratado -> não duplica na próxima leitura
    await resolveRetentionAlert(trainerAId, studentAId, trainerAUserId, {
      category: retAlert.category,
      eventKey: retAlert.eventKey,
      note: "Parabenizado via WhatsApp.",
    });
    const dash2 = await getTrainerRetentionDashboard(trainerAId, trainerAUserId);
    const stRowAfter = dash2.students.find((s) => s.studentId === studentAId);
    assert.equal(
      stRowAfter?.alerts.some((a) => a.eventKey === retAlert.eventKey),
      false,
    );

    // Isolamento: Personal B não resolve alerta do Aluno A
    await assert.rejects(
      () =>
        resolveRetentionAlert(trainerBId, studentAId, trainerBUserId, {
          category: "NO_RECENT_ACCESS",
          eventKey: "fake",
        }),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    // Desativar regra oculta alerta correspondente
    await updateRetentionConfig(trainerAId, trainerAUserId, {
      ruleNoAccessEnabled: false,
      ruleNoWorkoutEnabled: false,
      ruleLowFrequencyEnabled: false,
      rulePlanExpiringEnabled: false,
      ruleAssessmentOverdueEnabled: false,
      ruleConsultationMissedEnabled: false,
      ruleGoalMissedEnabled: false,
      ruleReturnedEnabled: false,
    });
    const dashClean = await getTrainerRetentionDashboard(trainerAId, trainerAUserId);
    const stClean = dashClean.students.find((s) => s.studentId === studentAId);
    assert.equal(stClean?.classification, "GREEN");
  });

  it("4. Gamificação: XP idempotente sem premiar excessos, medalha 5K real, avaliação e desafios semanais/mensais", async () => {
    // Adiciona avaliação física publicada + corrida ontem com lacuna parcial
    const ass = await createPhysicalAssessment(
      trainerAId,
      studentAId,
      trainerAUserId,
      {
        assessmentDate: today,
        status: "DRAFT",
        weightKg: 78,
        heightCm: 178,
      },
    );
    await publishPhysicalAssessment(trainerAId, ass.id, trainerAUserId);

    // Prescrição com dias de descanso para garantir streak preservado
    await db.runningPrescription.create({
      data: {
        trainerId: trainerAId,
        studentId: studentAId,
        dailyGoalKm: 5,
        weeklyGoalKm: 5,
        runDaysOfWeek: [1, 3, 5],
        restDaysOfWeek: [0, 2, 4, 6],
        allowedEnvironment: "BOTH",
      },
    });

    // Ontem também teve hidratação batida
    await logHydrationIntake(studentAId, {
      volumeMl: 2000,
      containerLabel: "Meta ontem",
      localDate: yesterday,
      clientMutationId: `hyd-yest-${suffix}`,
    });

    const g1 = await evaluateStudentGamification(studentAId, { notify: true });
    const g2 = await evaluateStudentGamification(studentAId, { notify: true });

    // Reavaliação NÃO duplica XP nem medalhas
    assert.equal(g2.totalXp, g1.totalXp);
    assert.equal(g2.unlockedCount, g1.unlockedCount);

    // Excesso de água no dia de hoje gerou APENAS 1 transação de XP de hidratação hoje
    const hydroXpToday = await db.xpTransaction.count({
      where: {
        studentId: studentAId,
        sourceType: "HYDRATION",
        sourceId: today,
      },
    });
    assert.equal(hydroXpToday, 1);

    const unlockedCodes = new Set(
      g2.achievements.filter((a) => a.unlocked).map((a) => a.code),
    );
    assert.ok(unlockedCodes.has("FIRST_RUN"));
    assert.ok(unlockedCodes.has("FIRST_5K"));
    assert.ok(unlockedCodes.has("HYDRATION_GOAL_FIRST"));
    assert.ok(unlockedCodes.has("FIRST_ASSESSMENT"));
    assert.ok(g2.streaks.hydrationStreakDays >= 2);
    assert.ok(g2.challenges.some((c) => c.period === "WEEKLY"));
    assert.ok(g2.challenges.some((c) => c.period === "MONTHLY"));
    assert.ok(g2.challenges.some((c) => c.code === "WK_RUN_GOAL" && c.status === "COMPLETED"));
  });
});
