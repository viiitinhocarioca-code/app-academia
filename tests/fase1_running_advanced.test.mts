import "dotenv/config";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import { formatLocalDate } from "../src/lib/timezone";
import { HttpError } from "../src/modules/tenant/guard";
import {
  buildPrivacySafeSharedRoute,
  createGpsTrackerState,
  detectPotentialDuplicateActivity,
  evaluatePaceControl,
  haversineMeters,
  ingestGpsSample,
} from "../src/modules/running/gps-engine";
import {
  createRunningTemplate,
  getStudentRunningReport,
  getTrainerStudentRunningOverview,
  listRunningTemplates,
  recordManualRunningSession,
  startRunningSession,
  updateRunningSession,
  upsertStudentRunningPrescription,
} from "../src/modules/running/service";

describe("Fase 1 Bloco 2 — Running Avançado, Motor GPS, Ruído, Auto-Pause, Pace e Relatórios", () => {
  const suffix = String(Date.now());
  const createdUserIds: string[] = [];

  let trainerAId = "";
  let trainerAUserId = "";
  let trainerBId = "";
  let trainerBUserId = "";
  let studentAId = "";

  before(async () => {
    const pwHash = await hashPassword("TesteRunAdv@123");

    const tA = await db.user.create({
      data: {
        name: `Personal Run A ${suffix}`,
        email: `trainer.run.a.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "TRAINER",
        isActive: true,
        trainerProfile: { create: { cref: "555111-G/SP" } },
      },
      include: { trainerProfile: true },
    });
    trainerAUserId = tA.id;
    trainerAId = tA.trainerProfile!.id;
    createdUserIds.push(tA.id);

    const tB = await db.user.create({
      data: {
        name: `Personal Run B ${suffix}`,
        email: `trainer.run.b.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "TRAINER",
        isActive: true,
        trainerProfile: { create: { cref: "555222-G/SP" } },
      },
      include: { trainerProfile: true },
    });
    trainerBId = tB.trainerProfile!.id;
    trainerBUserId = tB.id;
    createdUserIds.push(tB.id);

    const sA = await db.user.create({
      data: {
        name: `Aluno Run A ${suffix}`,
        email: `student.run.a.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "STUDENT",
        isActive: true,
        lgpdConsentAt: new Date(),
        studentProfile: {
          create: { goal: "10K", timezone: "America/Sao_Paulo" },
        },
      },
      include: { studentProfile: true },
    });
    studentAId = sA.studentProfile!.id;
    createdUserIds.push(sA.id);

    await db.trainerStudent.create({
      data: { trainerId: trainerAId, studentId: studentAId, status: "ACTIVE" },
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

  it("1. Motor GPS + Filtro de Ruído: rejeita baixa precisão, saltos irreais, duplicatas, detecta lacuna e gera parciais de km", () => {
    const baseLat = -23.5505;
    const baseLng = -46.6333;
    const t0 = 1_700_000_000_000;

    let tracker = createGpsTrackerState();

    // 1. Primeiro ponto válido
    let res = ingestGpsSample(tracker, {
      latitude: baseLat,
      longitude: baseLng,
      accuracyMeters: 8,
      timestampMs: t0,
      altitudeMeters: 760,
    });
    assert.equal(res.accepted, true);
    tracker = res.state;

    // 2. Descarta leitura imprecisa (> 35m)
    res = ingestGpsSample(tracker, {
      latitude: baseLat + 0.0005,
      longitude: baseLng,
      accuracyMeters: 60,
      timestampMs: t0 + 5000,
    });
    assert.equal(res.accepted, false);
    assert.equal(res.rejectionReason, "LOW_ACCURACY");
    tracker = res.state;

    // 3. Descarta timestamp não monotônico
    res = ingestGpsSample(tracker, {
      latitude: baseLat + 0.0001,
      longitude: baseLng,
      accuracyMeters: 6,
      timestampMs: t0,
    });
    assert.equal(res.accepted, false);
    assert.equal(res.rejectionReason, "NON_MONOTONIC_TIMESTAMP");
    tracker = res.state;

    // 4. Descarta salto incompatível (> 12.5 m/s)
    res = ingestGpsSample(tracker, {
      latitude: baseLat + 0.01, // ~1.1 km em 5 segundos!
      longitude: baseLng,
      accuracyMeters: 5,
      timestampMs: t0 + 5000,
    });
    assert.equal(res.accepted, false);
    assert.equal(res.rejectionReason, "IMPOSSIBLE_JUMP");
    tracker = res.state;

    // 5. Caminha/corre 1050 metros em passos válidos de ~3.5 m/s (~11.1m por grau * 0.0001 = 11.1m a cada 3s = 3.7 m/s)
    let curT = t0;
    let curLat = baseLat;
    for (let i = 1; i <= 95; i++) {
      curT += 3000;
      curLat += 0.0001; // ~11.119 m a cada 3s -> 3.7 m/s
      res = ingestGpsSample(tracker, {
        latitude: curLat,
        longitude: baseLng,
        accuracyMeters: 6,
        timestampMs: curT,
        altitudeMeters: i === 50 ? 766 : 760,
        speedMps: 3.7,
      });
      assert.equal(res.accepted, true);
      tracker = res.state;
    }

    assert.ok(tracker.totalDistanceMeters >= 1000);
    assert.equal(tracker.splits.length, 1);
    assert.equal(tracker.splits[0].kmNumber, 1);
    assert.ok(tracker.elevationGainM >= 5);
    assert.equal(tracker.dataQualityFlag, "COMPLETE");

    // 6. Simula perda de sinal GPS > 20s -> marca PARTIAL_GPS_GAP sem fabricar distância
    const distBeforeGap = tracker.totalDistanceMeters;
    res = ingestGpsSample(tracker, {
      latitude: curLat + 0.001,
      longitude: baseLng,
      accuracyMeters: 8,
      timestampMs: curT + 45_000,
    });
    assert.equal(res.accepted, true);
    assert.equal(res.autoPauseTransition, "GPS_GAP");
    assert.equal(res.state.dataQualityFlag, "PARTIAL_GPS_GAP");
    assert.equal(res.state.totalDistanceMeters, distBeforeGap);
  });

  it("2. Auto-Pause diferencia caminhada lenta de imobilidade, e Pace Control + Privacidade funcionam corretamente", () => {
    const baseLat = -22.9068;
    const baseLng = -43.1729;
    const t0 = 1_700_001_000_000;

    let tracker = createGpsTrackerState({
      enabled: true,
      stopSpeedMps: 0.55,
      confirmStopSeconds: 5,
      resumeDistanceMeters: 8,
      maxGpsGapSeconds: 20,
    });

    tracker = ingestGpsSample(tracker, {
      latitude: baseLat,
      longitude: baseLng,
      accuracyMeters: 5,
      timestampMs: t0,
      speedMps: 1.0,
    }).state;

    // Caminhada lenta (~1.0 m/s) NÃO ativa auto-pause
    const walkRes = ingestGpsSample(tracker, {
      latitude: baseLat + 0.000045,
      longitude: baseLng,
      accuracyMeters: 5,
      timestampMs: t0 + 5000,
      speedMps: 1.0,
    });
    assert.equal(walkRes.state.isAutoPaused, false);
    tracker = walkRes.state;

    // Parada confirmada (> 5s com speedMps ~0.05) ativa auto-pause e contabiliza autoPausedSeconds
    tracker = ingestGpsSample(tracker, {
      latitude: tracker.lastAcceptedSample!.latitude,
      longitude: baseLng,
      accuracyMeters: 5,
      timestampMs: t0 + 9000,
      speedMps: 0.05,
    }).state;
    const pausedRes = ingestGpsSample(tracker, {
      latitude: tracker.lastAcceptedSample!.latitude,
      longitude: baseLng,
      accuracyMeters: 5,
      timestampMs: t0 + 13000,
      speedMps: 0.02,
    });
    assert.equal(pausedRes.state.isAutoPaused, true);
    assert.ok(pausedRes.state.autoPausedSeconds > 0);
    assert.ok(
      pausedRes.state.totalDurationSeconds > pausedRes.state.activeDurationSeconds,
    );

    // Pace Control
    assert.equal(
      evaluatePaceControl({
        currentPaceSecPerKm: 280,
        averagePaceSecPerKm: 290,
        paceMinSecPerKm: 300,
        paceMaxSecPerKm: 330,
      }).status,
      "FASTER",
    );
    assert.equal(
      evaluatePaceControl({
        currentPaceSecPerKm: 315,
        averagePaceSecPerKm: 315,
        paceMinSecPerKm: 300,
        paceMaxSecPerKm: 330,
      }).status,
      "ON_TARGET",
    );
    assert.equal(
      evaluatePaceControl({
        currentPaceSecPerKm: 360,
        averagePaceSecPerKm: 355,
        paceMinSecPerKm: 300,
        paceMaxSecPerKm: 330,
      }).status,
      "SLOWER",
    );
    assert.equal(
      evaluatePaceControl({ currentPaceSecPerKm: null, averagePaceSecPerKm: null })
        .status,
      "INSUFFICIENT_DATA",
    );

    // Detecção de duplicidade
    const dup = detectPotentialDuplicateActivity(
      { startedAtMs: t0 + 60_000, distanceKm: 5.05 },
      [{ id: "sess-1", startedAtMs: t0, distanceKm: 5.0 }],
    );
    assert.equal(dup.isDuplicate, true);

    // Privacidade preserva distância original mesmo ocultando início/fim
    const mockRoute = Array.from({ length: 12 }, (_, idx) => ({
      latitude: baseLat + idx * 0.001,
      longitude: baseLng,
      accuracyMeters: 5,
      timestampMs: t0 + idx * 20_000,
      altitudeMeters: null,
      cumulativeMeters: idx * 100,
    }));
    const safeShare = buildPrivacySafeSharedRoute(mockRoute, 200);
    assert.equal(safeShare.originalDistanceMeters, 1100);
    assert.ok(safeShare.visiblePoints.length < mockRoute.length);
    assert.ok(haversineMeters(baseLat, baseLng, baseLat + 0.001, baseLng) > 100);
  });

  it("3. Templates reutilizáveis, prescrição intervalada, esteira sem GPS, exclusão de rota e recordes confiáveis", async () => {
    const today = formatLocalDate(new Date(), "America/Sao_Paulo");
    const dow = new Date(`${today}T12:00:00Z`).getUTCDay();

    const tpl = await createRunningTemplate(trainerAId, trainerAUserId, {
      name: "Intervalado 6x400m",
      workoutType: "INTERVAL",
      defaultEnvironment: "BOTH",
      estimatedDistanceKm: 6,
      estimatedDurationMin: 35,
      stages: [
        { id: "s1", type: "WARMUP", label: "Aquecimento leve", distanceKm: 1 },
        {
          id: "s2",
          type: "INTERVAL",
          label: "Tiros 400m",
          distanceKm: 0.4,
          repetitions: 6,
          recoverySeconds: 90,
        },
        { id: "s3", type: "COOLDOWN", label: "Desaquecimento", distanceKm: 1 },
      ],
    });
    assert.equal(tpl.stages.length, 3);

    const listA = await listRunningTemplates(trainerAId);
    const listB = await listRunningTemplates(trainerBId);
    assert.equal(listA.length, 1);
    assert.equal(listB.length, 0);

    const rx = await upsertStudentRunningPrescription(
      trainerAId,
      studentAId,
      trainerAUserId,
      {
        title: "Sessão Intervalada",
        workoutType: "INTERVAL",
        dailyGoalKm: 6,
        weeklyGoalKm: 18,
        runDaysOfWeek: [dow],
        restDaysOfWeek: [],
        allowedEnvironment: "BOTH",
        paceMinSecPerKm: 270,
        paceMaxSecPerKm: 300,
        stages: tpl.stages,
        allowMultipleSessions: true,
      },
    );
    assert.equal(rx.stages.length, 3);
    assert.equal(rx.version, 1);

    // Sessão em Esteira ignora eventuais pontos GPS enviados e salva velocidade/inclinação
    const treadmillSession = await startRunningSession(studentAId, {
      environment: "TREADMILL",
    });
    const finishedTreadmill = await updateRunningSession(
      studentAId,
      treadmillSession.id,
      "FINISH",
      {
        distanceKm: 5.0,
        durationSeconds: 1500,
        treadmillSpeedKmH: 12.0,
        treadmillInclinePct: 1.5,
        routePoints: [
          {
            latitude: -23.55,
            longitude: -46.63,
            accuracyMeters: 5,
            timestampMs: Date.now(),
            altitudeMeters: null,
            cumulativeMeters: 5000,
          },
        ],
      },
    );
    assert.equal(finishedTreadmill.routePoints, null);
    assert.equal(finishedTreadmill.treadmillSpeedKmH, 12.0);
    assert.equal(finishedTreadmill.treadmillInclinePct, 1.5);

    // Sessão na rua com dados parciais (PARTIAL_GPS_GAP) NÃO entra nos recordes pessoais
    const streetGapSession = await startRunningSession(studentAId, {
      environment: "STREET",
    });
    const finishedGap = await updateRunningSession(
      studentAId,
      streetGapSession.id,
      "FINISH",
      {
        distanceKm: 8.5,
        durationSeconds: 1700, // pace falso mais rápido que esteira 5km, mas parcial!
        dataQualityFlag: "PARTIAL_GPS_GAP",
        routePoints: [
          {
            latitude: -23.55,
            longitude: -46.63,
            accuracyMeters: 5,
            timestampMs: Date.now(),
            altitudeMeters: null,
            cumulativeMeters: 8500,
          },
        ],
      },
    );
    assert.equal(finishedGap.dataQualityFlag, "PARTIAL_GPS_GAP");
    assert.ok(finishedGap.routePoints);

    // Rota privada do aluno não vaza coordenadas GPS para o treinador
    const trainerRunningView = await getTrainerStudentRunningOverview(
      trainerAId,
      studentAId,
      trainerAUserId,
    );
    const gapRowForTrainer = trainerRunningView.recentSessions.find(
      (s) => s.id === finishedGap.id,
    );
    assert.ok(gapRowForTrainer);
    assert.equal(gapRowForTrainer.routePoints, null);

    // Exclusão de histórico de localização apaga coordenadas preservando estatísticas
    const cleared = await updateRunningSession(
      studentAId,
      finishedGap.id,
      "DELETE_LOCATION_HISTORY",
    );
    assert.equal(cleared.routePoints, null);

    // Relatório calcula recordes exclusivamente da corrida completa (5.0 km), ignorando 8.5 km parcial
    await recordManualRunningSession(studentAId, {
      environment: "STREET",
      distanceKm: 2.0,
      durationSeconds: 700,
    });
    const report = await getStudentRunningReport(studentAId);
    assert.equal(report.summary.completeQualitySessions, 2);
    assert.equal(report.summary.partialQualitySessions, 1);
    assert.equal(report.records.longestDistanceKm, 5);
    assert.equal(report.records.best5kSeconds, 1500);

    // Segurança multitenancy: outro profissional não altera prescrição do aluno A
    await assert.rejects(
      () =>
        upsertStudentRunningPrescription(trainerBId, studentAId, trainerBUserId, {
          dailyGoalKm: 10,
          weeklyGoalKm: 30,
          runDaysOfWeek: [1],
          restDaysOfWeek: [],
          allowedEnvironment: "BOTH",
          allowMultipleSessions: true,
        }),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );
  });
});
