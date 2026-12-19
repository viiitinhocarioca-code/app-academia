import "dotenv/config";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import { addDaysToLocalDate, formatLocalDate } from "../src/lib/timezone";
import { HttpError } from "../src/modules/tenant/guard";
import {
  deleteHydrationLog,
  getStudentHydrationDashboard,
  syncHydrationBatch,
  updateHydrationGoal,
  updateHydrationLog,
} from "../src/modules/hydration/service";
import {
  getStudentRunningDashboard,
  getTrainerStudentRunningOverview,
  recordManualRunningSession,
  startRunningSession,
  updateRunningSession,
  upsertStudentRunningPrescription,
} from "../src/modules/running/service";
import {
  createRoutineScheduledItem,
  getStudentRoutine,
  updateRoutineItemStatus,
} from "../src/modules/routine/service";
import {
  getTrainerRetentionDashboard,
  recordRetentionFollowUp,
  updateRetentionConfig,
} from "../src/modules/retention/service";
import {
  createNotification,
  isWithinQuietHours,
  listUserNotifications,
  markNotificationRead,
  updateNotificationPreference,
} from "../src/modules/notifications/service";

describe("Continuidade Carbon — Hidratação, Corrida, Minha Rotina, Retenção e Notificações", () => {
  const suffix = String(Date.now());
  const createdUserIds: string[] = [];

  let trainerAId = "";
  let trainerAUserId = "";
  let trainerBId = "";
  let trainerBUserId = "";
  let studentAId = "";
  let studentAUserId = "";
  let studentBId = "";
  let studentBUserId = "";

  before(async () => {
    const pwHash = await hashPassword("TesteCarbon@123");

    const tA = await db.user.create({
      data: {
        name: `Personal Carbon A ${suffix}`,
        email: `trainer.a.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "TRAINER",
        isActive: true,
        trainerProfile: { create: { cref: "999999-G/SP" } },
      },
      include: { trainerProfile: true },
    });
    trainerAUserId = tA.id;
    trainerAId = tA.trainerProfile!.id;
    createdUserIds.push(tA.id);

    const tB = await db.user.create({
      data: {
        name: `Personal Carbon B ${suffix}`,
        email: `trainer.b.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "TRAINER",
        isActive: true,
        trainerProfile: { create: { cref: "888888-G/SP" } },
      },
      include: { trainerProfile: true },
    });
    trainerBUserId = tB.id;
    trainerBId = tB.trainerProfile!.id;
    createdUserIds.push(tB.id);

    const sA = await db.user.create({
      data: {
        name: `Aluno Carbon A ${suffix}`,
        email: `student.a.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "STUDENT",
        isActive: true,
        lgpdConsentAt: new Date(),
        studentProfile: {
          create: {
            goal: "Hipertrofia e 5K",
            timezone: "America/Sao_Paulo",
          },
        },
      },
      include: { studentProfile: true },
    });
    studentAUserId = sA.id;
    studentAId = sA.studentProfile!.id;
    createdUserIds.push(sA.id);

    const sB = await db.user.create({
      data: {
        name: `Aluno Carbon B ${suffix}`,
        email: `student.b.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "STUDENT",
        isActive: true,
        lgpdConsentAt: new Date(),
        studentProfile: {
          create: {
            goal: "Condicionamento",
            timezone: "America/Sao_Paulo",
          },
        },
      },
      include: { studentProfile: true },
    });
    studentBUserId = sB.id;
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

  it("1. Hidratação: recipientes, sync offline idempotente, reinício por data/fuso preservando histórico e isolamento entre alunos", async () => {
    await updateHydrationGoal(studentAId, {
      dailyTargetMl: 2000,
      timezone: "America/Sao_Paulo",
      containers: [
        { id: "squeeze", label: "Squeeze Pro", volumeMl: 600, kind: "bottle" },
      ],
    });

    const today = formatLocalDate(new Date(), "America/Sao_Paulo");
    const yesterday = addDaysToLocalDate(today, -1);
    const mutationId1 = `mut-1-${suffix}`;
    const mutationId2 = `mut-2-${suffix}`;

    // Sync offline em lote incluindo registro de ontem e de hoje
    const sync1 = await syncHydrationBatch(studentAId, [
      {
        clientMutationId: mutationId1,
        action: "CREATE",
        queuedAt: new Date().toISOString(),
        payload: {
          volumeMl: 800,
          containerLabel: "Squeeze Pro",
          loggedAt: new Date(Date.now() - 86400_000).toISOString(),
          localDate: yesterday,
        },
      },
      {
        clientMutationId: mutationId2,
        action: "CREATE",
        queuedAt: new Date().toISOString(),
        payload: {
          volumeMl: 600,
          containerLabel: "Squeeze Pro",
          loggedAt: new Date().toISOString(),
          localDate: today,
        },
      },
    ]);

    assert.equal(sync1.syncedMutationIds.length, 2);
    assert.equal(sync1.dashboard.todayTotalMl, 600);

    // Reenvio duplicado do mesmo clientMutationId deve ser idempotente (sem somar em dobro)
    const syncDuplicate = await syncHydrationBatch(studentAId, [
      {
        clientMutationId: mutationId2,
        action: "CREATE",
        queuedAt: new Date().toISOString(),
        payload: {
          volumeMl: 600,
          containerLabel: "Squeeze Pro",
          loggedAt: new Date().toISOString(),
          localDate: today,
        },
      },
    ]);
    assert.equal(syncDuplicate.dashboard.todayTotalMl, 600);

    // Dia seguinte ("reinício do contador") começa em 0 mantendo ontem no resumo semanal
    const tomorrow = addDaysToLocalDate(today, 1);
    const tomorrowDash = await getStudentHydrationDashboard(studentAId, tomorrow);
    assert.equal(tomorrowDash.todayTotalMl, 0);
    const yesterdaySummary = tomorrowDash.weeklySummary.find(
      (d) => d.localDate === yesterday,
    );
    assert.equal(yesterdaySummary?.totalMl, 800);

    // Edição e exclusão funcionam para o dono, e são bloqueadas (403) para outro aluno
    const todayLogId = sync1.dashboard.todayLogs[0].id;
    const edited = await updateHydrationLog(studentAId, todayLogId, {
      volumeMl: 750,
    });
    assert.equal(edited.volumeMl, 750);

    await assert.rejects(
      () => deleteHydrationLog(studentBId, todayLogId),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    await deleteHydrationLog(studentAId, todayLogId);
    const afterDelete = await getStudentHydrationDashboard(studentAId, today);
    assert.equal(afterDelete.todayTotalMl, 0);
  });

  it("2. Corrida: prescrição + isolamento cross-tenant, cronômetro real, soma de múltiplas sessões e zero simulação de GPS/FC", async () => {
    const today = formatLocalDate(new Date(), "America/Sao_Paulo");
    const todayDow = new Date(`${today}T12:00:00Z`).getUTCDay();

    const prescription = await upsertStudentRunningPrescription(
      trainerAId,
      studentAId,
      trainerAUserId,
      {
        dailyGoalKm: 5,
        weeklyGoalKm: 15,
        runDaysOfWeek: [todayDow],
        restDaysOfWeek: [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== todayDow),
        allowedEnvironment: "STREET",
        expectedDurationMin: 30,
        targetPaceSecPerKm: 360,
        allowMultipleSessions: true,
        notes: "Ritmo leve na rua",
      },
    );
    assert.equal(prescription.dailyGoalKm, 5);

    // Isolamento multitenancy: Trainer B não lê nem prescreve para Aluno A
    await assert.rejects(
      () =>
        getTrainerStudentRunningOverview(trainerBId, studentAId, trainerBUserId),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    // Bloqueia ambiente não autorizado pela prescrição (STREET vs TREADMILL)
    await assert.rejects(
      () => startRunningSession(studentAId, { environment: "TREADMILL" }),
      (err: unknown) =>
        err instanceof HttpError && err.code === "RUNNING_ENV_NOT_ALLOWED",
    );

    // Cronômetro: iniciar -> pausar -> retomar -> finalizar
    const started = await startRunningSession(studentAId, {
      environment: "STREET",
      clientSessionUuid: `run-timer-${suffix}`,
    });
    assert.equal(started.status, "IN_PROGRESS");

    const paused = await updateRunningSession(studentAId, started.id, "PAUSE");
    assert.equal(paused.status, "PAUSED");

    const resumed = await updateRunningSession(studentAId, started.id, "RESUME");
    assert.equal(resumed.status, "IN_PROGRESS");

    const finished = await updateRunningSession(studentAId, started.id, "FINISH", {
      distanceKm: 3,
      durationSeconds: 900,
    });
    assert.equal(finished.status, "COMPLETED");
    assert.equal(finished.telemetry?.deviceConnected, false);
    assert.equal(finished.telemetry?.gpsPoints, null);
    assert.equal(finished.telemetry?.averageHeartRateBpm, null);
    assert.equal(finished.telemetry?.calculatedPaceSecPerKm, 300);

    // Segunda sessão manual no mesmo dia soma (allowMultipleSessions = true)
    await recordManualRunningSession(studentAId, {
      environment: "STREET",
      localDate: today,
      distanceKm: 2.5,
      durationSeconds: 800,
    });

    const dashAfterTwo = await getStudentRunningDashboard(studentAId, today);
    assert.equal(dashAfterTwo.todayCompletedKm, 5.5);
    assert.equal(dashAfterTwo.todayRemainingKm, 0);
    assert.equal(dashAfterTwo.todayProgressPercent, 100);

    // Quando allowMultipleSessions = false, segunda corrida no mesmo dia é bloqueada (409)
    await upsertStudentRunningPrescription(trainerAId, studentAId, trainerAUserId, {
      dailyGoalKm: 5,
      weeklyGoalKm: 15,
      runDaysOfWeek: [todayDow],
      restDaysOfWeek: [],
      allowedEnvironment: "BOTH",
      allowMultipleSessions: false,
    });

    await assert.rejects(
      () =>
        recordManualRunningSession(studentAId, {
          environment: "TREADMILL",
          localDate: today,
          distanceKm: 1.5,
          durationSeconds: 500,
        }),
      (err: unknown) =>
        err instanceof HttpError && err.code === "SINGLE_SESSION_ALREADY_DONE",
    );
  });

  it("3. Minha Rotina: unifica corrida, hidratação e avaliações reais com progresso e isolamento", async () => {
    const today = formatLocalDate(new Date(), "America/Sao_Paulo");

    const scheduled = await createRoutineScheduledItem(
      trainerAId,
      studentAId,
      {
        type: "PHYSICAL_ASSESSMENT",
        title: "Avaliação Física Inicial",
        scheduledDate: today,
        scheduledTime: "10:00",
      },
      trainerAUserId,
    );

    const routineBefore = await getStudentRoutine(studentAId, today);
    const categories = new Set(routineBefore.activities.map((a) => a.category));
    assert.ok(categories.has("RUNNING"));
    assert.ok(categories.has("HYDRATION"));
    assert.ok(categories.has("PHYSICAL_ASSESSMENT"));
    // Nutrição foi ativada na Fase 3; resta apenas o placeholder de sono avançado
    assert.equal(routineBefore.futureHabitPlaceholders.length, 1);

    // Aluno B não pode alterar item agendado do Aluno A
    await assert.rejects(
      () => updateRoutineItemStatus(studentBId, scheduled.id, "COMPLETED"),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    // Aluno A também não pode concluir/cancelar avaliação gerenciada pelo personal (403)
    await assert.rejects(
      () => updateRoutineItemStatus(studentAId, scheduled.id, "COMPLETED"),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    // Hábito pessoal do próprio aluno pode ser marcado como concluído
    const personalHabit = await createRoutineScheduledItem(
      null,
      studentAId,
      {
        type: "HABIT",
        title: "Mobilidade matinal",
        scheduledDate: today,
      },
    );
    await updateRoutineItemStatus(studentAId, personalHabit.id, "COMPLETED");
    const routineAfter = await getStudentRoutine(studentAId, today);
    const itemAfter = routineAfter.activities.find(
      (a) => a.scheduledItemId === personalHabit.id,
    );
    assert.equal(itemAfter?.completed, true);
  });

  it("4. CRM de Retenção: parâmetros configuráveis, detecção sem IA, follow-up e isolamento entre profissionais", async () => {
    const updatedConfig = await updateRetentionConfig(trainerAId, trainerAUserId, {
      daysWithoutAccessAlert: 3,
      daysWithoutWorkoutAlert: 2,
      lowFrequencyMinPerWeek: 3,
      planExpiringDaysAhead: 10,
    });
    assert.equal(updatedConfig.daysWithoutAccessAlert, 3);

    const crm = await getTrainerRetentionDashboard(trainerAId);
    assert.equal(crm.summary.totalActiveStudents, 1);
    assert.equal(crm.students[0].studentId, studentAId);
    assert.ok(
      crm.methodologyNote.includes("não comprova ausência presencial"),
      "Nota metodológica deve diferenciar ausência de registro de ausência comprovada",
    );

    // Como o Aluno A nunca teve login HTTP (lastAccessAt null) e teve 2 corridas (< 3 min/semana)
    const alertCats = new Set(crm.students[0].alerts.map((a) => a.category));
    assert.ok(alertCats.has("NO_RECENT_ACCESS"));
    assert.ok(alertCats.has("LOW_WEEKLY_FREQUENCY"));

    // Personal A registra follow-up do seu aluno
    const followUp = await recordRetentionFollowUp(
      trainerAId,
      studentAId,
      trainerAUserId,
      {
        category: "Check-in de aderência",
        channel: "WhatsApp",
        summary: "Confirmado ajuste de horários da semana.",
      },
    );
    assert.equal(followUp.studentId, studentAId);

    // Personal B não pode registrar follow-up para aluno do Personal A (403)
    await assert.rejects(
      () =>
        recordRetentionFollowUp(trainerBId, studentAId, trainerBUserId, {
          category: "Check-in",
          channel: "WhatsApp",
          summary: "Tentativa cross-tenant",
        }),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );
  });

  it("5. Central de Notificações: gatilhos reais, dedupeKey, horário de silêncio, preferências e isolamento", async () => {
    // 1. Janela noturna de silêncio (22:00 - 07:00)
    const quietAtMidnight = isWithinQuietHours(
      { quietHoursEnabled: true, quietStartTime: "22:00", quietEndTime: "07:00" },
      new Date("2026-12-18T03:00:00Z"), // 00:00 em America/Sao_Paulo (-03:00)
      "America/Sao_Paulo",
    );
    const awakeAtNoon = isWithinQuietHours(
      { quietHoursEnabled: true, quietStartTime: "22:00", quietEndTime: "07:00" },
      new Date("2026-12-18T15:00:00Z"), // 12:00 em America/Sao_Paulo
      "America/Sao_Paulo",
    );
    assert.equal(quietAtMidnight, true);
    assert.equal(awakeAtNoon, false);

    // 2. Gatilhos reais dos passos anteriores geraram notificações (RUNNING_SCHEDULED, RUNNING_GOAL_COMPLETED, ASSESSMENT_AVAILABLE)
    const studentInbox = await listUserNotifications({
      id: studentAUserId,
      name: "Aluno A",
      email: "",
      role: "STUDENT",
      isActive: true,
      trainerId: null,
      studentId: studentAId,
    });
    const types = new Set(studentInbox.notifications.map((n) => n.type));
    assert.ok(types.has("RUNNING_SCHEDULED"));
    assert.ok(types.has("RUNNING_GOAL_COMPLETED"));
    assert.ok(types.has("ASSESSMENT_AVAILABLE"));

    // 3. Prevenção de duplicata com dedupeKey
    const dedupeKey = `test-dedupe-${suffix}`;
    const first = await createNotification({
      userId: studentAUserId,
      trainerId: trainerAId,
      type: "WORKOUT_PUBLISHED",
      title: "Treino Teste",
      body: "Treino publicado",
      dedupeKey,
    });
    const duplicate = await createNotification({
      userId: studentAUserId,
      trainerId: trainerAId,
      type: "WORKOUT_PUBLISHED",
      title: "Treino Teste",
      body: "Treino publicado",
      dedupeKey,
    });
    assert.equal(first.created, true);
    assert.equal(duplicate.created, false);
    assert.equal(duplicate.skippedReason, "DUPLICATE");

    // 4. Tipo silenciado não é entregue
    await updateNotificationPreference(studentAUserId, {
      mutedTypes: ["WORKOUT_UPDATED"],
    });
    const mutedAttempt = await createNotification({
      userId: studentAUserId,
      type: "WORKOUT_UPDATED",
      title: "Treino Atualizado",
      body: "Não deve ser criado",
    });
    assert.equal(mutedAttempt.created, false);
    assert.equal(mutedAttempt.skippedReason, "MUTED_BY_PREFERENCE");

    // 5. Isolamento: Aluno B não marca notificação do Aluno A como lida (403)
    const notifId = first.notification!.id;
    await assert.rejects(
      () => markNotificationRead(studentBUserId, notifId),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    const marked = await markNotificationRead(studentAUserId, notifId);
    assert.ok(marked.readAt);
  });
});
