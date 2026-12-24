import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isExerciseTransitionRest, shouldShowRestFullscreen } from "../src/modules/execution/rest-overlay";

const rest = { startedAtMs: 1000, exerciseSessionId: "ex2" };

describe("Descanso ao trocar de exercício", () => {
  it("descanso entre séries do mesmo exercício abre em tela cheia", () => {
    const target = { id: "ex1", sets: [{}, {}] };
    assert.equal(isExerciseTransitionRest({ startedAtMs: 1000, exerciseSessionId: "ex1" }, target), false);
    assert.equal(
      shouldShowRestFullscreen({ rest: { startedAtMs: 1000, exerciseSessionId: "ex1" }, target, minimizedAtMs: null, expandedAtMs: null }),
      true,
    );
  });

  it("ao concluir o exercício, o descanso começa minimizado para o aluno ver o próximo", () => {
    const target = { id: "ex2", sets: [] };
    assert.equal(isExerciseTransitionRest(rest, target), true);
    assert.equal(shouldShowRestFullscreen({ rest, target, minimizedAtMs: null, expandedAtMs: null }), false);
  });

  it("o aluno pode abrir o relógio em tela cheia na troca de exercício", () => {
    const target = { id: "ex2", sets: [] };
    assert.equal(shouldShowRestFullscreen({ rest, target, minimizedAtMs: null, expandedAtMs: 1000 }), true);
  });

  it("minimizar entre séries continua valendo só para aquele descanso", () => {
    const target = { id: "ex1", sets: [{}] };
    const r = { startedAtMs: 2000, exerciseSessionId: "ex1" };
    assert.equal(shouldShowRestFullscreen({ rest: r, target, minimizedAtMs: 2000, expandedAtMs: null }), false);
    assert.equal(shouldShowRestFullscreen({ rest: r, target, minimizedAtMs: 1000, expandedAtMs: null }), true);
  });

  it("sem descanso ativo nada abre", () => {
    assert.equal(shouldShowRestFullscreen({ rest: null, target: null, minimizedAtMs: null, expandedAtMs: null }), false);
  });
});

describe("Fim do descanso minimizado", () => {
  it("encerra sozinho quando o tempo zera, uma vez por descanso, e não quando pausado", async () => {
    const { shouldAutoFinishMinimizedRest } = await import("../src/modules/execution/rest-overlay");
    const rest = { startedAtMs: 5000, pausedRemainingSeconds: null };
    assert.equal(shouldAutoFinishMinimizedRest({ rest, remainingSeconds: 0, fullscreen: false, alreadyFinishedAtMs: null }), true);
    assert.equal(shouldAutoFinishMinimizedRest({ rest, remainingSeconds: 12, fullscreen: false, alreadyFinishedAtMs: null }), false);
    assert.equal(shouldAutoFinishMinimizedRest({ rest, remainingSeconds: 0, fullscreen: true, alreadyFinishedAtMs: null }), false, "tela cheia já encerra pelo relógio");
    assert.equal(shouldAutoFinishMinimizedRest({ rest, remainingSeconds: 0, fullscreen: false, alreadyFinishedAtMs: 5000 }), false, "só uma vez");
    assert.equal(
      shouldAutoFinishMinimizedRest({ rest: { startedAtMs: 5000, pausedRemainingSeconds: 30 }, remainingSeconds: 0, fullscreen: false, alreadyFinishedAtMs: null }),
      false,
    );
  });
});
