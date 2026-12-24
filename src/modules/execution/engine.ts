import { PROTECTED_BLOCK_METHODS, stageInfo } from "@/modules/biomechanics/training-methods";
import type {
  ExecutionCommand,
  ExecutionExerciseState,
  ExecutionMachineState,
  ExecutionSummary,
  RestTimerState,
  SmartwatchCurrentExerciseDTO,
  TransitionResult,
  WorkoutExecutionState,
} from "./contracts";

const MAX_MUTATION_HISTORY = 200;

function recordMutation(list: string[], id: string): string[] {
  const next = [...list, id];
  if (next.length > MAX_MUTATION_HISTORY) {
    return next.slice(next.length - MAX_MUTATION_HISTORY);
  }
  return next;
}

/**
 * Calcula o tempo restante do descanso estritamente a partir de timestamps
 * persistidos, evitando deriva por suspensão do navegador ou bloqueio de tela.
 */
export function computeRemainingRestSeconds(
  rest: RestTimerState | null,
  nowMs: number = Date.now(),
): number {
  if (!rest) return 0;
  if (rest.pausedRemainingSeconds !== null) {
    return Math.max(0, Math.ceil(rest.pausedRemainingSeconds));
  }
  const diffMs = rest.endsAtMs - nowMs;
  return diffMs <= 0 ? 0 : Math.ceil(diffMs / 1000);
}

/**
 * Normaliza o estado do treino ao retornar para o primeiro plano (visibilitychange / reabertura).
 * Se o cronômetro já zerou enquanto o aparelho esteve bloqueado, transita automaticamente
 * de RESTING para SET_IN_PROGRESS ou EXERCISE_COMPLETED conforme o exercício atual.
 */
export function reconcileExecutionClock(
  state: WorkoutExecutionState,
  nowMs: number = Date.now(),
): WorkoutExecutionState {
  if (state.machineState !== "RESTING" || !state.rest) {
    return state;
  }
  const remaining = computeRemainingRestSeconds(state.rest, nowMs);
  if (remaining > 0) {
    return state;
  }

  const current = state.exercises[state.currentExerciseIndex];
  const nextMachineState: ExecutionMachineState =
    current && current.sets.length >= current.prescribedSets
      ? "EXERCISE_COMPLETED"
      : "SET_IN_PROGRESS";

  return {
    ...state,
    machineState: nextMachineState,
    rest: null,
  };
}

function findNextPendingExerciseIndex(
  exercises: ExecutionExerciseState[],
  afterIndex: number,
): number {
  const isEligible = (ex: ExecutionExerciseState) =>
    ex.status !== "COMPLETED" &&
    ex.status !== "PARTIAL" &&
    ex.status !== "SKIPPED";

  for (let i = afterIndex + 1; i < exercises.length; i += 1) {
    if (isEligible(exercises[i])) {
      return i;
    }
  }
  for (let i = 0; i < exercises.length; i += 1) {
    if (isEligible(exercises[i])) {
      return i;
    }
  }
  return Math.min(Math.max(0, afterIndex), Math.max(0, exercises.length - 1));
}

function deriveExerciseStatus(ex: ExecutionExerciseState): ExecutionExerciseState["status"] {
  if (ex.status === "SKIPPED") return "SKIPPED";
  if (ex.status === "PARTIAL") return "PARTIAL";
  if (ex.sets.length >= ex.prescribedSets) return "COMPLETED";
  if (ex.sets.length > 0) return "IN_PROGRESS";
  return "PENDING";
}

function deriveActiveMachineState(
  exercises: ExecutionExerciseState[],
  currentIndex: number,
  rest: RestTimerState | null,
  nowMs: number,
): ExecutionMachineState {
  if (rest && computeRemainingRestSeconds(rest, nowMs) > 0) {
    return "RESTING";
  }
  const current = exercises[currentIndex];
  if (current && current.sets.length >= current.prescribedSets) {
    return "EXERCISE_COMPLETED";
  }
  return "SET_IN_PROGRESS";
}

/**
 * Executa uma transição pura e idempotente na máquina de estados do treino.
 */
