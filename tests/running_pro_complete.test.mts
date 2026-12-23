import "dotenv/config";
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { db } from "../src/lib/db";
import {
  auditSessionDataIntegrity,
  buildProgressiveKmTargets,
  calculatePrescriptionSummary,
  comparePlannedVsActual,
  detectDuplicateExternalActivity,
  expandStages,
  paceToSpeedKmH,
  speedKmHToPace,
} from "../src/modules/running/pro-engine";
import {
  createRaceGoal,
  createRunningGroup,
  createScheduledRunningWorkout,
  duplicateRunningCycle,
  getRunnerMonthlyDashboard,
  getRunningCoachingDashboard,
  getStudentRunningCalendar,
  getTrainerPeriodReport,
  ingestExternalActivityFixture,
  replyToRunningFeedback,
  submitRunningFeedback,
} from "../src/modules/running/pro-service";
import {
  recordManualRunningSession,
  startRunningSession,
  updateRunningSession,
} from "../src/modules/running/service";

describe("Running Pro — Motor Determinístico e Integração Completa", () => {
  const createdGroupIds: string[] = [];
  const createdWorkoutIds: string[] = [];
  const createdRaceIds: string[] = [];
  const createdSessionIds: string[] = [];

  after(async () => {
    if (createdSessionIds.length > 0) {
      await db.runningAlert.deleteMany({
        where: { sessionId: { in: createdSessionIds } },
      });
      await db.runningExternalSyncAudit.deleteMany({
        where: { matchedSessionId: { in: createdSessionIds } },
      });
      await db.runningSessionFeedback.deleteMany({
        where: { sessionId: { in: createdSessionIds } },
      });
      await db.runningSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
    if (createdWorkoutIds.length > 0) {
      await db.runningScheduledWorkout.deleteMany({
        where: { id: { in: createdWorkoutIds } },
      });
    }
    if (createdRaceIds.length > 0) {
      await db.runningRaceGoal.deleteMany({
        where: { id: { in: createdRaceIds } },
      });
    }
    if (createdGroupIds.length > 0) {
      await db.runningGroup.deleteMany({
        where: { id: { in: createdGroupIds } },
      });
    }
    await db.$disconnect();
  });

  it("1. Pace→esteira (6:00/km = 10 km/h) e média ponderada != média aritmética", () => {
    assert.equal(paceToSpeedKmH(360), 10);
    assert.equal(speedKmHToPace(10), 360);

    // 1 km @ 6:00 (360s) + 4 km @ 5:00 (300s * 4 = 1200s) -> total 1560s / 5km = 312s/km (5:12/km)
    // Média aritmética errada seria (360 + 300) / 2 = 330s/km
    const res = calculatePrescriptionSummary({
      stages: [
        { id: "a", type: "WARMUP", label: "Aquec", distanceKm: 1, targetPaceSecPerKm: 360 },
        { id: "b", type: "RUN", label: "Ritmo", distanceKm: 4, targetPaceSecPerKm: 300 },
      ],
    });
    assert.equal(res.weightedAvgPaceSecPerKm, 312);
    assert.notEqual(res.weightedAvgPaceSecPerKm, 330);
    assert.equal(res.totalDistanceKm, 5);
    assert.equal(res.totalDurationSec, 1560);
  });

  it("2. Não inventa distância para etapa somente por tempo sem pace/velocidade e gera alertas", () => {
    const res = calculatePrescriptionSummary({
      stages: [
        { id: "t1", type: "RUN", label: "Corrida livre 20m", durationSeconds: 1200 },
      ],
      targetDistanceKm: 5,
    });
    assert.equal(res.totalDistanceKm, null);
    assert.equal(res.hasTimeOnlyWithoutPace, true);
    assert.ok(res.warnings.length > 0);
  });

  it("3. Expande repetições de blocos e gera estratégia progressiva por km", () => {
    const expanded = expandStages([
      { id: "w", type: "WARMUP", label: "Aquecimento", durationSeconds: 300 },
      {
        id: "s",
        type: "SPRINT",
        label: "Tiro 400m",
        distanceMeters: 400,
        targetPaceSecPerKm: 270,
        repetitions: 3,
        recoverySeconds: 90,
      },
      { id: "c", type: "COOLDOWN", label: "Volta à calma", durationSeconds: 300 },
    ]);
    // 1 warmup + 3 sprints + 2 recoveries + 1 cooldown = 7
    assert.equal(expanded.length, 7);

    const prog = buildProgressiveKmTargets(5, 360, 300, 10);
    assert.equal(prog.length, 5);
    assert.equal(prog[0].targetPaceSecPerKm, 360);
    assert.equal(prog[4].targetPaceSecPerKm, 300);
  });

  it("4. Comparador planejado×realizado NÃO trata mais rápido como melhor automaticamente", () => {
    const expanded = expandStages([
      {
        id: "r1",
        type: "RUN",
        label: "Rodagem leve",
        distanceKm: 2,
        targetPaceSecPerKm: 360,
        paceMinSecPerKm: 350,
        paceMaxSecPerKm: 375,
      },
    ]);
    const comp = comparePlannedVsActual(expanded, [
      {
        stageIndex: 0,
        stageId: "r1",
        label: "Rodagem leve",
        type: "RUN",
        repetitionNumber: 1,
        actualDurationSeconds: 600, // 5:00/km — mais rápido que a faixa leve!
        actualDistanceKm: 2,
        status: "COMPLETED",
      },
    ]);
    assert.equal(comp[0].status, "FASTER_THAN_TARGET");
    assert.match(comp[0].note, /revisar/i);
  });

  it("5. Auditoria de integridade sinaliza anomalias sem apagar dados", () => {
    const badPace = auditSessionDataIntegrity({ distanceKm: 5, durationSeconds: 400 }); // 1:20/km
    assert.equal(badPace.flag, "ANOMALY_REVIEW");

    const okRun = auditSessionDataIntegrity({ distanceKm: 5, durationSeconds: 1650 }); // 5:30/km
    assert.equal(okRun.flag, "VERIFIED");

    const treadmillMismatch = auditSessionDataIntegrity({
      distanceKm: 10,
      durationSeconds: 1800,
      treadmillSpeedKmH: 8,
    });
    assert.equal(treadmillMismatch.flag, "ANOMALY_REVIEW");
  });

  it("6. Deduplicação externa evita soma tripla e reconcilia métricas fisiológicas", () => {
    const started = new Date("2026-12-20T09:00:00Z");
    const existing = [
      {
        id: "sess_local_1",
        startedAt: started,
        distanceKm: 5.0,
        durationSeconds: 1800,
        externalProvider: null,
        externalActivityId: null,
        hasPhysiological: false,
        hasBiomechanics: false,
      },
    ];

    const watchImport = detectDuplicateExternalActivity(
      {
        provider: "APPLE_WATCH",
        externalActivityId: "aw-123",
        startedAt: "2026-12-20T09:02:00Z",
        distanceKm: 5.08,
        durationSeconds: 1810,
        physiological: { hrAvgBpm: 158 },
      },
      existing,
    );
    assert.equal(watchImport.action, "RECONCILE");
    assert.equal(watchImport.matchedSessionId, "sess_local_1");

    const dupStrava = detectDuplicateExternalActivity(
      {
        provider: "STRAVA",
        externalActivityId: "st-999",
        startedAt: "2026-12-20T09:03:00Z",
        distanceKm: 4.95,
        durationSeconds: 1790,
      },
      [
        {
          ...existing[0],
          hasPhysiological: true,
        },
      ],
    );
    assert.equal(dupStrava.action, "DUPLICATE_IGNORED");
  });

  it("7. Fluxo real no PostgreSQL: grupo, trava, sessão salva antes do feedback, alertas, resposta, mensal, ciclo e dedup", async () => {
    const trainerUser = await db.user.findUnique({
      where: { email: "personal@academia.dev" },
      include: { trainerProfile: true },
    });
    const studentUser = await db.user.findUnique({
      where: { email: "aluno1@academia.dev" },
      include: { studentProfile: true },
    });

    if (!trainerUser?.trainerProfile || !studentUser?.studentProfile) {
      return; // ambiente sem seed demo
    }

    const trainerId = trainerUser.trainerProfile.id;
    const studentId = studentUser.studentProfile.id;

    // Cria grupo e vincula aluno
    const group = await createRunningGroup(trainerId, trainerUser.id, {
      name: "Grupo Teste Running Pro",
      targetLevel: "Intermediário",
      memberStudentIds: [studentId],
    });
    createdGroupIds.push(group.id);
    assert.equal(group.members.length, 1);

    // Agenda treino bloqueado no futuro e verifica bloqueio de início antecipado
    const lockedRes = await createScheduledRunningWorkout(trainerId, trainerUser.id, {
      studentId,
      cycleName: "Ciclo Teste RP",
      title: "Treino Bloqueado Futuro",
      scheduledDate: "2099-05-10",
      lockedUntilDate: "2099-05-10",
      workoutType: "LONG_RUN",
      allowedEnvironment: "STREET",
      targetDistanceKm: 12,
      stages: [
        { id: "lg1", type: "RUN", label: "Longão", distanceKm: 12, targetPaceSecPerKm: 360 },
      ],
    });
    createdWorkoutIds.push(...lockedRes.workouts.map((w) => w.id));

    await assert.rejects(
      () =>
        startRunningSession(studentId, {
          environment: "STREET",
          scheduledWorkoutId: lockedRes.workouts[0].id,
        }),
      /bloqueada/i,
    );

    // Prova com contagem regressiva
    const race = await createRaceGoal(trainerId, trainerUser.id, {
      studentId,
      raceName: "Meia de Teste RP",
      raceDate: "2099-06-01",
      distanceKm: 21.1,
      category: "HALF",
    });
    createdRaceIds.push(race.id);
    assert.ok(race.daysRemaining > 0);

    // Duplica ciclo sem alterar distância/intensidade automaticamente
    const dup = await duplicateRunningCycle(trainerId, trainerUser.id, {
      studentId,
      sourceCycleName: "Ciclo Teste RP",
      targetCycleName: "Ciclo Teste RP 2",
      shiftDays: 7,
      lockUntilScheduledDate: true,
    });
    createdWorkoutIds.push(...dup.workouts.map((w) => w.id));
    assert.equal(dup.duplicatedCount, 1);
    assert.equal(dup.workouts[0].targetDistanceKm, 12);

    // Salva sessão real ANTES do feedback e testa termômetro + alerta + resposta do treinador
    const manualSession = await recordManualRunningSession(studentId, {
      environment: "STREET",
      workoutType: "TEMPO_RUN",
      distanceKm: 6.2,
      durationSeconds: 1860,
      clientSessionUuid: `rp_test_${Date.now()}`,
      notes: "Teste integração Running Pro",
    });
    createdSessionIds.push(manualSession.id);

    const fbResult = await submitRunningFeedback(studentId, manualSession.id, {
      difficultyLevel: "VERY_HARD",
      rpe: 9,
      feltDiscomfort: true,
      wantsTrainerContact: true,
      comment: "Senti peso nas panturrilhas no km 5",
    });
    assert.equal(fbResult.feedback.difficultyLevel, "VERY_HARD");
    assert.equal(fbResult.feedback.rpe, 9);
    assert.ok(fbResult.alertsCreated >= 3);

    const replied = await replyToRunningFeedback(
      trainerId,
      fbResult.feedback.id,
      trainerUser.id,
      "Ótimo relato! Vamos conversar antes do próximo tiro.",
    );
    assert.match(replied.trainerReply ?? "", /conversar/i);

    // Verifica dashboard mensal (nunca converte FC ausente para 0) e dashboard assessoria
    const [monthly, cal, coachDash, periodRep] = await Promise.all([
      getRunnerMonthlyDashboard(studentId),
      getStudentRunningCalendar(studentId, { anchorDate: "2026-12-20" }),
      getRunningCoachingDashboard(trainerId),
      getTrainerPeriodReport(trainerId, studentId, trainerUser.id, {
        rangeType: "MONTHLY",
      }),
    ]);
    assert.ok(monthly.totalSessions >= 1);
    assert.ok(cal.raceGoals.some((r) => r.id === race.id));
    assert.ok(coachDash.summary.openAlertsCount >= 1);
    assert.ok(periodRep.sessions.some((s) => s.id === manualSession.id));

    // Testa endpoint de staging/deduplicação Fase 5
    const importTest = await ingestExternalActivityFixture(studentId, {
      provider: "STRAVA",
      externalActivityId: `rp_ext_${Date.now()}`,
      startedAt: manualSession.startedAt,
      distanceKm: manualSession.distanceKm,
      durationSeconds: manualSession.durationSeconds,
      physiological: { hrAvgBpm: 162, caloriesTotal: 420 },
      isTestFixture: true,
    });
    assert.equal(importTest.decision.action, "RECONCILE");
    assert.equal(importTest.sessionId, manualSession.id);

    // Confirma privacidade/limpeza de rota não quebra
    const updatedPriv = await updateRunningSession(
      studentId,
      manualSession.id,
      "UPDATE_PRIVACY",
      { shareWithNutritionist: false },
    );
    assert.equal(updatedPriv.shareWithNutritionist, false);
  });
});
