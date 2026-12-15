import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { WorkoutExecutionState } from "../src/modules/execution/contracts";
import {
  applyExecutionCommand,
  buildExecutionSummary,
  computeRemainingRestSeconds,
  reconcileExecutionClock,
  toSmartwatchSnapshot,
} from "../src/modules/execution/engine";
import {
  createOfflineExecutionStore,
  type StorageLike,
} from "../src/modules/execution/offline-store";

function createTestStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

function makeInitialState(startedAtMs = 1_700_000_000_000): WorkoutExecutionState {
  return {
    sessionId: "sess_test_1",
    clientSessionUuid: "uuid_test_1",
    planId: "plan_1",
    planName: "Hipertrofia Push",
    planVersion: 1,
    dayId: "day_a",
    dayLabel: "A — Peito e Tríceps",
    machineState: "SET_IN_PROGRESS",
    stateBeforePause: null,
    currentExerciseIndex: 0,
    startedAtMs,
    pausedAtMs: null,
    finishedAtMs: null,
    rest: null,
    processedMutationIds: [],
    notes: null,
    exercises: [
      {
        id: "ex_sess_1",
        exerciseId: "ex_supino",
        name: "Supino Reto com Barra",
        muscleGroup: "Peitoral",
        equipment: "Barra",
        orderIndex: 0,
        prescribedSets: 2,
        prescribedReps: "8-12",
        prescribedTargetLoadKg: 60,
        lastLoadKg: 57.5,
        prescribedRestSeconds: 90,
        instructions: ["Deite no banco", "Desça controlado"],
        trainerNotes: "Controlar excêntrica em 3s",
        status: "PENDING",
        skippedReason: null,
        completedAt: null,
        sets: [],
      },
      {
        id: "ex_sess_2",
        exerciseId: "ex_triceps",
        name: "Tríceps Corda na Polia",
        muscleGroup: "Tríceps",
        equipment: "Cabo",
        orderIndex: 1,
        prescribedSets: 2,
        prescribedReps: "12-15",
        prescribedTargetLoadKg: 25,
        lastLoadKg: 25,
        prescribedRestSeconds: 60,
        instructions: ["Estenda completamente os cotovelos"],
        trainerNotes: null,
        status: "PENDING",
        skippedReason: null,
        completedAt: null,
        sets: [],
      },
    ],
  };
}