export function applyExecutionCommand(
  inputState: WorkoutExecutionState,
  command: ExecutionCommand,
): TransitionResult {
  const nowMs = command.nowMs ?? Date.now();
  const state = reconcileExecutionClock(inputState, nowMs);

  if (state.processedMutationIds.includes(command.clientMutationId)) {
    return {
      state,
      applied: false,
      reason: "Operação idempotente já processada anteriormente.",
    };
  }

  if (
    state.machineState === "COMPLETED" ||
    state.machineState === "PARTIALLY_COMPLETED"
  ) {
    return {
      state,
      applied: false,
      reason: "O treino já foi encerrado e não aceita alterações.",
    };
  }

  const withMutation = (next: WorkoutExecutionState): TransitionResult => ({
    state: {
      ...next,
      processedMutationIds: recordMutation(
        next.processedMutationIds,
        command.clientMutationId,
      ),
    },
    applied: true,
  });

  switch (command.type) {
    case "START_SESSION": {
      if (state.machineState !== "NOT_STARTED") {
        return withMutation(state);
      }
      return withMutation({
        ...state,
        machineState: "SET_IN_PROGRESS",
        startedAtMs: state.startedAtMs || nowMs,
      });
    }

    case "PAUSE_WORKOUT": {
      if (state.machineState === "PAUSED") {
        return withMutation(state);
      }
      const prevState: Exclude<
        ExecutionMachineState,
        "PAUSED" | "COMPLETED" | "PARTIALLY_COMPLETED"
      > = state.machineState;

      let pausedRest = state.rest;
      if (pausedRest && pausedRest.pausedAtMs === null) {
        const remaining = computeRemainingRestSeconds(pausedRest, nowMs);
        pausedRest = {
          ...pausedRest,
          pausedAtMs: nowMs,
          pausedRemainingSeconds: remaining,
        };
      }

      return withMutation({
        ...state,
        machineState: "PAUSED",
        stateBeforePause: prevState,
        pausedAtMs: nowMs,
        rest: pausedRest,
      });
    }

    case "RESUME_WORKOUT": {
      if (state.machineState !== "PAUSED") {
        return withMutation(state);
      }
      let resumedRest = state.rest;
      if (resumedRest && resumedRest.pausedRemainingSeconds !== null) {
        const rem = Math.max(0, resumedRest.pausedRemainingSeconds);
        resumedRest =
          rem > 0
            ? {
                ...resumedRest,
                pausedAtMs: null,
                pausedRemainingSeconds: null,
                endsAtMs: nowMs + rem * 1000,
              }
            : null;
      }

      const restoredState =
        resumedRest && computeRemainingRestSeconds(resumedRest, nowMs) > 0
          ? "RESTING"
          : state.stateBeforePause && state.stateBeforePause !== "NOT_STARTED"
            ? deriveActiveMachineState(
                state.exercises,
                state.currentExerciseIndex,
                resumedRest,
                nowMs,
              )
            : "SET_IN_PROGRESS";

      return withMutation({
        ...state,
        machineState: restoredState,
        stateBeforePause: null,
        pausedAtMs: null,
        rest: resumedRest,
      });
    }

    case "COMPLETE_SET": {
      if (state.machineState === "PAUSED") {
        return {
          state,
          applied: false,
          reason: "Retome o treino antes de concluir a série.",
        };
      }
      if (!Number.isFinite(command.reps) || command.reps < 1 || command.reps > 500) {
        return {
          state,
          applied: false,
          reason: "Informe um número válido de repetições (mínimo 1).",
        };
      }
      if (!Number.isFinite(command.loadKg) || command.loadKg < 0 || command.loadKg > 2000) {
        return {
          state,
          applied: false,
          reason: "Informe uma carga válida em kg (>= 0).",
        };
      }

      const targetIndex = state.exercises.findIndex(
        (ex) => ex.id === command.exerciseSessionId,
      );
      if (targetIndex === -1) {
        return { state, applied: false, reason: "Exercício não encontrado na sessão." };
      }

      const target = state.exercises[targetIndex];
      const group = target.blockId ? state.exercises.filter(ex=>ex.blockId===target.blockId && ex.status!=="SKIPPED") : [];
      const expected = [...group].sort((a,b)=>a.sets.length-b.sets.length || a.orderIndex-b.orderIndex)[0];
      if (expected && expected.id!==target.id) {
        return {state,applied:false,reason:"Complete primeiro a etapa de "+expected.name+"."};
      }
      if (target.sets.length >= target.prescribedSets) {
        return {
          state,
          applied: false,
          reason: "Todas as séries prescritas para este exercício já foram concluídas.",
        };
      }

      const nextSetNumber = target.sets.length + 1;
      const stage = stageInfo(target.trainingMethod,target.methodConfig,nextSetNumber-1);
      const prescribedRest = stage?.restSeconds ?? target.prescribedRestSeconds;
      const hasManualOverride =
        command.restSecondsOverride !== undefined &&
        command.restSecondsOverride !== null &&
        Number.isFinite(command.restSecondsOverride);
      const restSeconds = hasManualOverride
        ? Math.max(0, Math.min(600, Math.round(command.restSecondsOverride as number)))
        : prescribedRest;
      const isManualDuration = hasManualOverride && restSeconds !== prescribedRest;
      const newSet = {
        subSetIndex: stage?.subSetIndex ?? 0,
        stageLabel: stage?.stageLabel ?? null,
        setNumber: nextSetNumber,
        reps: Math.round(command.reps),
        loadKg: Number(command.loadKg.toFixed(2)),
        completedAt: new Date(nowMs).toISOString(),
        notes: command.notes?.trim() || null,
        clientMutationId: command.clientMutationId,
      };

      const updatedSets = [...target.sets, newSet];
      const allSetsDone = updatedSets.length >= target.prescribedSets;

      const updatedExercise: ExecutionExerciseState = {
        ...target,
        status: allSetsDone ? "COMPLETED" : "IN_PROGRESS",
        deferred: false,
        skippedReason: null,
        completedAt: allSetsDone ? new Date(nowMs).toISOString() : null,
        sets: updatedSets,
      };

      const nextExercises = state.exercises.map((ex, idx) =>
        idx === targetIndex ? updatedExercise : ex,
      );

      // Inicia o descanso automaticamente se houver descanso prescrito e ainda faltarem séries
      // (ou entre a última série e o próximo exercício elegível).
      const hasMoreExercises = nextExercises.some(
        (ex, idx) =>
          idx !== targetIndex &&
          ex.status !== "COMPLETED" &&
          ex.status !== "PARTIAL" &&
          ex.status !== "SKIPPED",
      );
      const remainingGroup = nextExercises
        .filter(
          (ex) =>
            target.blockId &&
            ex.blockId === target.blockId &&
            ex.status !== "SKIPPED" &&
            ex.status !== "PARTIAL" &&
            ex.status !== "COMPLETED",
        )
        .sort((a, b) => a.sets.length - b.sets.length || a.orderIndex - b.orderIndex);
      const nextMember = remainingGroup[0];

      // Avança automaticamente para o próximo exercício elegível quando a última série prescrita é concluída
      let nextStepIndex = targetIndex;
      if (nextMember) {
        nextStepIndex = nextExercises.indexOf(nextMember);
      } else if (allSetsDone && hasMoreExercises) {
        nextStepIndex = findNextPendingExerciseIndex(nextExercises, targetIndex);
      }

      const shouldStartRest =
        (!nextMember || nextMember.sets.length === updatedSets.length) &&
        restSeconds > 0 &&
        (!allSetsDone || hasMoreExercises);

      const restTargetExercise = nextExercises[nextStepIndex] ?? target;
      const nextRest: RestTimerState | null = shouldStartRest
        ? {
            exerciseSessionId: restTargetExercise.id,
            exerciseName: restTargetExercise.name,
            durationSeconds: restSeconds,
            ...(isManualDuration ? { isManualDuration: true } : {}),
            startedAtMs: nowMs,
            endsAtMs: nowMs + restSeconds * 1000,
            pausedAtMs: null,
            pausedRemainingSeconds: null,
          }
        : null;

      const nextMachineState: ExecutionMachineState = nextRest
        ? "RESTING"
        : allSetsDone && !nextMember && !hasMoreExercises
          ? "EXERCISE_COMPLETED"
          : "SET_IN_PROGRESS";

      return withMutation({
        ...state,
        machineState: nextMachineState,
        currentExerciseIndex: nextStepIndex,
        exercises: nextExercises,
        rest: nextRest,
      });
    }

    case "UNDO_LAST_SET": {
      const targetIndex = state.exercises.findIndex(
        (ex) => ex.id === command.exerciseSessionId,
      );
      if (targetIndex === -1) {
        return { state, applied: false, reason: "Exercício não encontrado na sessão." };
      }

      const target = state.exercises[targetIndex];
      if (target.sets.length === 0) {
        return {
          state,
          applied: false,
          reason: "Não há séries concluídas para desfazer neste exercício.",
        };
      }

      const nextSets = target.sets.slice(0, -1);
      const updatedExercise: ExecutionExerciseState = {
        ...target,
        sets: nextSets,
        completedAt: null,
        status: nextSets.length > 0 ? "IN_PROGRESS" : "PENDING",
      };

      const nextExercises = state.exercises.map((ex, idx) =>
        idx === targetIndex ? updatedExercise : ex,
      );

      // Se o descanso ativo pertencia a este exercício, cancela ao desfazer a série
      const nextRest =
        state.rest?.exerciseSessionId === target.id ? null : state.rest;

      return withMutation({
        ...state,
        machineState: nextRest ? "RESTING" : "SET_IN_PROGRESS",
        currentExerciseIndex: targetIndex,
        exercises: nextExercises,
        rest: nextRest,
      });
    }

    case "UPDATE_SET": {
      if (!Number.isFinite(command.reps) || command.reps < 1 || command.reps > 500) {
        return {
          state,
          applied: false,
          reason: "Repetições inválidas.",
        };
      }
      if (!Number.isFinite(command.loadKg) || command.loadKg < 0 || command.loadKg > 2000) {
        return {
          state,
          applied: false,
          reason: "Carga inválida.",
        };
      }
      const targetIndex = state.exercises.findIndex(
        (ex) => ex.id === command.exerciseSessionId,
      );
      if (targetIndex === -1) {
        return { state, applied: false, reason: "Exercício não encontrado." };
      }

      const target = state.exercises[targetIndex];
      const setExists = target.sets.some((s) => s.setNumber === command.setNumber);
      if (!setExists) {
        return { state, applied: false, reason: "Série não encontrada para edição." };
      }

      const nextSets = target.sets.map((s) =>
        s.setNumber === command.setNumber
          ? {
              ...s,
              reps: Math.round(command.reps),
              loadKg: Number(command.loadKg.toFixed(2)),
              notes: command.notes !== undefined ? command.notes : s.notes,
            }
          : s,
      );

      const nextExercises = state.exercises.map((ex, idx) =>
        idx === targetIndex ? { ...ex, sets: nextSets } : ex,
      );

      return withMutation({
        ...state,
        exercises: nextExercises,
      });
    }

    case "PAUSE_REST": {
      if (!state.rest || state.rest.pausedRemainingSeconds !== null) {
        return withMutation(state);
      }
      const remaining = computeRemainingRestSeconds(state.rest, nowMs);
      if (remaining <= 0) {
        return withMutation({
          ...state,
          rest: null,
          machineState: deriveActiveMachineState(
            state.exercises,
            state.currentExerciseIndex,
            null,
            nowMs,
          ),
        });
      }
      return withMutation({
        ...state,
        rest: {
          ...state.rest,
          pausedAtMs: nowMs,
          pausedRemainingSeconds: remaining,
        },
      });
    }

    case "RESUME_REST": {
      if (!state.rest || state.rest.pausedRemainingSeconds === null) {
        return withMutation(state);
      }
      const remaining = Math.max(0, state.rest.pausedRemainingSeconds);
      if (remaining <= 0) {
        return withMutation({
          ...state,
          rest: null,
          machineState: deriveActiveMachineState(
            state.exercises,
            state.currentExerciseIndex,
            null,
            nowMs,
          ),
        });
      }
      return withMutation({
        ...state,
        machineState: "RESTING",
        rest: {
          ...state.rest,
          pausedAtMs: null,
          pausedRemainingSeconds: null,
          endsAtMs: nowMs + remaining * 1000,
        },
      });
    }

    case "ADJUST_REST": {
      if (!state.rest) {
        return { state, applied: false, reason: "Nenhum descanso ativo no momento." };
      }

      if (state.rest.pausedRemainingSeconds !== null) {
        const nextRemaining = Math.max(
          0,
          state.rest.pausedRemainingSeconds + command.deltaSeconds,
        );
        if (nextRemaining <= 0) {
          return withMutation({
            ...state,
            rest: null,
            machineState: deriveActiveMachineState(
              state.exercises,
              state.currentExerciseIndex,
              null,
              nowMs,
            ),
          });
        }
        return withMutation({
          ...state,
          rest: {
            ...state.rest,
            durationSeconds: Math.max(state.rest.durationSeconds, nextRemaining),
            pausedRemainingSeconds: nextRemaining,
          },
        });
      }

      const currentRemaining = computeRemainingRestSeconds(state.rest, nowMs);
      const nextRemaining = Math.max(0, currentRemaining + command.deltaSeconds);
      if (nextRemaining <= 0) {
        return withMutation({
          ...state,
          rest: null,
          machineState: deriveActiveMachineState(
            state.exercises,
            state.currentExerciseIndex,
            null,
            nowMs,
          ),
        });
      }

      return withMutation({
        ...state,
        rest: {
          ...state.rest,
          durationSeconds: Math.max(state.rest.durationSeconds, nextRemaining),
          endsAtMs: nowMs + nextRemaining * 1000,
        },
      });
    }

    case "SKIP_REST":
    case "FINISH_REST_ELAPSED": {
      if (!state.rest) {
        return withMutation(state);
      }
      const nextState = deriveActiveMachineState(
        state.exercises,
        state.currentExerciseIndex,
        null,
        nowMs,
      );
      return withMutation({
        ...state,
        rest: null,
        machineState: nextState,
      });
    }

    case "NEXT_EXERCISE": {
      if (command.fromExerciseSessionId) {
        const currentEx = state.exercises[state.currentExerciseIndex];
        if (currentEx && currentEx.id !== command.fromExerciseSessionId) {
          return {
            state,
            applied: false,
            reason: "Exercício já avançado anteriormente.",
          };
        }
      }
      const nextIdx = findNextPendingExerciseIndex(
        state.exercises,
        state.currentExerciseIndex,
      );
      return withMutation({
        ...state,
        rest: null,
        currentExerciseIndex: nextIdx,
        machineState: deriveActiveMachineState(state.exercises, nextIdx, null, nowMs),
      });
    }

    case "FINISH_EXERCISE_EARLY": {
      const targetIndex = state.exercises.findIndex(
        (ex) => ex.id === command.exerciseSessionId,
      );
      if (targetIndex === -1) {
        return { state, applied: false, reason: "Exercício não encontrado." };
      }
      const target = state.exercises[targetIndex];
      if (
        target.status === "COMPLETED" ||
        target.status === "PARTIAL" ||
        target.status === "SKIPPED"
      ) {
        return {
          state,
          applied: false,
          reason: "Exercício já finalizado.",
        };
      }

      const nowIso = new Date(nowMs).toISOString();
      const nextStatus: ExecutionExerciseState["status"] =
        target.sets.length >= target.prescribedSets
          ? "COMPLETED"
          : target.sets.length > 0
            ? "PARTIAL"
            : "SKIPPED";

      const nextExercises = state.exercises.map((ex, idx) =>
        idx === targetIndex
          ? {
              ...ex,
              status: nextStatus,
              deferred: false,
              completedAt: nextStatus === "SKIPPED" ? null : nowIso,
              skippedReason:
                nextStatus === "SKIPPED"
                  ? command.reason?.trim() ||
                    "Finalizado antecipadamente sem séries registradas"
                  : ex.skippedReason,
            }
          : ex,
      );

      const nextRest =
        state.rest?.exerciseSessionId === command.exerciseSessionId
          ? null
          : state.rest;

      const hasMoreExercises = nextExercises.some(
        (ex, idx) =>
          idx !== targetIndex &&
          ex.status !== "COMPLETED" &&
          ex.status !== "PARTIAL" &&
          ex.status !== "SKIPPED",
      );

      const nextIndex = hasMoreExercises
        ? findNextPendingExerciseIndex(nextExercises, targetIndex)
        : targetIndex;

      return withMutation({
        ...state,
        exercises: nextExercises,
        rest: nextRest,
        currentExerciseIndex: nextIndex,
        machineState: hasMoreExercises
          ? deriveActiveMachineState(nextExercises, nextIndex, nextRest, nowMs)
          : "EXERCISE_COMPLETED",
      });
    }

    case "SELECT_EXERCISE": {
      if (
        command.exerciseIndex < 0 ||
        command.exerciseIndex >= state.exercises.length
      ) {
        return { state, applied: false, reason: "Índice de exercício inválido." };
      }
      return withMutation({
        ...state,
        currentExerciseIndex: command.exerciseIndex,
        machineState: deriveActiveMachineState(
          state.exercises,
          command.exerciseIndex,
          state.rest,
          nowMs,
        ),
      });
    }

    case "SKIP_EXERCISE": {
      const targetIndex = state.exercises.findIndex(
        (ex) => ex.id === command.exerciseSessionId,
      );
      if (targetIndex === -1) {
        return { state, applied: false, reason: "Exercício não encontrado." };
      }

      const nextExercises = state.exercises.map((ex, idx) =>
        idx === targetIndex
          ? {
              ...ex,
              status: "SKIPPED" as const,
              skippedReason:
                command.reason?.trim() || "Pulado pelo aluno durante o treino.",
              completedAt: null,
            }
          : ex,
      );

      const nextRest =
        state.rest?.exerciseSessionId === command.exerciseSessionId
          ? null
          : state.rest;

      const nextIndex = findNextPendingExerciseIndex(nextExercises, targetIndex);
      return withMutation({
        ...state,
        exercises: nextExercises,
        rest: nextRest,
        currentExerciseIndex: nextIndex,
        machineState: deriveActiveMachineState(
          nextExercises,
          nextIndex,
          nextRest,
          nowMs,
        ),
      });
    }

    case "DEFER_BUSY_EXERCISE": {
      const targetIndex = state.exercises.findIndex(
        (ex) => ex.id === command.exerciseSessionId,
      );
      if (targetIndex === -1) {
        return { state, applied: false, reason: "Exercício não encontrado." };
      }
      const target = state.exercises[targetIndex];
      if (target.status === "COMPLETED" || target.status === "SKIPPED") {
        return {
          state,
          applied: false,
          reason: "Apenas exercícios pendentes ou em andamento podem ser adiados.",
        };
      }
      if (
        targetIndex===state.exercises.length-1 ||
        state.exercises.slice(targetIndex).some(e=>e.blockId || e.allowReorder===false || e.blockOrderLocked || PROTECTED_BLOCK_METHODS.has(e.trainingMethod??"")) ||
        target.allowReorder === false ||
        target.blockOrderLocked === true ||
        (target.trainingMethod && PROTECTED_BLOCK_METHODS.has(target.trainingMethod))
      ) {
        return {
          state,
          applied: false,
          reason:
            "REORDER_BLOCKED_PROTECTED_BLOCK: Este exercício faz parte de um bloco/sequência obrigatória (aquecimento, bi-set, tri-set, supersérie ou circuito) e não pode ser adiado.",
        };
      }
      if (state.exercises.length < 2) {
        return {
          state,
          applied: false,
          reason: "Não há outro exercício disponível para reordenar.",
        };
      }

      const withoutTarget = state.exercises.filter((_, idx) => idx !== targetIndex);
      const deferredTarget: ExecutionExerciseState = {
        ...target,
        deferred: true,
      };
      const reordered = [...withoutTarget, deferredTarget].map((ex, idx) => ({
        ...ex,
        orderIndex: idx,
      }));
      const nextIndex = Math.min(targetIndex, reordered.length - 1);
      const nextRest =
        state.rest?.exerciseSessionId === command.exerciseSessionId
          ? null
          : state.rest;

      return withMutation({
        ...state,
        exercises: reordered,
        rest: nextRest,
        currentExerciseIndex: nextIndex,
        machineState: deriveActiveMachineState(reordered, nextIndex, nextRest, nowMs),
      });
    }

    case "SUBSTITUTE_WITH_ALTERNATIVE": {
      const targetIndex = state.exercises.findIndex(
        (ex) => ex.id === command.exerciseSessionId,
      );
      if (targetIndex === -1) {
        return { state, applied: false, reason: "Exercício não encontrado." };
      }
      const target = state.exercises[targetIndex];
      if (target.sets.length > 0 || target.substitutedFromExerciseId || target.status === "COMPLETED" || target.status==="SKIPPED") {
        return {
          state,
          applied: false,
          reason: "Não é possível substituir exercício que já possui séries registradas.",
        };
      }

      const alt = (target.prescribedAlternatives ?? []).find(
        (a) => a.exerciseId === command.alternativeExerciseId,
      );
      if (!alt) {
        return {
          state,
          applied: false,
          reason:
            "ALTERNATIVE_NOT_PRESCRIBED: Substituição bloqueada porque o exercício alternativo não foi autorizado pelo personal.",
        };
      }

      const originalId = target.substitutedFromExerciseId ?? target.exerciseId;
      // Fase 4.1-A: NUNCA transfere automaticamente a carga do exercício original para o substituto
      const nextExercises = state.exercises.map((ex, idx) =>
        idx === targetIndex
          ? {
              ...ex,
              exerciseId: alt.exerciseId,
              name: alt.name,
              muscleGroup: alt.muscleGroup,
              equipment: alt.equipment,
              prescribedSets: alt.sets ?? ex.prescribedSets,
              prescribedReps: alt.repsRange ?? ex.prescribedReps,
              prescribedRestSeconds: alt.restSeconds ?? ex.prescribedRestSeconds,
              prescribedTargetLoadKg: alt.targetLoadKg ?? null,
              lastLoadKg: alt.lastLoadKg ?? null,
              trainingMethod: alt.trainingMethod ?? ex.trainingMethod ?? "TRADITIONAL",
              instructions: alt.instructions ?? [],
              trainerNotes: alt.notes ?? null,
              englishName: null,
              prescribedAlternatives: [],
              mediaUrl: alt.mediaUrl ?? null,
              substitutedFromExerciseId: originalId,
              substitutionAuthType: alt.authorizationType ?? "TRAINER_PRESCRIBED",
              substitutionReason:
                command.reason?.trim() || "Equipamento ocupado — alternativa prescrita.",
            }
          : ex,
      );

      return withMutation({
        ...state,
        exercises: nextExercises,
        machineState: deriveActiveMachineState(
          nextExercises,
          state.currentExerciseIndex,
          state.rest,
          nowMs,
        ),
      });
    }

    case "FINISH_WORKOUT": {
      const normalizedExercises = state.exercises.map((ex) => ({
        ...ex,
        status: deriveExerciseStatus(ex),
      }));

      const allCompleted =
        normalizedExercises.length > 0 &&
        normalizedExercises.every((ex) => ex.status === "COMPLETED");

      const finalMachineState: "COMPLETED" | "PARTIALLY_COMPLETED" =
        command.mode === "PARTIAL" || !allCompleted
          ? "PARTIALLY_COMPLETED"
          : "COMPLETED";

      return withMutation({
        ...state,
        machineState: finalMachineState,
        finishedAtMs: nowMs,
        pausedAtMs: null,
        stateBeforePause: null,
        rest: null,
        exercises: normalizedExercises,
        notes: command.notes !== undefined ? command.notes : state.notes,
      });
    }
  }
}

