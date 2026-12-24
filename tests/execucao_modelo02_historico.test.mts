import "dotenv/config";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { db } from "../src/lib/db";
import type { WorkoutExecutionState } from "../src/modules/execution/contracts";
import {
  applyExecutionCommand,
  buildExecutionSummary,
} from "../src/modules/execution/engine";
import {
  createOfflineExecutionStore,
  type StorageLike,
} from "../src/modules/execution/offline-store";
import {
  buildProtocolHistoryCsv,
  buildProtocolHistoryReport,
} from "../src/modules/workouts/protocol-history";
import { applyServerExecutionBatch } from "../src/modules/student/service";

function createMemoryStorage(): StorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
    removeItem: (k) => {
      m.delete(k);
    },
  };
}

function makeDynamicState(setCounts: number[]): WorkoutExecutionState {
  const t0 = 1_700_000_000_000;
  return {
    sessionId: "sess_m2",
    clientSessionUuid: "uuid_m2",
    planId: "plan_m2",
    planName: "Protocolo Dinâmico",
    planVersion: 2,
    dayId: "day_a",
    dayLabel: "Treino A — Superiores",
    machineState: "SET_IN_PROGRESS",
    stateBeforePause: null,
    currentExerciseIndex: 0,
    startedAtMs: t0,
    pausedAtMs: null,
    finishedAtMs: null,
    rest: null,
    processedMutationIds: [],
    notes: null,
    exercises: setCounts.map((count, idx) => ({
      id: `ex_${idx + 1}`,
      exerciseId: `cat_${idx + 1}`,
      name: `Exercício ${idx + 1}`,
      muscleGroup: "Peito",
      equipment: "Barra Livre",
      orderIndex: idx,
      prescribedSets: count,
      prescribedReps: "10-12",
      prescribedTargetLoadKg: idx === 0 ? 40 : null,
      lastLoadKg: null,
      prescribedRestSeconds: 60,
      instructions: ["Execução controlada"],
      trainerNotes: null,
      status: "PENDING",
      deferred: false,
      skippedReason: null,
      completedAt: null,
      sets: [],
    })),
  };
}