describe("Fase 06 — Motor de Execução, Cronômetro e Offline", () => {
  it("1. Conclusão normal de séries e início automático do descanso", () => {
    const t0 = 1_700_000_000_000;
    const s0 = makeInitialState(t0);

    const r1 = applyExecutionCommand(s0, {
      type: "COMPLETE_SET",
      clientMutationId: "m1",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0 + 10_000,
    });

    assert.equal(r1.applied, true);
    assert.equal(r1.state.machineState, "RESTING");
    assert.equal(r1.state.exercises[0].sets.length, 1);
    assert.equal(r1.state.exercises[0].status, "IN_PROGRESS");
    assert.ok(r1.state.rest);
    assert.equal(r1.state.rest.durationSeconds, 90);
    assert.equal(computeRemainingRestSeconds(r1.state.rest, t0 + 10_000), 90);
  });

  it("2. Desfazer última série (UNDO_LAST_SET) cancela descanso ativo", () => {
    const t0 = 1_700_000_000_000;
    const r1 = applyExecutionCommand(makeInitialState(t0), {
      type: "COMPLETE_SET",
      clientMutationId: "m1",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0 + 5_000,
    });
    const r2 = applyExecutionCommand(r1.state, {
      type: "UNDO_LAST_SET",
      clientMutationId: "m2",
      exerciseSessionId: "ex_sess_1",
      nowMs: t0 + 6_000,
    });

    assert.equal(r2.applied, true);
    assert.equal(r2.state.exercises[0].sets.length, 0);
    assert.equal(r2.state.exercises[0].status, "PENDING");
    assert.equal(r2.state.rest, null);
    assert.equal(r2.state.machineState, "SET_IN_PROGRESS");
  });

  it("3. Cliques duplicados idempotentes e bloqueio de excesso de séries", () => {
    const t0 = 1_700_000_000_000;
    const r1 = applyExecutionCommand(makeInitialState(t0), {
      type: "COMPLETE_SET",
      clientMutationId: "dup_click_1",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0 + 5_000,
    });
    const dup = applyExecutionCommand(r1.state, {
      type: "COMPLETE_SET",
      clientMutationId: "dup_click_1",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0 + 5_100,
    });

    assert.equal(dup.applied, false);
    assert.equal(dup.state.exercises[0].sets.length, 1);

    const r2 = applyExecutionCommand(r1.state, {
      type: "COMPLETE_SET",
      clientMutationId: "set_2",
      exerciseSessionId: "ex_sess_1",
      reps: 9,
      loadKg: 62.5,
      nowMs: t0 + 100_000,
    });
    assert.equal(r2.state.exercises[0].sets.length, 2);
    assert.equal(r2.state.exercises[0].status, "COMPLETED");

    // Não permite registrar 3ª série se foram prescritas 2
    const extra = applyExecutionCommand(r2.state, {
      type: "COMPLETE_SET",
      clientMutationId: "set_3_overflow",
      exerciseSessionId: "ex_sess_1",
      reps: 8,
      loadKg: 62.5,
      nowMs: t0 + 110_000,
    });
    assert.equal(extra.applied, false);
    assert.equal(extra.state.exercises[0].sets.length, 2);
  });

  it("4 e 5. Alteração de carga e alteração de repetições em série já registrada", () => {
    const t0 = 1_700_000_000_000;
    const r1 = applyExecutionCommand(makeInitialState(t0), {
      type: "COMPLETE_SET",
      clientMutationId: "m1",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0 + 10_000,
    });
    const rEdit = applyExecutionCommand(r1.state, {
      type: "UPDATE_SET",
      clientMutationId: "m_edit",
      exerciseSessionId: "ex_sess_1",
      setNumber: 1,
      reps: 12,
      loadKg: 65,
      notes: "Corrigido após conferência de anilhas",
      nowMs: t0 + 15_000,
    });

    assert.equal(rEdit.applied, true);
    assert.equal(rEdit.state.exercises[0].sets[0].loadKg, 65);
    assert.equal(rEdit.state.exercises[0].sets[0].reps, 12);
  });

  it("6 e 7. Pausa, retomada, +15s/-15s e restauração fiel após bloqueio de tela por timestamps", () => {
    const t0 = 1_700_000_000_000;
    const r1 = applyExecutionCommand(makeInitialState(t0), {
      type: "COMPLETE_SET",
      clientMutationId: "m1",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0,
    });

    // +15s => 105s
    const rPlus = applyExecutionCommand(r1.state, {
      type: "ADJUST_REST",
      clientMutationId: "m_plus",
      deltaSeconds: 15,
      nowMs: t0 + 5_000,
    });
    // restava 85s + 15s = 100s
    assert.equal(computeRemainingRestSeconds(rPlus.state.rest, t0 + 5_000), 100);

    // Pausa aos 25s (restavam 80s)
    const rPause = applyExecutionCommand(rPlus.state, {
      type: "PAUSE_REST",
      clientMutationId: "m_pause",
      nowMs: t0 + 25_000,
    });
    assert.equal(computeRemainingRestSeconds(rPause.state.rest, t0 + 500_000), 80);

    // Retoma 10 minutos depois: deve manter os 80s salvos
    const rResume = applyExecutionCommand(rPause.state, {
      type: "RESUME_REST",
      clientMutationId: "m_resume",
      nowMs: t0 + 600_000,
    });
    assert.equal(computeRemainingRestSeconds(rResume.state.rest, t0 + 600_000), 80);

    // Simula bloqueio de tela por 90s após retomada: tempo zera e estado sai de RESTING automaticamente
    const reconciled = reconcileExecutionClock(rResume.state, t0 + 690_000);
    assert.equal(reconciled.machineState, "SET_IN_PROGRESS");
    assert.equal(reconciled.rest, null);
  });

  it("8, 9 e 10. Reabertura do app, operação offline e sincronização idempotente ao reconectar", async () => {
    const sharedStorage = createTestStorage();
    const storeBeforeClose = createOfflineExecutionStore(sharedStorage);
    const t0 = 1_700_000_000_000;

    storeBeforeClose.saveServerSessionSnapshot(makeInitialState(t0), t0);

    // Offline: registra 1ª série e pausa o treino
    const d1 = storeBeforeClose.dispatchOfflineCommand("sess_test_1", {
      type: "COMPLETE_SET",
      clientMutationId: "off_m1",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0 + 5_000,
    });
    assert.equal(d1.applied, true);
    assert.equal(storeBeforeClose.getPendingCount("sess_test_1"), 1);

    // Simula fechamento e reabertura do PWA lendo o mesmo storage persistido
    const storeAfterReopen = createOfflineExecutionStore(sharedStorage);
    const restored = storeAfterReopen.getActiveSession(t0 + 40_000);
    assert.ok(restored);
    assert.equal(restored.exercises[0].sets.length, 1);
    assert.equal(restored.machineState, "RESTING");
    assert.equal(computeRemainingRestSeconds(restored.rest, t0 + 40_000), 55);

    // Falha inicial de rede mantém fila intacta
    const failedSync = await storeAfterReopen.flushPendingMutations(
      "sess_test_1",
      async () => ({ ok: false, error: "Sem internet" }),
    );
    assert.equal(failedSync.remainingCount, 1);

    // Restabelecimento de conexão drena a fila idempotentemente
    let serverSnapshot = makeInitialState(t0);
    const okSync = await storeAfterReopen.flushPendingMutations(
      "sess_test_1",
      async (commands) => {
        for (const cmd of commands) {
          serverSnapshot = applyExecutionCommand(serverSnapshot, cmd).state;
        }
        return {
          ok: true,
          state: serverSnapshot,
          processedIds: commands.map((c) => c.clientMutationId),
        };
      },
    );
    assert.equal(okSync.syncedCount, 1);
    assert.equal(okSync.remainingCount, 0);
    assert.equal(okSync.state?.exercises[0].sets.length, 1);
  });

  it("11 e 12. Encerramento parcial não marca pulado como feito; finalização completa marca COMPLETED", () => {
    const t0 = 1_700_000_000_000;
    const s1 = applyExecutionCommand(makeInitialState(t0), {
      type: "COMPLETE_SET",
      clientMutationId: "m1",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0 + 5_000,
    }).state;
    const s2 = applyExecutionCommand(s1, {
      type: "COMPLETE_SET",
      clientMutationId: "m2",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0 + 100_000,
    }).state;
    const sSkip = applyExecutionCommand(s2, {
      type: "SKIP_EXERCISE",
      clientMutationId: "m_skip",
      exerciseSessionId: "ex_sess_2",
      reason: "Polia ocupada",
      nowMs: t0 + 110_000,
    }).state;
    const sPartial = applyExecutionCommand(sSkip, {
      type: "FINISH_WORKOUT",
      clientMutationId: "m_fin_partial",
      mode: "PARTIAL",
      nowMs: t0 + 120_000,
    }).state;

    assert.equal(sPartial.machineState, "PARTIALLY_COMPLETED");
    const summaryPartial = buildExecutionSummary(sPartial);
    assert.equal(summaryPartial.finalStatus, "PARTIALLY_COMPLETED");
    assert.equal(summaryPartial.completedExercises, 1);
    assert.equal(summaryPartial.skippedExercises, 1);
    assert.equal(summaryPartial.exerciseBreakdown[1].status, "SKIPPED");
    assert.equal(summaryPartial.totalVolumeKg, 1200);

    // Finalização completa quando todos os exercícios concluem todas as séries
    let full = makeInitialState(t0);
    full = applyExecutionCommand(full, {
      type: "COMPLETE_SET",
      clientMutationId: "f1",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0 + 10_000,
    }).state;
    full = applyExecutionCommand(full, {
      type: "COMPLETE_SET",
      clientMutationId: "f2",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0 + 100_000,
    }).state;
    full = applyExecutionCommand(full, {
      type: "NEXT_EXERCISE",
      clientMutationId: "f_next",
      nowMs: t0 + 105_000,
    }).state;
    full = applyExecutionCommand(full, {
      type: "COMPLETE_SET",
      clientMutationId: "f3",
      exerciseSessionId: "ex_sess_2",
      reps: 12,
      loadKg: 25,
      nowMs: t0 + 115_000,
    }).state;
    full = applyExecutionCommand(full, {
      type: "COMPLETE_SET",
      clientMutationId: "f4",
      exerciseSessionId: "ex_sess_2",
      reps: 12,
      loadKg: 25,
      nowMs: t0 + 185_000,
    }).state;
    full = applyExecutionCommand(full, {
      type: "FINISH_WORKOUT",
      clientMutationId: "f_done",
      mode: "AUTO",
      nowMs: t0 + 190_000,
    }).state;

    assert.equal(full.machineState, "COMPLETED");
    const summaryFull = buildExecutionSummary(full);
    assert.equal(summaryFull.finalStatus, "COMPLETED");
    assert.equal(summaryFull.totalSetsCompleted, 4);
    assert.equal(summaryFull.totalVolumeKg, 1800);
  });

  it("13. Contrato DTO para Smartwatch reflete exercício atual, carga, descanso e progresso", () => {
    const t0 = 1_700_000_000_000;
    const s1 = applyExecutionCommand(makeInitialState(t0), {
      type: "COMPLETE_SET",
      clientMutationId: "w1",
      exerciseSessionId: "ex_sess_1",
      reps: 10,
      loadKg: 60,
      nowMs: t0,
    }).state;

    const watchDto = toSmartwatchSnapshot(s1, t0 + 30_000);
    assert.equal(watchDto.machineState, "RESTING");
    assert.equal(watchDto.completedSets, 1);
    assert.equal(watchDto.prescribedSets, 2);
    assert.equal(watchDto.restRemainingSeconds, 60);
    assert.equal(watchDto.workoutProgressPercent, 25);
  });
});