export function buildExecutionSummary(
  state: WorkoutExecutionState,
  nowMs: number = Date.now(),
): ExecutionSummary {
  const endMs = state.finishedAtMs ?? nowMs;
  const durationSeconds = Math.max(0, Math.round((endMs - state.startedAtMs) / 1000));

  let completedExercises = 0;
  let partialExercises = 0;
  let skippedExercises = 0;
  let pendingExercises = 0;
  let totalSetsCompleted = 0;
  let totalPrescribedSets = 0;
  let totalVolumeKg = 0;

  const exerciseBreakdown = state.exercises.map((ex) => {
    const status = deriveExerciseStatus(ex);
    if (status === "COMPLETED") completedExercises += 1;
    else if (status === "PARTIAL") partialExercises += 1;
    else if (status === "SKIPPED") skippedExercises += 1;
    else pendingExercises += 1;

    totalPrescribedSets += ex.prescribedSets;
    totalSetsCompleted += ex.sets.length;

    let volumeKg = 0;
    let maxLoadKg: number | null = null;
    for (const set of ex.sets) {
      volumeKg += set.loadKg * set.reps;
      if (maxLoadKg === null || set.loadKg > maxLoadKg) {
        maxLoadKg = set.loadKg;
      }
    }
    totalVolumeKg += volumeKg;

    return {
      exerciseSessionId: ex.id,
      name: ex.name,
      muscleGroup: ex.muscleGroup,
      equipment: ex.equipment,
      status,
      prescribedSets: ex.prescribedSets,
      completedSets: ex.sets.length,
      maxLoadKg,
      volumeKg: Number(volumeKg.toFixed(2)),
      skippedReason: ex.skippedReason,
    };
  });

  const finalStatus: "COMPLETED" | "PARTIALLY_COMPLETED" =
    state.machineState === "COMPLETED" &&
    partialExercises === 0 &&
    skippedExercises === 0 &&
    pendingExercises === 0
      ? "COMPLETED"
      : "PARTIALLY_COMPLETED";

  return {
    sessionId: state.sessionId,
    finalStatus,
    durationSeconds,
    totalExercises: state.exercises.length,
    completedExercises,
    partialExercises,
    skippedExercises,
    pendingExercises,
    totalSetsCompleted,
    totalPrescribedSets,
    totalVolumeKg: Number(totalVolumeKg.toFixed(2)),
    exerciseBreakdown,
  };
}