describe("Modelo 02 — Execução Automática, Idempotência e Histórico por Protocolo", () => {
  it("1. Suporta prescrições dinâmicas (1, 2, 3 e 4 séries) e calcula total real", () => {
    const s = makeDynamicState([1, 2, 3, 4]);
    const summary = buildExecutionSummary(s);
    assert.equal(summary.totalExercises, 4);
    assert.equal(summary.totalPrescribedSets, 10);
    assert.equal(summary.completedExercises, 0);
    assert.equal(summary.partialExercises, 0);
  });

  it("2. Última série conclui exercício e avança automaticamente UMA vez (idempotente com NEXT_EXERCISE)", () => {
    const t0 = 1_700_000_000_000;
    const s0 = makeDynamicState([1, 2, 1]);

    // Conclui única série de ex_1 -> auto-avança para ex_2 e inicia descanso do próximo exercício
    const r1 = applyExecutionCommand(s0, {
      type: "COMPLETE_SET",
      clientMutationId: "c1",
      exerciseSessionId: "ex_1",
      reps: 12,
      loadKg: 40,
      notes: "Boa execução",
      nowMs: t0 + 10_000,
    });
    assert.equal(r1.applied, true);
    assert.equal(r1.state.exercises[0].status, "COMPLETED");
    assert.equal(r1.state.exercises[0].sets[0].notes, "Boa execução");
    assert.equal(r1.state.currentExerciseIndex, 1);
    assert.equal(r1.state.machineState, "RESTING");
    assert.equal(r1.state.rest?.exerciseSessionId, "ex_2");

    // Tentativa duplicada de NEXT_EXERCISE vindo de ex_1 é ignorada (sem duplo avanço)
    const dupNext = applyExecutionCommand(r1.state, {
      type: "NEXT_EXERCISE",
      clientMutationId: "next_dup",
      fromExerciseSessionId: "ex_1",
      nowMs: t0 + 11_000,
    });
    assert.equal(dupNext.applied, false);
    assert.equal(dupNext.state.currentExerciseIndex, 1);
  });

  it("3. Finalização antecipada (FINISH_EXERCISE_EARLY) marca PARTIAL sem inventar séries e avança", () => {
    const t0 = 1_700_000_000_000;
    let s = makeDynamicState([3, 2]);
    s = applyExecutionCommand(s, {
      type: "COMPLETE_SET",
      clientMutationId: "p1",
      exerciseSessionId: "ex_1",
      reps: 10,
      loadKg: 30,
      nowMs: t0 + 5_000,
    }).state;

    const early = applyExecutionCommand(s, {
      type: "FINISH_EXERCISE_EARLY",
      clientMutationId: "early_1",
      exerciseSessionId: "ex_1",
      nowMs: t0 + 10_000,
    });
    assert.equal(early.applied, true);
    assert.equal(early.state.exercises[0].status, "PARTIAL");
    assert.equal(early.state.exercises[0].sets.length, 1); // Nenhuma série fictícia criada
    assert.equal(early.state.currentExerciseIndex, 1);

    const sum = buildExecutionSummary(early.state);
    assert.equal(sum.partialExercises, 1);
    assert.equal(sum.totalSetsCompleted, 1);
    assert.equal(sum.totalPrescribedSets, 5);
  });

  it("4. Adiar exercício marca deferred=true e mantém pendente até retomada; último exercício não auto-encerra sessão", () => {
    const t0 = 1_700_000_000_000;
    const s = makeDynamicState([1, 1]);

    const deferred = applyExecutionCommand(s, {
      type: "DEFER_BUSY_EXERCISE",
      clientMutationId: "def_1",
      exerciseSessionId: "ex_1",
      nowMs: t0 + 2_000,
    });
    assert.equal(deferred.applied, true);
    // ex_1 foi para o fim com deferred=true
    const movedEx1 = deferred.state.exercises.find((e) => e.id === "ex_1")!;
    assert.equal(movedEx1.deferred, true);
    assert.equal(movedEx1.status, "PENDING");
    assert.equal(deferred.state.exercises[0].id, "ex_2");

    // Conclui ex_2 -> auto-avança para o adiado ex_1
    const r2 = applyExecutionCommand(deferred.state, {
      type: "COMPLETE_SET",
      clientMutationId: "c_ex2",
      exerciseSessionId: "ex_2",
      reps: 10,
      loadKg: 20,
      nowMs: t0 + 10_000,
    }).state;
    assert.equal(r2.exercises[r2.currentExerciseIndex].id, "ex_1");

    // Conclui ex_1 (último restante) -> NÃO encerra sessão automaticamente
    const rLast = applyExecutionCommand(r2, {
      type: "COMPLETE_SET",
      clientMutationId: "c_ex1",
      exerciseSessionId: "ex_1",
      reps: 12,
      loadKg: 40,
      nowMs: t0 + 80_000,
    }).state;
    assert.equal(rLast.machineState, "EXERCISE_COMPLETED");
    assert.equal(rLast.finishedAtMs, null);
    assert.equal(rLast.exercises.find((e) => e.id === "ex_1")?.deferred, false);
  });

  it("5. buildProtocolHistoryReport suporta protocolos de 12 e 6 semanas sem forçar duração e separa equipamentos", () => {
    const p12Start = new Date("2026-09-01T12:00:00Z");
    const p12End = new Date("2026-11-24T12:00:00Z"); // 12 semanas exatas
    const p6Start = new Date("2026-11-25T12:00:00Z");
    const p6End = new Date("2027-01-06T12:00:00Z"); // 6 semanas exatas

    const report = buildProtocolHistoryReport({
      plans: [
        {
          id: "plan-12",
          name: "Hipertrofia 12s",
          version: 1,
          status: "ARCHIVED",
          isActive: false,
          startsAt: p12Start,
          endsAt: p12End,
        },
        {
          id: "plan-6",
          name: "Força 6s",
          version: 2,
          status: "PUBLISHED",
          isActive: true,
          startsAt: p6Start,
          endsAt: p6End,
        },
      ],
      sessions: [
        {
          id: "sess-1",
          planId: "plan-12",
          planName: "Hipertrofia 12s",
          planVersion: 1,
          dayLabel: "Treino A",
          status: "COMPLETED",
          startedAt: "2026-09-08T12:00:00Z", // Semana 2
          exercises: [
            {
              id: "es1",
              exerciseId: "supino",
              name: "Supino Reto",
              muscleGroup: "Peito",
              equipment: "Barra Livre",
              status: "COMPLETED",
              prescribedSets: 2,
              prescribedReps: "10",
              sets: [
                { setNumber: 1, loadKg: 20, reps: 10 },
                { setNumber: 2, loadKg: 22.5, reps: 10 },
              ],
            },
            {
              id: "es-bw",
              exerciseId: "flexao",
              name: "Flexão",
              muscleGroup: "Peito",
              equipment: "Peso Corporal",
              status: "COMPLETED",
              prescribedSets: 1,
              prescribedReps: "15",
              sets: [{ setNumber: 1, loadKg: 0, reps: 15 }],
            },
          ],
        },
        {
          id: "sess-2",
          planId: "plan-12",
          planName: "Hipertrofia 12s",
          planVersion: 1,
          dayLabel: "Treino A",
          status: "COMPLETED",
          startedAt: "2026-09-22T12:00:00Z", // Semana 4
          exercises: [
            {
              id: "es2",
              exerciseId: "supino",
              name: "Supino Reto",
              muscleGroup: "Peito",
              equipment: "Barra Livre",
              status: "COMPLETED",
              prescribedSets: 2,
              prescribedReps: "10",
              sets: [
                { setNumber: 1, loadKg: 25, reps: 10 },
                { setNumber: 2, loadKg: 25, reps: 9 },
              ],
            },
          ],
        },
      ],
      now: new Date("2026-12-10T12:00:00Z"),
    });

    const p12 = report.protocols.find((p) => p.id === "plan-12")!;
    const p6 = report.protocols.find((p) => p.id === "plan-6")!;
    assert.equal(p12.totalWeeks, 12);
    assert.equal(p6.totalWeeks, 6);
    assert.deepEqual(p12.weekNumbersWithSessions, [2, 4]);

    const supino = report.exerciseProgressions.find((e) => e.exerciseId === "supino")!;
    assert.equal(supino.volumeComparable, true);
    assert.equal(supino.latestLoadKg, 25);
    assert.equal(supino.deltaLoadKg, 2.5);

    const flexao = report.exerciseProgressions.find((e) => e.exerciseId === "flexao")!;
    assert.equal(flexao.volumeComparable, false);
    assert.equal(flexao.deltaLoadKg, null);

    const csv = buildProtocolHistoryCsv(report);
    assert.ok(csv.includes("Supino Reto"));
    assert.ok(csv.includes("22,5"));
  });

  it("6. Fila offline idempotente e preservação de SetLog.id estável no PostgreSQL + isolamento", async () => {
    const store = createOfflineExecutionStore(createMemoryStorage());
    const t0 = 1_700_000_000_000;
    store.saveServerSessionSnapshot(makeDynamicState([2]), t0);
    store.dispatchOfflineCommand("sess_m2", {
      type: "COMPLETE_SET",
      clientMutationId: "off_dup_1",
      exerciseSessionId: "ex_1",
      reps: 10,
      loadKg: 40,
      nowMs: t0 + 1_000,
    });
    const dupRes = store.dispatchOfflineCommand("sess_m2", {
      type: "COMPLETE_SET",
      clientMutationId: "off_dup_1",
      exerciseSessionId: "ex_1",
      reps: 10,
      loadKg: 40,
      nowMs: t0 + 1_100,
    });
    assert.equal(dupRes.applied, false);
    assert.equal(store.getPendingCount("sess_m2"), 1);

    // Teste real no PostgreSQL com limpeza garantida
    const student = await db.user.findUnique({
      where: { email: "aluno1@academia.dev" },
      include: { studentProfile: true },
    });
    const otherStudent = await db.studentProfile.findFirst({
      where: { user: { email: { not: "aluno1@academia.dev" } } },
    });
    const plan = await db.workoutPlan.findFirst({
      where: { studentId: student?.studentProfile?.id, status: "PUBLISHED" },
      include: { days: { include: { exercises: { include: { exercise: { include: { primaryMuscle: true, equipment: true } } } } } } },
    });
    assert.ok(student?.studentProfile && plan && plan.days[0]?.exercises[0]);

    const firstEx = plan.days[0].exercises[0];
    const tempSession = await db.workoutSession.create({
      data: {
        trainerId: plan.trainerId,
        studentId: student.studentProfile.id,
        planId: plan.id,
        dayId: plan.days[0].id,
        planVersion: plan.version,
        planNameSnapshot: plan.name,
        dayLabelSnapshot: plan.days[0].label,
        prescriptionSnapshot: { deferredExerciseIds: [] },
        status: "IN_PROGRESS",
        machineState: "SET_IN_PROGRESS",
        lastSyncedAt: new Date(),
        exercises: {
          create: {
            exerciseId: firstEx.exerciseId,
            exerciseNameSnapshot: firstEx.exercise.namePt,
            muscleGroupSnapshot: firstEx.exercise.primaryMuscle.namePt,
            equipmentSnapshot: firstEx.exercise.equipment.namePt,
            orderIndex: 0,
            prescribedSets: 2,
            prescribedReps: "10",
            prescribedRestSeconds: 60,
            status: "PENDING",
          },
        },
      },
      include: { exercises: true },
    });

    try {
      const exSessId = tempSession.exercises[0].id;
      await applyServerExecutionBatch({
        studentId: student.studentProfile.id,
        sessionId: tempSession.id,
        actorUserId: student.id,
        commands: [
          {
            type: "COMPLETE_SET",
            clientMutationId: `pg-set-1-${tempSession.id}`,
            exerciseSessionId: exSessId,
            reps: 10,
            loadKg: 40,
          },
        ],
      });

      const firstSaved = await db.setLog.findFirstOrThrow({
        where: { exerciseSessionId: exSessId, setNumber: 1 },
      });

      // Atualiza a série 1 -> SetLog.id deve permanecer IDÊNTICO (sem delete+create!)
      await applyServerExecutionBatch({
        studentId: student.studentProfile.id,
        sessionId: tempSession.id,
        actorUserId: student.id,
        commands: [
          {
            type: "UPDATE_SET",
            clientMutationId: `pg-upd-1-${tempSession.id}`,
            exerciseSessionId: exSessId,
            setNumber: 1,
            reps: 12,
            loadKg: 42.5,
          },
        ],
      });

      const afterUpdate = await db.setLog.findFirstOrThrow({
        where: { exerciseSessionId: exSessId, setNumber: 1 },
      });
      assert.equal(afterUpdate.id, firstSaved.id);
      assert.equal(afterUpdate.loadKg, 42.5);
      assert.equal(afterUpdate.reps, 12);

      // Isolamento entre usuários
      if (otherStudent) {
        await assert.rejects(() =>
          applyServerExecutionBatch({
            studentId: otherStudent.id,
            sessionId: tempSession.id,
            actorUserId: otherStudent.userId,
            commands: [
              {
                type: "PAUSE_WORKOUT",
                clientMutationId: `bad-${tempSession.id}`,
              },
            ],
          }),
        );
      }
    } finally {
      await db.workoutSession.delete({ where: { id: tempSession.id } });
    }
  });

  it("7. COMPLETE_SET respeita descanso prescrito por padrão, override manual e override 0 (sem descanso)", () => {
    const t0 = Date.now();
    const base = makeDynamicState([4]);
    base.exercises[0].prescribedRestSeconds = 60;
    const exId = base.exercises[0].id;

    // Padrão: usa 60s prescrito pelo personal
    const rDefault = applyExecutionCommand(base, {
      type: "COMPLETE_SET",
      clientMutationId: "rest-default-1",
      exerciseSessionId: exId,
      reps: 10,
      loadKg: 40,
      nowMs: t0,
    }).state;
    assert.equal(rDefault.machineState, "RESTING");
    assert.equal(rDefault.rest?.durationSeconds, 60);
    assert.equal(Boolean(rDefault.rest?.isManualDuration), false);

    // Override manual: 90s
    const rManual = applyExecutionCommand(
      { ...rDefault, rest: null, machineState: "SET_IN_PROGRESS" },
      {
        type: "COMPLETE_SET",
        clientMutationId: "rest-manual-2",
        exerciseSessionId: exId,
        reps: 10,
        loadKg: 40,
        restSecondsOverride: 90,
        nowMs: t0 + 10_000,
      },
    ).state;
    assert.equal(rManual.machineState, "RESTING");
    assert.equal(rManual.rest?.durationSeconds, 90);
    assert.equal(rManual.rest?.isManualDuration, true);

    // Override 0s: sem descanso (vai direto para próxima série)
    const rNone = applyExecutionCommand(
      { ...rManual, rest: null, machineState: "SET_IN_PROGRESS" },
      {
        type: "COMPLETE_SET",
        clientMutationId: "rest-none-3",
        exerciseSessionId: exId,
        reps: 10,
        loadKg: 40,
        restSecondsOverride: 0,
        nowMs: t0 + 20_000,
      },
    ).state;
    assert.equal(rNone.rest, null);
    assert.equal(rNone.machineState, "SET_IN_PROGRESS");
  });
});
