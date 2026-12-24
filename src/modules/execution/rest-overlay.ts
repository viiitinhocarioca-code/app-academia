/**
 * Como o descanso aparece na tela de execução.
 * - Entre séries do mesmo exercício: relógio em tela cheia (o aluno continua no aparelho).
 * - Ao concluir o exercício (o descanso aponta para outro exercício, ainda sem séries): começa
 *   minimizado, para o aluno ver qual é o próximo e se localizar enquanto o tempo corre.
 */

type RestRef = { startedAtMs: number; exerciseSessionId: string };
type TargetRef = { id: string; sets: unknown[] };

/** O descanso leva a um exercício que ainda não começou (troca de exercício). */
export function isExerciseTransitionRest(rest: RestRef | null, target: TargetRef | null): boolean {
  if (!rest || !target) return false;
  return target.id === rest.exerciseSessionId && target.sets.length === 0;
}

export function shouldShowRestFullscreen(input: {
  rest: RestRef | null;
  target: TargetRef | null;
  /** Início do descanso que o aluno minimizou. */
  minimizedAtMs: number | null;
  /** Início do descanso de troca de exercício que o aluno abriu em tela cheia. */
  expandedAtMs: number | null;
}): boolean {
  const { rest, target, minimizedAtMs, expandedAtMs } = input;
  if (!rest) return false;
  if (isExerciseTransitionRest(rest, target)) return expandedAtMs === rest.startedAtMs;
  return minimizedAtMs !== rest.startedAtMs;
}

/**
 * Descanso minimizado que zerou: encerra sozinho (o relógio em tela cheia já faz isso pelo onElapsed).
 * Uma vez por descanso; nunca com o descanso pausado.
 */
export function shouldAutoFinishMinimizedRest(input: {
  rest: { startedAtMs: number; pausedRemainingSeconds: number | null } | null;
  remainingSeconds: number;
  fullscreen: boolean;
  alreadyFinishedAtMs: number | null;
}): boolean {
  const { rest, remainingSeconds, fullscreen, alreadyFinishedAtMs } = input;
  if (!rest || fullscreen) return false;
  if (rest.pausedRemainingSeconds !== null) return false;
  if (alreadyFinishedAtMs === rest.startedAtMs) return false;
  return remainingSeconds <= 0;
}