export function toSmartwatchSnapshot(
  inputState: WorkoutExecutionState,
  nowMs: number = Date.now(),
): SmartwatchCurrentExerciseDTO {
  const state = reconcileExecutionClock(inputState, nowMs);
  const current = state.exercises[state.currentExerciseIndex] ?? null;

  const totalPrescribed = state.exercises.reduce(
    (acc, ex) => acc + Math.max(1, ex.prescribedSets),
    0,
  );
  const totalDone = state.exercises.reduce(
    (acc, ex) => acc + Math.min(ex.prescribedSets, ex.sets.length),
    0,
  );

  const restRemainingSeconds = computeRemainingRestSeconds(state.rest, nowMs);

  return {
    sessionId: state.sessionId,
    machineState: state.machineState,
    exerciseSessionId: current?.id ?? null,
    exerciseName: current?.name ?? null,
    muscleGroup: current?.muscleGroup ?? null,
    completedSets: current?.sets.length ?? 0,
    prescribedSets: current?.prescribedSets ?? 0,
    prescribedReps: current?.prescribedReps ?? null,
    suggestedLoadKg: current?.prescribedTargetLoadKg ?? null,
    lastLoadKg: current?.lastLoadKg ?? null,
    restRemainingSeconds,
    restTotalSeconds: state.rest?.durationSeconds ?? 0,
    restPaused: state.rest?.pausedRemainingSeconds !== null,
    workoutProgressPercent:
      totalPrescribed > 0 ? Math.round((totalDone / totalPrescribed) * 100) : 0,
  };
}
