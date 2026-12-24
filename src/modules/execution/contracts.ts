/**
 * Contratos explícitos do Motor de Execução de Treinos (Fase 06)
 * e interfaces preparadas para futura integração com Smartwatch (Apple Watch / Wear OS).
 *
 * Esta camada é 100% desacoplada da interface React e de bibliotecas de UI.
 */

export type ExecutionMachineState =
  | "NOT_STARTED"
  | "SET_IN_PROGRESS"
  | "RESTING"
  | "EXERCISE_COMPLETED"
  | "PAUSED"
  | "COMPLETED"
  | "PARTIALLY_COMPLETED";

export type ExerciseExecutionStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "PARTIAL"
  | "COMPLETED"
  | "SKIPPED";

export interface RestTimerState {
  exerciseSessionId: string;
  exerciseName: string;
  durationSeconds: number;
  isManualDuration?: boolean;
  startedAtMs: number;
  endsAtMs: number;
  pausedAtMs: number | null;
  pausedRemainingSeconds: number | null;
}

export interface ExecutionSetLog {
  id?: string;
  setNumber: number;
  reps: number;
  loadKg: number;
  rir?: number | null;
  subSetIndex?: number;
  stageLabel?: string | null;
  durationSeconds?: number | null;
  completedAt: string;
  restUsedSeconds?: number | null;
  notes?: string | null;
  clientMutationId: string;
}

export interface PrescribedAlternativeDTO {
  exerciseId: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  instructions?: string[];
  mediaUrl?: string | null;
  sets?: number;
  repsRange?: string;
  targetLoadKg?: number | null;
  lastLoadKg?: number | null;
  restSeconds?: number;
  trainingMethod?: string;
  authorizationType?: string;
  notes?: string | null;
}

export interface HybridCardioConfigDTO {
  enabled: boolean;
  mode: "RUNNING" | "WALKING" | "TREADMILL";
  targetKm?: number | null;
  targetDurationMin?: number | null;
  notes?: string | null;
}

export interface ExecutionExerciseState {
  id: string;
  exerciseId: string | null;
  name: string;
  englishName?: string | null;
  muscleGroup: string;
  equipment: string;
  orderIndex: number;
  prescribedSets: number;
  prescribedReps: string;
  prescribedTargetLoadKg: number | null;
  lastLoadKg: number | null;
  lastLoadContext?: {
    setNumber: number;
    reps: number;
    date: string;
  } | null;
  prescribedRestSeconds: number;
  instructions: string[];
  trainerNotes: string | null;
  mediaUrl?: string | null;
  mediaType?: "IMAGE" | "ANIMATION" | "VIDEO" | null;
  prescribedAlternatives?: PrescribedAlternativeDTO[];
  substitutedFromExerciseId?: string | null;
  substitutionReason?: string | null;
  substitutionAuthType?: string | null;
  trainingMethod?: string;
  blockId?: string | null;
  blockOrderLocked?: boolean;
  allowReorder?: boolean;
  methodConfig?: Record<string, unknown> | null;
  status: ExerciseExecutionStatus;
  deferred?: boolean;
  skippedReason: string | null;
  completedAt: string | null;
  sets: ExecutionSetLog[];
}

export interface WorkoutExecutionState {
  sessionId: string;
  clientSessionUuid: string;
  planId: string | null;
  planName: string;
  planVersion: number;
  dayId: string | null;
  dayLabel: string;
  hybridCardio?: HybridCardioConfigDTO | null;
  machineState: ExecutionMachineState;
  stateBeforePause: Exclude<ExecutionMachineState, "PAUSED" | "COMPLETED" | "PARTIALLY_COMPLETED"> | null;
  currentExerciseIndex: number;
  startedAtMs: number;
  pausedAtMs: number | null;
  finishedAtMs: number | null;
  rest: RestTimerState | null;
  exercises: ExecutionExerciseState[];
  processedMutationIds: string[];
  notes: string | null;
}

export type ExecutionCommand =
  | {
      type: "START_SESSION";
      clientMutationId: string;
      nowMs?: number;
    }
  | {
      type: "COMPLETE_SET";
      clientMutationId: string;
      exerciseSessionId: string;
      reps: number;
      loadKg: number;
      restSecondsOverride?: number | null;
      notes?: string | null;
      nowMs?: number;
    }
  | {
      type: "UNDO_LAST_SET";
      clientMutationId: string;
      exerciseSessionId: string;
      nowMs?: number;
    }
  | {
      type: "UPDATE_SET";
      clientMutationId: string;
      exerciseSessionId: string;
      setNumber: number;
      reps: number;
      loadKg: number;
      restSecondsOverride?: number | null;
      notes?: string | null;
      nowMs?: number;
    }
  | {
      type: "PAUSE_REST";
      clientMutationId: string;
      nowMs?: number;
    }
  | {
      type: "RESUME_REST";
      clientMutationId: string;
      nowMs?: number;
    }
  | {
      type: "ADJUST_REST";
      clientMutationId: string;
      deltaSeconds: number;
      nowMs?: number;
    }
  | {
      type: "SKIP_REST";
      clientMutationId: string;
      nowMs?: number;
    }
  | {
      type: "FINISH_REST_ELAPSED";
      clientMutationId: string;
      nowMs?: number;
    }
  | {
      type: "NEXT_EXERCISE";
      clientMutationId: string;
      fromExerciseSessionId?: string;
      nowMs?: number;
    }
  | {
      type: "FINISH_EXERCISE_EARLY";
      clientMutationId: string;
      exerciseSessionId: string;
      reason?: string | null;
      nowMs?: number;
    }
  | {
      type: "SELECT_EXERCISE";
      clientMutationId: string;
      exerciseIndex: number;
      nowMs?: number;
    }
  | {
      type: "SKIP_EXERCISE";
      clientMutationId: string;
      exerciseSessionId: string;
      reason?: string | null;
      nowMs?: number;
    }
  | {
      type: "DEFER_BUSY_EXERCISE";
      clientMutationId: string;
      exerciseSessionId: string;
      nowMs?: number;
    }
  | {
      type: "SUBSTITUTE_WITH_ALTERNATIVE";
      clientMutationId: string;
      exerciseSessionId: string;
      alternativeExerciseId: string;
      reason?: string | null;
      nowMs?: number;
    }
  | {
      type: "PAUSE_WORKOUT";
      clientMutationId: string;
      nowMs?: number;
    }
  | {
      type: "RESUME_WORKOUT";
      clientMutationId: string;
      nowMs?: number;
    }
  | {
      type: "FINISH_WORKOUT";
      clientMutationId: string;
      mode?: "AUTO" | "PARTIAL";
      notes?: string | null;
      nowMs?: number;
    };

export interface TransitionResult {
  state: WorkoutExecutionState;
  applied: boolean;
  reason?: string;
}

export interface ExecutionSummary {
  sessionId: string;
  finalStatus: "COMPLETED" | "PARTIALLY_COMPLETED";
  durationSeconds: number;
  totalExercises: number;
  completedExercises: number;
  partialExercises: number;
  skippedExercises: number;
  pendingExercises: number;
  totalSetsCompleted: number;
  totalPrescribedSets: number;
  totalVolumeKg: number;
  exerciseBreakdown: Array<{
    exerciseSessionId: string;
    name: string;
    muscleGroup: string;
    equipment: string;
    status: ExerciseExecutionStatus;
    prescribedSets: number;
    completedSets: number;
    maxLoadKg: number | null;
    volumeKg: number;
    skippedReason: string | null;
  }>;
}

// ─── Contratos futuros para Smartwatch (Wear OS / Apple Watch) ────────────

export interface SmartwatchCurrentExerciseDTO {
  sessionId: string;
  machineState: ExecutionMachineState;
  exerciseSessionId: string | null;
  exerciseName: string | null;
  muscleGroup: string | null;
  completedSets: number;
  prescribedSets: number;
  prescribedReps: string | null;
  suggestedLoadKg: number | null;
  lastLoadKg: number | null;
  restRemainingSeconds: number;
  restTotalSeconds: number;
  restPaused: boolean;
  workoutProgressPercent: number;
}

export type SmartwatchEventType =
  | "WATCH_GET_CURRENT"
  | "WATCH_COMPLETE_SET"
  | "WATCH_UNDO_SET"
  | "WATCH_GET_REST"
  | "WATCH_ADJUST_REST"
  | "WATCH_SKIP_REST"
  | "WATCH_SYNC_PROGRESS";

export interface SmartwatchActionEnvelope {
  event: SmartwatchEventType;
  sessionId: string;
  clientMutationId: string;
  payload?: {
    exerciseSessionId?: string;
    reps?: number;
    loadKg?: number;
    deltaSeconds?: number;
  };
}
