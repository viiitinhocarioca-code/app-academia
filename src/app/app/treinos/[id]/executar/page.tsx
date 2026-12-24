"use client";

import React, { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getForcaStartPath } from "@/components/forca/start";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Footprints,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  X,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import {
  formatInstructionStep,
  resolveExerciseCover,
} from "@/components/student/treinos/detalhes-catalog";
import { ExerciseMediaViewer } from "@/components/workout/ExerciseMediaViewer";
import { ExecutionExerciseGrid } from "@/components/workout/ExecutionExerciseGrid";
import { ExerciseLoadHistoryModal } from "@/components/workout/ExerciseLoadHistoryModal";
import { RestTimer, formatShortRestDuration } from "@/components/workout/RestTimer";
import { getTrainingMethodDefinition, stageInfo } from "@/modules/biomechanics/training-methods";
import type {
  ExecutionCommand,
  ExecutionMachineState,
  WorkoutExecutionState,
} from "@/modules/execution/contracts";
import { computeRemainingRestSeconds, reconcileExecutionClock } from "@/modules/execution/engine";
import {
  isExerciseTransitionRest,
  shouldAutoFinishMinimizedRest,
  shouldShowRestFullscreen,
} from "@/modules/execution/rest-overlay";
import {
  createOfflineExecutionStore,
  generateMutationId,
} from "@/modules/execution/offline-store";

const MACHINE_STATE_LABELS: Record<ExecutionMachineState, string> = {
  NOT_STARTED: "Não iniciado",
  SET_IN_PROGRESS: "Série em execução",
  RESTING: "Descanso ativo",
  EXERCISE_COMPLETED: "Exercícios concluídos",
  PAUSED: "Treino pausado",
  COMPLETED: "Treino concluído",
  PARTIALLY_COMPLETED: "Encerrado parcialmente",
};

function parseSuggestedReps(repsRange: string): number {
  const match = repsRange.match(/\d+/);
  return match ? Number(match[0]) : 10;
}

function fmtKgPt(val: number): string {
  return `${val.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
}

function splitDayTitle(dayLabel: string): { title: string; subtitle: string } {
  const parts = dayLabel.split(/\s*[—-]\s*/);
  if (parts.length >= 2) {
    return { title: parts[0].trim(), subtitle: parts.slice(1).join(" — ").trim() };
  }
  return { title: dayLabel, subtitle: "" };
}

export default function WorkoutExecutionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [state, setState] = useState<WorkoutExecutionState | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncError, setSyncError] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  const [loadInput, setLoadInput] = useState<string>("");
  const [loadOrigin, setLoadOrigin] = useState<"last" | "target" | "prevSet" | "none">("none");
  const [repsInput, setRepsInput] = useState<string>("10");
  const [setNotesInput, setSetNotesInput] = useState<string>("");
  const [editingSetNumber, setEditingSetNumber] = useState<number | null>(null);

  const [showInstructions, setShowInstructions] = useState(false);
  const [showLoadHistory, setShowLoadHistory] = useState(false);
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const [confirmEarlyFinishExId, setConfirmEarlyFinishExId] = useState<string | null>(null);
  const [confirmSkipExerciseId, setConfirmSkipExerciseId] = useState<string | null>(null);
  const [confirmFinishModal, setConfirmFinishModal] = useState(false);

  const [manualRestByExId, setManualRestByExId] = useState<Record<string, number>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.sessionStorage.getItem(`apexfit:rest-override:${id}`);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [showRestConfig, setShowRestConfig] = useState(false);
  const [customRestInput, setCustomRestInput] = useState("");
  const [minimizedRestStartedAtMs, setMinimizedRestStartedAtMs] = useState<number | null>(null);
  // Descanso de troca de exercício começa minimizado; guarda o que o aluno abriu em tela cheia
  const [expandedRestStartedAtMs, setExpandedRestStartedAtMs] = useState<number | null>(null);
  const [miniRestSec, setMiniRestSec] = useState(0);

  const setExerciseManualRest = useCallback(
    (exerciseSessionId: string, seconds: number | null) => {
      setManualRestByExId((prev) => {
        const next = { ...prev };
        if (seconds === null) delete next[exerciseSessionId];
        else next[exerciseSessionId] = Math.max(0, Math.min(600, Math.round(seconds)));
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.setItem(
              `apexfit:rest-override:${id}`,
              JSON.stringify(next),
            );
          } catch {
            // ignora erro de quota
          }
        }
        return next;
      });
    },
    [id],
  );

  const clickLockRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const storeRef = useRef(createOfflineExecutionStore());

  const syncWithServer = useCallback(async (sessionId: string) => {
    const store = storeRef.current;
    if (syncInFlightRef.current || store.getPendingCount(sessionId) === 0) return;
    syncInFlightRef.current = true;
    try {
      const result = await store.flushPendingMutations(sessionId, async (commands) => {
        const res = await fetch(`/api/student/sessions/${sessionId}/execution`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ commands }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          return { ok: false, error: data.error ?? `HTTP ${res.status}` };
        }
        const json = await res.json();
        return {
          ok: true,
          state: json.executionState,
          processedIds: json.processedIds,
          rejectedIds: json.rejectedIds,
        };
      });

      if (result.state) {
        setState(result.state);
      }
      setPendingSyncCount(result.remainingCount);
      setSyncError(Boolean(result.error));
    } finally {
      syncInFlightRef.current = false;
    }
  }, []);

  const syncInputsFromExercise = useCallback((execState: WorkoutExecutionState) => {
    const ex = execState.exercises[execState.currentExerciseIndex];
    if (!ex) return;
    setHeroImageFailed(false);
    const lastSet = ex.sets[ex.sets.length - 1];
    if (lastSet) {
      setLoadInput(String(lastSet.loadKg));
      setLoadOrigin("prevSet");
      setRepsInput(String(lastSet.reps));
    } else if (ex.lastLoadKg !== null) {
      setLoadInput(String(ex.lastLoadKg));
      setLoadOrigin("last");
      setRepsInput(String(parseSuggestedReps(ex.prescribedReps)));
    } else if (ex.prescribedTargetLoadKg !== null) {
      setLoadInput(String(ex.prescribedTargetLoadKg));
      setLoadOrigin("target");
      setRepsInput(String(parseSuggestedReps(ex.prescribedReps)));
    } else {
      setLoadInput("");
      setLoadOrigin("none");
      setRepsInput(String(parseSuggestedReps(ex.prescribedReps)));
    }
    setSetNotesInput("");
    setEditingSetNumber(null);
  }, []);

  const bootstrapSession = useCallback(async () => {
    const store = storeRef.current;
    const localMatch = store.getSession(id);
    if (localMatch) {
      setState(localMatch);
      setPendingSyncCount(store.getPendingCount(localMatch.sessionId));
      syncInputsFromExercise(localMatch);
    }

    try {
      const execRes = await fetch(`/api/student/sessions/${id}/execution`, {
        cache: "no-store",
      });
      if (execRes.status === 401 || execRes.status === 403) {
        setState(null);
        setNeedsAuth(true);
        return;
      }

      if (execRes.ok) {
        const json = await execRes.json();
        const merged = store.saveServerSessionSnapshot(json.executionState);
        setState(merged);
        setPendingSyncCount(store.getPendingCount(merged.sessionId));
        syncInputsFromExercise(merged);
        setNeedsAuth(false);
        await syncWithServer(merged.sessionId);
        return;
      }

      if (execRes.status === 404) {
        const startRes = await fetch("/api/student/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dayId: id,
            clientSessionUuid: generateMutationId("sess"),
          }),
        });
        if (startRes.status === 401 || startRes.status === 403) {
          setNeedsAuth(true);
          return;
        }
        if (startRes.ok) {
          const json = await startRes.json();
          const merged = store.saveServerSessionSnapshot(json.executionState);
          setState(merged);
          setPendingSyncCount(store.getPendingCount(merged.sessionId));
          syncInputsFromExercise(merged);
          setNeedsAuth(false);
          if (merged.sessionId !== id) {
            router.replace(`/app/treinos/${merged.sessionId}/executar`);
          }
          return;
        }
        const checkPath = getForcaStartPath((await startRes.json().catch(() => ({}))).code, id);
        if (checkPath) {
          router.replace(checkPath);
          return;
        }
      }

      if (!localMatch) {
        setError("Não foi possível carregar ou iniciar esta sessão de treino.");
      }
    } catch {
      if (!localMatch) {
        setError("Sem conexão no momento e nenhuma cópia offline foi encontrada.");
      }
    } finally {
      setLoading(false);
    }
  }, [id, router, syncInputsFromExercise, syncWithServer]);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      if (typeof navigator !== "undefined") {
        setIsOnline(navigator.onLine);
      }
      if (!cancelled) {
        await bootstrapSession();
      }
    };
    void init();

    const handleOnline = () => {
      setIsOnline(true);
      setSyncError(false);
      const active = storeRef.current.getSession(id) ?? storeRef.current.getActiveSession();
      if (active) {
        void syncWithServer(active.sessionId);
      }
    };
    const handleOffline = () => setIsOnline(false);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        setState((prev) => (prev ? reconcileExecutionClock(prev, Date.now()) : prev));
        const active = storeRef.current.getSession(id);
        if (active && navigator.onLine) {
          void syncWithServer(active.sessionId);
        }
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [bootstrapSession, id, syncWithServer]);

  const dispatchCommand = useCallback(
    async (command: ExecutionCommand, opts?: { redirectOnFinish?: boolean }) => {
      if (!state) return;
      if (clickLockRef.current) return;
      clickLockRef.current = true;
      setError(null);

      try {
        const res = storeRef.current.dispatchOfflineCommand(
          state.sessionId,
          command,
          Date.now(),
        );
        if (!res.applied || !res.state) {
          if (res.reason && !res.reason.includes("já avançado")) {
            setError(res.reason);
          }
          return;
        }

        setState(res.state);
        if (
          command.type === "COMPLETE_SET" &&
          state.exercises[state.currentExerciseIndex]?.trainingMethod === "DROP_SET" &&
          state.currentExerciseIndex === res.state.currentExerciseIndex
        ) {
          setLoadInput("");
          setLoadOrigin("none");
        }
        setPendingSyncCount(res.pendingCount);

        if (
          command.type === "NEXT_EXERCISE" ||
          command.type === "FINISH_EXERCISE_EARLY" ||
          command.type === "SUBSTITUTE_WITH_ALTERNATIVE" ||
          command.type === "DEFER_BUSY_EXERCISE" ||
          state.currentExerciseIndex !== res.state.currentExerciseIndex ||
          command.type === "SELECT_EXERCISE" ||
          command.type === "SKIP_EXERCISE"
        ) {
          syncInputsFromExercise(res.state);
        }

        if (typeof navigator === "undefined" || navigator.onLine) {
          await syncWithServer(res.state.sessionId);
        } else {
          setSyncError(false);
        }

        if (
          opts?.redirectOnFinish &&
          (res.state.machineState === "COMPLETED" ||
            res.state.machineState === "PARTIALLY_COMPLETED")
        ) {
          router.push(`/app/treinos/${res.state.sessionId}/resumo`);
        }
      } finally {
        window.setTimeout(() => {
          clickLockRef.current = false;
        }, 180);
      }
    },
    [router, state, syncInputsFromExercise, syncWithServer],
  );

  const currentExercise = state ? state.exercises[state.currentExerciseIndex] : null;
  const totalPrescribedSets = state
    ? state.exercises.reduce((acc, ex) => acc + ex.prescribedSets, 0)
    : 0;
  const totalDoneSets = state
    ? state.exercises.reduce((acc, ex) => acc + ex.sets.length, 0)
    : 0;
  const progressPct =
    totalPrescribedSets > 0
      ? Math.min(100, Math.round((totalDoneSets / totalPrescribedSets) * 100))
      : 0;

  const sessionCounts = useMemo(() => {
    if (!state) {
      return { completed: 0, partial: 0, skipped: 0, deferred: 0, pending: 0 };
    }
    return state.exercises.reduce(
      (acc, ex) => {
        if (ex.status === "COMPLETED") acc.completed += 1;
        else if (ex.status === "PARTIAL") acc.partial += 1;
        else if (ex.status === "SKIPPED") acc.skipped += 1;
        else if (ex.deferred) acc.deferred += 1;
        else acc.pending += 1;
        return acc;
      },
      { completed: 0, partial: 0, skipped: 0, deferred: 0, pending: 0 },
    );
  }, [state]);

  const hasPendingOrSkipped = state
    ? state.exercises.some((ex) => ex.status !== "COMPLETED")
    : false;
  const isTerminal =
    state?.machineState === "COMPLETED" ||
    state?.machineState === "PARTIALLY_COMPLETED";

  const handleCompleteSet = () => {
    if (!state || !currentExercise) return;
    const normalized = loadInput.trim().replace(",", ".");
    const loadKg = Number(normalized);
    const reps = Number(repsInput);

    if (!normalized || !Number.isFinite(loadKg) || loadKg < 0) {
      setError("Informe uma carga válida em kg (0 ou maior).");
      return;
    }
    if (!Number.isFinite(reps) || reps < 1) {
      setError("Informe pelo menos 1 repetição.");
      return;
    }

    if (editingSetNumber !== null) {
      void dispatchCommand({
        type: "UPDATE_SET",
        clientMutationId: generateMutationId("upd"),
        exerciseSessionId: currentExercise.id,
        setNumber: editingSetNumber,
        reps,
        loadKg,
        notes: setNotesInput.trim() || null,
      });
      setEditingSetNumber(null);
      setSetNotesInput("");
      return;
    }

    const overrideRest = manualRestByExId[currentExercise.id];
    void dispatchCommand({
      type: "COMPLETE_SET",
      clientMutationId: generateMutationId("set"),
      exerciseSessionId: currentExercise.id,
      reps,
      loadKg,
      ...(overrideRest !== undefined ? { restSecondsOverride: overrideRest } : {}),
      notes: setNotesInput.trim() || null,
    });
    setSetNotesInput("");
  };

  useEffect(() => {
    const rest = state?.rest;
    if (!rest || state?.machineState !== "RESTING") return;
    const tick = () => setMiniRestSec(computeRemainingRestSeconds(rest, Date.now()));
    const initTimer = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 500);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [state?.machineState, state?.rest]);

  const restExercise =
    state?.rest && state.exercises.length > 0
      ? state.exercises.find((e) => e.id === state.rest!.exerciseSessionId) ??
        currentExercise
      : currentExercise;

  const restNextSetLabel = (() => {
    if (!restExercise) return "Próxima";
    const nextNum = restExercise.sets.length + 1;
    if (nextNum <= restExercise.prescribedSets) {
      return `Série ${nextNum}/${restExercise.prescribedSets}`;
    }
    return "Próx. exerc.";
  })();

  const restPrescribedForTarget = restExercise
    ? (stageInfo(
        restExercise.trainingMethod,
        restExercise.methodConfig,
        Math.max(0, restExercise.sets.length - 1),
      )?.restSeconds ?? restExercise.prescribedRestSeconds)
    : undefined;

  const activeManualRest = currentExercise ? manualRestByExId[currentExercise.id] : undefined;
  const effectiveRestSeconds =
    currentExercise && activeManualRest !== undefined
      ? activeManualRest
      : currentExercise?.prescribedRestSeconds ?? 0;

  // Entre séries: tela cheia. Ao concluir o exercício: minimizado, mostrando o próximo exercício.
  const isTransitionRest = isExerciseTransitionRest(state?.rest ?? null, restExercise ?? null);
  const isRestOverlayOpen =
    state?.machineState === "RESTING" &&
    shouldShowRestFullscreen({
      rest: state.rest ?? null,
      target: restExercise ?? null,
      minimizedAtMs: minimizedRestStartedAtMs,
      expandedAtMs: expandedRestStartedAtMs,
    });

  // Descanso minimizado que zerou encerra sozinho (em tela cheia, o RestTimer já faz isso)
  const autoFinishedRestRef = useRef<number | null>(null);
  useEffect(() => {
    const rest = state?.rest;
    if (state?.machineState !== "RESTING" || !rest) return;
    const remaining = computeRemainingRestSeconds(rest, Date.now());
    if (
      shouldAutoFinishMinimizedRest({
        rest,
        remainingSeconds: remaining,
        fullscreen: isRestOverlayOpen,
        alreadyFinishedAtMs: autoFinishedRestRef.current,
      })
    ) {
      autoFinishedRestRef.current = rest.startedAtMs;
      void dispatchCommand({ type: "FINISH_REST_ELAPSED", clientMutationId: generateMutationId("relap") });
    }
  }, [miniRestSec, state?.machineState, state?.rest, isRestOverlayOpen, dispatchCommand]);

  const heroCoverSlug = currentExercise
    ? resolveExerciseCover({
        exerciseId: currentExercise.exerciseId ?? "",
        name: currentExercise.name,
        equipment: currentExercise.equipment,
      })
    : null;

  const dayMeta = state ? splitDayTitle(state.dayLabel) : { title: "Treino", subtitle: "" };
  const earlyFinishTarget =
    confirmEarlyFinishExId && state
      ? state.exercises.find((e) => e.id === confirmEarlyFinishExId) ?? null
      : null;

  const syncBadge = !isOnline
    ? { dot: "bg-amber-400", text: "Offline", cls: "text-amber-300" }
    : syncError
      ? { dot: "bg-red-400", text: "Falha sync", cls: "text-red-300" }
      : pendingSyncCount > 0
        ? { dot: "bg-amber-400", text: `${pendingSyncCount} pend.`, cls: "text-amber-300" }
        : { dot: "bg-emerald-400", text: "Sinc.", cls: "text-emerald-400" };

  return (
    <StudentShell
      hideBottomNav
      surfaceClassName="bg-[#0E1110]"
      containerClassName="max-w-[540px] md:max-w-[700px]"
      header={
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/app/treinos"
              aria-label="Voltar para treinos"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#303730] bg-[#1A1D1A] text-[#F4F5F1] transition-colors hover:border-[#495249]"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-[22px] font-extrabold leading-tight tracking-tight text-[#F4F5F1]">
                {dayMeta.title}
              </h1>
              <p className="truncate text-[12px] text-[#A5ABA5]">
                {state ? `${state.planName} (v${state.planVersion})` : "Carregando..."}
              </p>
            </div>
          </div>

          {state && !isTerminal && (
            <button
              type="button"
              onClick={() =>
                dispatchCommand({
                  type:
                    state.machineState === "PAUSED"
                      ? "RESUME_WORKOUT"
                      : "PAUSE_WORKOUT",
                  clientMutationId: generateMutationId("pause"),
                })
              }
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[#303730] bg-[#1A1D1A] px-4 text-[13px] font-semibold text-[#F4F5F1] transition-colors hover:border-[#495249]"
            >
              {state.machineState === "PAUSED" ? (
                <>
                  <Play className="h-4 w-4 text-[#CCEC7D]" aria-hidden="true" />
                  Retomar
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  Pausar
                </>
              )}
            </button>
          )}
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={bootstrapSession} />
      ) : loading ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-16 animate-pulse rounded-[16px] bg-[#1A1D1A]" />
          <div className="grid grid-cols-2 gap-2.5">
            <div className="h-16 animate-pulse rounded-[14px] bg-[#1A1D1A]" />
            <div className="h-16 animate-pulse rounded-[14px] bg-[#1A1D1A]" />
          </div>
          <div className="h-48 animate-pulse rounded-[16px] bg-[#1A1D1A]" />
        </div>
      ) : !state || !currentExercise ? (
        <div className="rounded-[18px] border border-[#303730] bg-[#1A1D1A] p-5 text-sm text-red-300">
          {error ?? "Nenhum exercício encontrado nesta sessão."}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Subtítulo da divisão + status real de sincronização */}
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <p className="min-w-0 truncate text-[#A5ABA5]">
              {dayMeta.subtitle || state.dayLabel}
            </p>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 text-[12px] font-semibold ${syncBadge.cls}`}
            >
              <span className={`h-2 w-2 rounded-full ${syncBadge.dot}`} aria-hidden="true" />
              {syncBadge.text}
            </span>
          </div>

          {/* 2. Progresso da sessão */}
          <section
            aria-label="Progresso da sessão"
            className="rounded-[16px] border border-[#303730] bg-[#1A1D1A] p-3.5"
          >
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span className="font-bold text-[#CCEC7D]">
                {MACHINE_STATE_LABELS[state.machineState]}
              </span>
              <span className="tabular-nums text-[#A5ABA5]">
                {totalDoneSets}/{totalPrescribedSets} séries totais
              </span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#2A302A]">
              <div
                className="h-full rounded-full bg-[#CCEC7D] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </section>

          {error && (
            <div
              role="alert"
              className="rounded-[14px] border border-red-500/30 bg-red-500/12 px-4 py-2.5 text-[12px] text-red-200"
            >
              {error}
            </div>
          )}

          {/* Sessão já encerrada */}
          {isTerminal && (
            <section className="rounded-[18px] border border-[#CCEC7D]/45 bg-[#1A1D1A] p-5 text-center">
              <CheckCircle2 className="mx-auto h-9 w-9 text-[#CCEC7D]" aria-hidden="true" />
              <h2 className="mt-2 text-[18px] font-bold text-[#F4F5F1]">
                Sessão encerrada
              </h2>
              <p className="mt-1 text-[13px] text-[#A5ABA5]">
                Confira o resumo completo e envie seu feedback para o personal.
              </p>
              <Link
                href={`/app/treinos/${state.sessionId}/resumo`}
                className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-[14px] bg-[#CCEC7D] px-4 text-[14px] font-bold text-[#0E1110]"
              >
                Abrir resumo do treino
              </Link>
            </section>
          )}

          {/* Revisão ao concluir o último exercício (nunca encerra automaticamente) */}
          {!isTerminal && state.machineState === "EXERCISE_COMPLETED" && (
            <section className="space-y-3 rounded-[16px] border border-[#CCEC7D]/50 bg-[#1B2216] p-4">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#CCEC7D]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[15px] font-bold text-[#F4F5F1]">
                    Todos os exercícios da fila foram percorridos
                  </p>
                  <p className="mt-0.5 text-[12px] text-[#A5ABA5]">
                    {sessionCounts.completed} concluído(s) · {sessionCounts.partial} parcial(is) ·{" "}
                    {sessionCounts.skipped} pulado(s)
                    {sessionCounts.deferred > 0
                      ? ` · ${sessionCounts.deferred} adiado(s)`
                      : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmFinishModal(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#CCEC7D] text-[14px] font-bold text-[#0E1110]"
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
                Revisar e encerrar treino
              </button>
            </section>
          )}

          {/* Cronômetro de descanso ativo (tela cheia sobre a foto do exercício ou faixa minimizada) */}
          {state.machineState === "RESTING" && state.rest && isRestOverlayOpen && (
            <RestTimer
              rest={state.rest}
              fullscreen
              exerciseId={restExercise?.exerciseId}
              exerciseName={restExercise?.name ?? state.rest.exerciseName}
              muscleGroup={restExercise?.muscleGroup}
              equipment={restExercise?.equipment}
              mediaUrl={restExercise?.mediaUrl}
              instructions={restExercise?.instructions ?? []}
              nextSetLabel={restNextSetLabel}
              prescribedRestSeconds={restPrescribedForTarget}
              onMinimize={() => {
                setMinimizedRestStartedAtMs(state.rest!.startedAtMs);
                setExpandedRestStartedAtMs(null);
              }}
              onSelectManualDefault={(secs) => {
                if (restExercise) setExerciseManualRest(restExercise.id, secs);
              }}
              onAdjust={(delta) =>
                dispatchCommand({
                  type: "ADJUST_REST",
                  clientMutationId: generateMutationId("adj"),
                  deltaSeconds: delta,
                })
              }
              onTogglePause={() =>
                dispatchCommand({
                  type:
                    state.rest?.pausedRemainingSeconds !== null
                      ? "RESUME_REST"
                      : "PAUSE_REST",
                  clientMutationId: generateMutationId("rpause"),
                })
              }
              onSkip={() => {
                setMinimizedRestStartedAtMs(null);
                void dispatchCommand({
                  type: "SKIP_REST",
                  clientMutationId: generateMutationId("rskip"),
                });
              }}
              onElapsed={() => {
                setMinimizedRestStartedAtMs(null);
                void dispatchCommand({
                  type: "FINISH_REST_ELAPSED",
                  clientMutationId: generateMutationId("relap"),
                });
              }}
            />
          )}

          {state.machineState === "RESTING" && state.rest && !isRestOverlayOpen && (
            <div className="flex items-center justify-between gap-2 rounded-[16px] border border-[#CCEC7D]/45 bg-[#1B2216] px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#CCEC7D]">
                  {isTransitionRest
                    ? `Descanso · próximo: ${restExercise?.name ?? state.rest.exerciseName}`
                    : `Descanso ativo · ${restNextSetLabel}`}
                </p>
                <p className="text-lg font-black leading-tight tabular-nums text-[#F4F5F1]">
                  {formatShortRestDuration(miniRestSec)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMinimizedRestStartedAtMs(null);
                    setExpandedRestStartedAtMs(state.rest!.startedAtMs);
                  }}
                  className="min-h-[36px] rounded-full bg-[#CCEC7D] px-3 text-xs font-bold text-[#0E1110]"
                >
                  Abrir relógio
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMinimizedRestStartedAtMs(null);
                    void dispatchCommand({
                      type: "SKIP_REST",
                      clientMutationId: generateMutationId("rskip"),
                    });
                  }}
                  className="min-h-[36px] rounded-full border border-white/15 px-3 text-xs font-semibold text-[#F4F5F1]"
                >
                  Pular
                </button>
              </div>
            </div>
          )}

          {/* 3. Ficha Visual — Grade de 2 colunas */}
          <ExecutionExerciseGrid
            exercises={state.exercises}
            currentIndex={state.currentExerciseIndex}
            onSelect={(idx) =>
              dispatchCommand({
                type: "SELECT_EXERCISE",
                clientMutationId: generateMutationId("sel"),
                exerciseIndex: idx,
              })
            }
          />

          {/* 4. Exercício atual */}
          <section className="space-y-3.5">
            <div>
              <p className="text-[12px] font-bold text-[#CCEC7D]">
                Exercício {state.currentExerciseIndex + 1} de {state.exercises.length} ·{" "}
                {currentExercise.muscleGroup}
              </p>
              <h2 className="mt-0.5 break-words text-[24px] font-extrabold leading-tight tracking-tight text-[#F4F5F1]">
                {currentExercise.name}
              </h2>
              <p className="mt-0.5 text-[13px] text-[#A5ABA5]">
                Equipamento: {currentExercise.equipment}
              </p>
            </div>

            {/* Bloco horizontal de imagem do mascote / mídia autorizada + botão Instruções */}
            <div className="relative overflow-hidden rounded-[18px] border border-[#303730] bg-[#141715]">
              {heroCoverSlug && !heroImageFailed ? (
                <picture className="contents">
                  <source
                    type="image/webp"
                    srcSet={[640, 960, 1440]
                      .map(
                        (w) =>
                          `/detalhes-treino-assets/capas/${heroCoverSlug}-${w}.webp ${w}w`,
                      )
                      .join(", ")}
                    sizes="(max-width: 767px) 100vw, 680px"
                  />
                  <img
                    src={`/detalhes-treino-assets/capas/${heroCoverSlug}-960.webp`}
                    alt={currentExercise.name}
                    onError={() => setHeroImageFailed(true)}
                    className="block aspect-[2/1] w-full bg-[#121513] object-cover object-center"
                  />
                </picture>
              ) : (
                <ExerciseMediaViewer
                  exerciseName={currentExercise.name}
                  muscleGroup={currentExercise.muscleGroup}
                  equipment={currentExercise.equipment}
                  media={
                    currentExercise.mediaUrl
                      ? [
                          {
                            id: `${currentExercise.id}_media`,
                            type: currentExercise.mediaType ?? "ANIMATION",
                            url: currentExercise.mediaUrl,
                          },
                        ]
                      : []
                  }
                />
              )}

              <button
                type="button"
                onClick={() => setShowInstructions(true)}
                className="absolute bottom-3 right-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-white/15 bg-[#0E1110]/85 px-4 text-[13px] font-bold text-[#F4F5F1] backdrop-blur-sm transition-colors hover:bg-[#1A1D1A]"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Instruções
              </button>
            </div>

            {/* 5. Indicadores prescritos (4 cards) */}
            <div className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-4">
              <div className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3">
                <p className="text-[11px] text-[#A5ABA5]">Prescrito</p>
                <p className="mt-1 text-[14px] font-extrabold tabular-nums text-[#F4F5F1]">
                  {currentExercise.prescribedSets} × {currentExercise.prescribedReps}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCustomRestInput(String(effectiveRestSeconds));
                  setShowRestConfig(true);
                }}
                className="min-h-[64px] rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3 text-left transition-colors hover:border-[#CCEC7D]/50"
              >
                <p className="text-[11px] text-[#A5ABA5]">
                  {activeManualRest !== undefined ? "Descanso · Manual" : "Descanso"}
                </p>
                <p className="mt-1 text-[14px] font-extrabold tabular-nums text-[#F4F5F1]">
                  {effectiveRestSeconds === 0 ? "Livre" : `${effectiveRestSeconds} s`}
                </p>
              </button>
              <div className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3">
                <p className="text-[11px] text-[#A5ABA5]">Meta carga</p>
                <p className="mt-1 text-[14px] font-extrabold tabular-nums text-[#CCEC7D]">
                  {currentExercise.prescribedTargetLoadKg !== null
                    ? fmtKgPt(currentExercise.prescribedTargetLoadKg)
                    : "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLoadHistory(true)}
                className="min-h-[64px] rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3 text-left transition-colors hover:border-[#CCEC7D]/50"
              >
                <p className="text-[11px] text-[#A5ABA5]">Última carga</p>
                <p className="mt-1 text-[14px] font-extrabold tabular-nums text-[#F4F5F1]">
                  {currentExercise.lastLoadKg !== null
                    ? fmtKgPt(currentExercise.lastLoadKg)
                    : "—"}
                </p>
              </button>
            </div>

            {currentExercise.trainingMethod &&
              currentExercise.trainingMethod !== "TRADITIONAL" && (
                <p className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3 text-[12px] text-[#F4F5F1]">
                  <strong className="text-[#CCEC7D]">
                    {getTrainingMethodDefinition(currentExercise.trainingMethod).labelPt}
                  </strong>{" "}
                  · {currentExercise.blockId ? `Bloco ${currentExercise.blockId} · ` : ""}
                  {stageInfo(
                    currentExercise.trainingMethod,
                    currentExercise.methodConfig,
                    Math.min(
                      currentExercise.sets.length,
                      Math.max(0, currentExercise.prescribedSets - 1),
                    ),
                  )?.stageLabel ??
                    `Série ${Math.min(
                      currentExercise.sets.length + 1,
                      currentExercise.prescribedSets,
                    )} de ${currentExercise.prescribedSets}`}
                </p>
              )}

            {currentExercise.trainerNotes && (
              <div className="rounded-[14px] border border-[#CCEC7D]/25 bg-[#1B2216] px-3.5 py-2.5 text-[12px] text-[#F4F5F1]">
                <span className="font-bold text-[#CCEC7D]">Nota do personal: </span>
                {currentExercise.trainerNotes}
              </div>
            )}

            {/* 6. Séries do exercício */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[18px] font-bold text-[#F4F5F1]">Séries</h3>
                <div className="flex items-center gap-3 text-[12px]">
                  <span className="tabular-nums text-[#A5ABA5]">
                    {currentExercise.sets.length}/{currentExercise.prescribedSets} concluídas
                  </span>
                  {currentExercise.sets.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        dispatchCommand({
                          type: "UNDO_LAST_SET",
                          clientMutationId: generateMutationId("undo"),
                          exerciseSessionId: currentExercise.id,
                        })
                      }
                      className="inline-flex min-h-[32px] items-center gap-1 font-semibold text-[#A5ABA5] hover:text-[#F4F5F1]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Desfazer
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-[#303730]/70 overflow-hidden rounded-[16px] border border-[#303730] bg-[#1A1D1A]">
                {Array.from(
                  { length: currentExercise.prescribedSets },
                  (_, idx) => idx + 1,
                ).map((setNum) => {
                  const logged = currentExercise.sets.find((s) => s.setNumber === setNum);
                  const isNext =
                    !logged &&
                    setNum === currentExercise.sets.length + 1 &&
                    currentExercise.status !== "PARTIAL" &&
                    currentExercise.status !== "SKIPPED";

                  return (
                    <div
                      key={setNum}
                      className="flex min-h-[52px] items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold tabular-nums ${
                            logged
                              ? "bg-emerald-400 text-[#0E1110]"
                              : isNext
                                ? "bg-[#CCEC7D] text-[#0E1110]"
                                : "bg-[#2C312C] text-[#A5ABA5]"
                          }`}
                        >
                          {logged ? <Check className="h-4 w-4" aria-hidden="true" /> : setNum}
                        </span>
                        <span className="truncate text-[14px] font-bold text-[#F4F5F1]">
                          {stageInfo(
                            currentExercise.trainingMethod,
                            currentExercise.methodConfig,
                            setNum - 1,
                          )?.stageLabel ?? `Série ${setNum}`}
                        </span>
                      </div>

                      {logged ? (
                        <div className="flex shrink-0 items-center gap-2.5">
                          <span className="text-[13px] font-semibold tabular-nums text-emerald-400">
                            {fmtKgPt(logged.loadKg)} × {logged.reps}
                          </span>
                          {!isTerminal && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSetNumber(logged.setNumber);
                                setLoadInput(String(logged.loadKg));
                                setLoadOrigin("prevSet");
                                setRepsInput(String(logged.reps));
                                setSetNotesInput(logged.notes ?? "");
                              }}
                              className="min-h-[36px] rounded-[8px] px-2 text-[12px] font-semibold text-[#CCEC7D] hover:bg-white/5"
                            >
                              Corrigir
                            </button>
                          )}
                        </div>
                      ) : (
                        <span
                          className={`shrink-0 text-[12px] font-semibold ${
                            isNext ? "text-[#CCEC7D]" : "text-[#A5ABA5]"
                          }`}
                        >
                          {isNext
                            ? "Pronta para registro"
                            : currentExercise.status === "PARTIAL" ||
                                currentExercise.status === "SKIPPED"
                              ? "Não realizada"
                              : "Aguardando"}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 7. Registro da série atual */}
            {((currentExercise.sets.length < currentExercise.prescribedSets &&
              currentExercise.status !== "PARTIAL" &&
              currentExercise.status !== "SKIPPED") ||
              editingSetNumber !== null) &&
              !isTerminal && (
                <div className="space-y-3 rounded-[18px] border border-[#303730] bg-[#1A1D1A] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[16px] font-bold text-[#F4F5F1]">
                      {editingSetNumber !== null
                        ? `Editar série ${editingSetNumber}`
                        : `Registrar série ${currentExercise.sets.length + 1}`}
                    </h3>
                    {editingSetNumber !== null ? (
                      <button
                        type="button"
                        onClick={() => setEditingSetNumber(null)}
                        className="text-[12px] font-semibold text-[#A5ABA5] hover:text-[#F4F5F1]"
                      >
                        Cancelar
                      </button>
                    ) : loadOrigin === "last" ? (
                      <span className="text-[11px] text-[#A5ABA5]">Sugestão da última sessão</span>
                    ) : loadOrigin === "target" ? (
                      <span className="text-[11px] text-[#A5ABA5]">Meta prescrita</span>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="input-load-kg"
                        className="mb-1.5 block text-[12px] text-[#A5ABA5]"
                      >
                        Carga (kg)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Reduzir 2,5 kg"
                          onClick={() =>
                            setLoadInput((v) =>
                              String(Math.max(0, Number((v || "0").replace(",", ".")) - 2.5)),
                            )
                          }
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-[#303730] bg-[#121513] text-[#F4F5F1]"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <input
                          id="input-load-kg"
                          type="text"
                          inputMode="decimal"
                          placeholder="0"
                          value={loadInput}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/[^0-9.,]/g, "");
                            setLoadInput(cleaned);
                            setLoadOrigin("prevSet");
                          }}
                          className="h-11 w-full min-w-0 rounded-[12px] border border-[#303730] bg-[#0E1110] px-2 text-center text-[18px] font-extrabold tabular-nums text-[#F4F5F1] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          aria-label="Aumentar 2,5 kg"
                          onClick={() =>
                            setLoadInput((v) =>
                              String(Number((v || "0").replace(",", ".")) + 2.5),
                            )
                          }
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-[#303730] bg-[#121513] text-[#F4F5F1]"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="input-reps"
                        className="mb-1.5 block text-[12px] text-[#A5ABA5]"
                      >
                        Repetições
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Reduzir 1 repetição"
                          onClick={() =>
                            setRepsInput((v) => String(Math.max(1, Number(v || 1) - 1)))
                          }
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-[#303730] bg-[#121513] text-[#F4F5F1]"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <input
                          id="input-reps"
                          type="text"
                          inputMode="numeric"
                          value={repsInput}
                          onChange={(e) =>
                            setRepsInput(e.target.value.replace(/[^0-9]/g, ""))
                          }
                          className="h-11 w-full min-w-0 rounded-[12px] border border-[#303730] bg-[#0E1110] px-2 text-center text-[18px] font-extrabold tabular-nums text-[#F4F5F1] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          aria-label="Aumentar 1 repetição"
                          onClick={() =>
                            setRepsInput((v) => String(Number(v || 0) + 1))
                          }
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-[#303730] bg-[#121513] text-[#F4F5F1]"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <input
                    type="text"
                    placeholder="Observação da série (opcional)"
                    value={setNotesInput}
                    onChange={(e) => setSetNotesInput(e.target.value)}
                    className="min-h-[44px] w-full rounded-[12px] border border-[#303730] bg-[#0E1110] px-3.5 text-[13px] text-[#F4F5F1] placeholder:text-[#A5ABA5]"
                  />

                  <button
                    type="button"
                    onClick={handleCompleteSet}
                    disabled={state.machineState === "PAUSED"}
                    className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#CCEC7D] px-4 text-[15px] font-extrabold text-[#0E1110] transition-opacity disabled:opacity-50"
                  >
                    <Check className="h-5 w-5" aria-hidden="true" />
                    {editingSetNumber !== null
                      ? `Salvar série ${editingSetNumber}`
                      : "Concluir série"}
                  </button>
                </div>
              )}

            {/* 9. Ação contextual Finalizar exercício e avançar (idempotente).
                Só aparece na última série do exercício: antes disso o fluxo normal é concluir a série. */}
            {!isTerminal &&
              currentExercise.status !== "PARTIAL" &&
              currentExercise.status !== "SKIPPED" &&
              state.exercises.length > 1 &&
              currentExercise.sets.length >= Math.max(0, currentExercise.prescribedSets - 1) && (
                <button
                  type="button"
                  onClick={() => {
                    if (currentExercise.sets.length >= currentExercise.prescribedSets) {
                      void dispatchCommand({
                        type: "NEXT_EXERCISE",
                        clientMutationId: generateMutationId("next"),
                        fromExerciseSessionId: currentExercise.id,
                      });
                    } else {
                      setConfirmEarlyFinishExId(currentExercise.id);
                    }
                  }}
                  className="flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-[14px] border border-[#303730] bg-[#1A1D1A] px-4 text-[13px] font-bold text-[#F4F5F1] hover:border-[#CCEC7D]/50"
                >
                  Finalizar exercício e avançar
                  <ChevronRight className="h-4 w-4 text-[#CCEC7D]" aria-hidden="true" />
                </button>
              )}

            {/* Bloco híbrido aeróbico / corrida */}
            {state.hybridCardio?.enabled && (
              <div className="flex items-center justify-between gap-3 rounded-[14px] border border-[#CCEC7D]/25 bg-[#191D11] p-3">
                <div className="flex items-start gap-2.5 text-xs">
                  <Footprints className="mt-0.5 h-4 w-4 shrink-0 text-[#CCEC7D]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#F4F5F1]">
                      Treino Híbrido (
                      {state.hybridCardio.mode === "TREADMILL"
                        ? "Esteira"
                        : state.hybridCardio.mode === "WALKING"
                          ? "Caminhada"
                          : "Corrida"}
                      )
                    </p>
                    <p className="mt-0.5 text-[#A5ABA5]">
                      {state.hybridCardio.targetKm ? `${state.hybridCardio.targetKm} km` : ""}
                      {state.hybridCardio.targetDurationMin
                        ? ` · ${state.hybridCardio.targetDurationMin} min`
                        : ""}
                    </p>
                  </div>
                </div>
                <Link
                  href="/app/corrida"
                  className="shrink-0 rounded-xl bg-[#CCEC7D] px-3 py-2 text-xs font-bold text-[#0E1110]"
                >
                  Running Mode
                </Link>
              </div>
            )}

            {/* 8. Área de suporte: Aparelho ocupado ou indisponível? */}
            {!isTerminal &&
              currentExercise.status !== "COMPLETED" &&
              currentExercise.status !== "PARTIAL" &&
              currentExercise.status !== "SKIPPED" && (
                <div className="space-y-2.5 rounded-[18px] border border-[#303730] bg-[#1A1D1A] p-3.5">
                  <p className="text-[14px] font-bold text-[#F4F5F1]">
                    Aparelho ocupado ou indisponível?
                  </p>
                  <div className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-2">
                    <button
                      type="button"
                      className="min-h-[44px] rounded-full border border-[#303730] bg-[#121513] px-3 text-[12px] font-semibold text-[#F4F5F1] hover:border-[#495249]"
                      onClick={async () => {
                        try {
                          const response = await fetch("/api/student/whatsapp-context", {
                            cache: "no-store",
                          });
                          if (!response.ok) throw new Error();
                          const { trainer } = await response.json();
                          if (!trainer?.phoneDigits) {
                            setError("Nenhum contato autorizado pelo personal.");
                            return;
                          }
                          window.location.assign(
                            "https://wa.me/" +
                              trainer.phoneDigits +
                              "?text=" +
                              encodeURIComponent(
                                `Olá! O aparelho de ${currentExercise.name} está ocupado. Qual substituição você recomenda?`,
                              ),
                          );
                        } catch {
                          setError("Não foi possível consultar o contato. Confira sua conexão.");
                        }
                      }}
                    >
                      Orientação pelo WhatsApp
                    </button>

                    {state.exercises.length > 1 &&
                      currentExercise.allowReorder !== false &&
                      !currentExercise.blockOrderLocked && (
                        <button
                          type="button"
                          onClick={() =>
                            dispatchCommand({
                              type: "DEFER_BUSY_EXERCISE",
                              clientMutationId: generateMutationId("defer"),
                              exerciseSessionId: currentExercise.id,
                            })
                          }
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#303730] bg-[#121513] px-3 text-[12px] font-semibold text-[#F4F5F1] hover:border-[#CCEC7D]/45"
                        >
                          <Clock className="h-3.5 w-3.5 text-[#CCEC7D]" aria-hidden="true" />
                          Adiar para depois
                        </button>
                      )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      dispatchCommand({
                        type: "SKIP_EXERCISE",
                        clientMutationId: generateMutationId("unavail"),
                        exerciseSessionId: currentExercise.id,
                        reason: "Equipamento indisponível",
                      })
                    }
                    className="min-h-[44px] w-full rounded-full border border-amber-500/35 bg-[#2A2012] px-3 text-[13px] font-bold text-amber-300"
                  >
                    Equipamento indisponível
                  </button>

                  {currentExercise.sets.length === 0 &&
                    (currentExercise.prescribedAlternatives?.length ?? 0) > 0 && (
                      <div className="border-t border-[#303730] pt-2.5">
                        <p className="mb-1.5 text-[11px] text-[#A5ABA5]">
                          Alternativas autorizadas pelo personal:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {currentExercise.prescribedAlternatives?.map((alt) => (
                            <button
                              key={alt.exerciseId}
                              type="button"
                              onClick={() =>
                                dispatchCommand({
                                  type: "SUBSTITUTE_WITH_ALTERNATIVE",
                                  clientMutationId: generateMutationId("sub"),
                                  exerciseSessionId: currentExercise.id,
                                  alternativeExerciseId: alt.exerciseId,
                                  reason: "Equipamento ocupado — alternativa prescrita.",
                                })
                              }
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#CCEC7D]/35 bg-[#CCEC7D]/10 px-3 text-xs font-semibold text-[#CCEC7D]"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                              Trocar por {alt.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              )}

            {/* Rodapé: Pular exercício | Encerrar treino */}
            {!isTerminal && (
              <div className="grid grid-cols-2 gap-2.5 pb-4 pt-1">
                {currentExercise.status !== "COMPLETED" &&
                currentExercise.status !== "PARTIAL" &&
                currentExercise.status !== "SKIPPED" ? (
                  <button
                    type="button"
                    onClick={() => setConfirmSkipExerciseId(currentExercise.id)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#303730] bg-[#1A1D1A] px-3 text-[13px] font-semibold text-[#F4F5F1]"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    Pular exercício
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setConfirmFinishModal(true)}
                  className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-bold ${
                    currentExercise.status === "COMPLETED" ||
                    currentExercise.status === "PARTIAL" ||
                    currentExercise.status === "SKIPPED"
                      ? "col-span-2 bg-[#CCEC7D] text-[#0E1110]"
                      : "border border-[#303730] bg-[#1A1D1A] text-[#F4F5F1]"
                  }`}
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  {hasPendingOrSkipped ? "Encerrar treino" : "Finalizar treino"}
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal: Instruções reais + vídeo/capa oficial do mascote */}
      {showInstructions && currentExercise && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
          onClick={() => setShowInstructions(false)}
        >
          <div
            className="safe-bottom flex max-h-[88dvh] w-full max-w-[500px] flex-col rounded-t-[24px] border border-[#303730] bg-[#141715] sm:rounded-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between gap-2 border-b border-[#303730] px-5 py-4">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#CCEC7D]">
                  Instruções de execução
                </p>
                <h3 className="mt-0.5 text-[18px] font-bold leading-snug text-[#F4F5F1]">
                  {currentExercise.name}
                </h3>
                <p className="text-[12px] text-[#A5ABA5]">
                  {currentExercise.muscleGroup} · {currentExercise.equipment}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar instruções"
                onClick={() => setShowInstructions(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1A1D1A] text-[#F4F5F1] hover:bg-[#252A25]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto px-5 py-4">
              <ExerciseMediaViewer
                compact
                autoPlayVideo
                exerciseName={currentExercise.name}
                muscleGroup={currentExercise.muscleGroup}
                equipment={currentExercise.equipment}
                posterUrl={
                  heroCoverSlug
                    ? `/detalhes-treino-assets/capas/${heroCoverSlug}-960.webp`
                    : null
                }
                fallbackCoverUrl={
                  heroCoverSlug
                    ? `/detalhes-treino-assets/capas/${heroCoverSlug}-960.webp`
                    : null
                }
                media={
                  currentExercise.mediaUrl
                    ? [
                        {
                          id: `${currentExercise.id}_modal_media`,
                          type: currentExercise.mediaType ?? "ANIMATION",
                          url: currentExercise.mediaUrl,
                        },
                      ]
                    : []
                }
              />

              {currentExercise.instructions.length > 0 ? (
                <ol className="space-y-2.5">
                  {currentExercise.instructions.map((step, i) => {
                    const parsed = formatInstructionStep(step);
                    return (
                      <li
                        key={i}
                        className="flex items-start gap-3 rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3 text-[13px] leading-relaxed text-[#E4E7E4]"
                      >
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#CCEC7D] text-[11px] font-extrabold tabular-nums text-[#0E1110]">
                          {i + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          {parsed.label && (
                            <p className="text-[12px] font-bold text-[#CCEC7D]">
                              {parsed.label}
                            </p>
                          )}
                          <p className={parsed.label ? "mt-0.5" : ""}>{parsed.body}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3.5 text-[13px] text-[#A5ABA5]">
                  Siga as orientações prescritas pelo seu personal trainer e execute o movimento com controle.
                </p>
              )}
            </div>

            <div className="shrink-0 border-t border-[#303730] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                className="min-h-[48px] w-full rounded-[14px] bg-[#CCEC7D] text-[14px] font-extrabold text-[#0E1110]"
              >
                Voltar para a série
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Configurar descanso manual / prescrito para o exercício */}
      {showRestConfig && currentExercise && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Configurar descanso entre séries"
          onClick={() => setShowRestConfig(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] space-y-4 rounded-t-[24px] border border-[#303730] bg-[#141715] p-5 pb-[calc(24px+env(safe-area-inset-bottom))] sm:rounded-[24px]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#CCEC7D]">
                  Descanso entre séries
                </p>
                <h3 className="mt-0.5 truncate text-base font-extrabold text-[#F4F5F1]">
                  {currentExercise.name}
                </h3>
                <p className="mt-0.5 text-xs text-[#A5ABA5]">
                  Prescrito pelo personal: {currentExercise.prescribedRestSeconds} s
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRestConfig(false)}
                aria-label="Fechar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#303730] bg-[#1A1D1A] text-[#F4F5F1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[0, 30, 45, 60, 90, 120, 180].map((sec) => {
                const selected = effectiveRestSeconds === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      setExerciseManualRest(
                        currentExercise.id,
                        sec === currentExercise.prescribedRestSeconds ? null : sec,
                      );
                      setShowRestConfig(false);
                    }}
                    className={`min-h-[42px] rounded-full border text-xs font-bold tabular-nums transition-colors ${
                      selected
                        ? "border-[#CCEC7D] bg-[#CCEC7D] text-[#0E1110]"
                        : "border-[#303730] bg-[#1A1D1A] text-[#F4F5F1] hover:border-[#CCEC7D]/50"
                    }`}
                  >
                    {sec === 0 ? "Livre" : formatShortRestDuration(sec)}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                placeholder="Segundos (ex.: 75)"
                value={customRestInput}
                onChange={(e) => setCustomRestInput(e.target.value.replace(/[^0-9]/g, ""))}
                className="min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-[#303730] bg-[#0E1110] px-3 text-sm tabular-nums text-[#F4F5F1]"
              />
              <button
                type="button"
                onClick={() => {
                  const val = Math.max(0, Math.min(600, Number(customRestInput || "0")));
                  setExerciseManualRest(
                    currentExercise.id,
                    val === currentExercise.prescribedRestSeconds ? null : val,
                  );
                  setShowRestConfig(false);
                }}
                className="min-h-[44px] shrink-0 rounded-full bg-[#CCEC7D] px-5 text-xs font-bold text-[#0E1110]"
              >
                Aplicar
              </button>
            </div>

            {activeManualRest !== undefined && (
              <button
                type="button"
                onClick={() => {
                  setExerciseManualRest(currentExercise.id, null);
                  setShowRestConfig(false);
                }}
                className="min-h-[40px] w-full rounded-full border border-[#303730] text-xs font-semibold text-[#A5ABA5] hover:text-[#F4F5F1]"
              >
                Voltar ao tempo do personal ({currentExercise.prescribedRestSeconds} s)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Modal: Histórico rápido de cargas do exercício */}
      {currentExercise && (
        <ExerciseLoadHistoryModal
          open={showLoadHistory}
          onClose={() => setShowLoadHistory(false)}
          exerciseId={currentExercise.exerciseId}
          exerciseName={currentExercise.name}
          equipment={currentExercise.equipment}
        />
      )}

      {/* Modal: Confirmação de finalização antecipada de exercício */}
      {earlyFinishTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
          onClick={() => setConfirmEarlyFinishExId(null)}
        >
          <div
            className="safe-bottom w-full max-w-[440px] rounded-t-[24px] border border-[#303730] bg-[#141715] p-5 sm:rounded-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
              <div>
                <h3 className="text-[16px] font-bold text-[#F4F5F1]">
                  Finalizar exercício com séries pendentes?
                </h3>
                <p className="mt-1 text-[13px] leading-relaxed text-[#A5ABA5]">
                  Você registrou{" "}
                  <strong className="text-[#F4F5F1]">
                    {earlyFinishTarget.sets.length}
                  </strong>{" "}
                  série(s) em{" "}
                  <strong className="text-[#F4F5F1]">{earlyFinishTarget.name}</strong>.{" "}
                  <strong className="text-amber-300">
                    {Math.max(0, earlyFinishTarget.prescribedSets - earlyFinishTarget.sets.length)}
                  </strong>{" "}
                  série(s) ficarão marcadas como não realizadas (nenhuma carga será inventada).
                </p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmEarlyFinishExId(null)}
                className="min-h-[46px] rounded-[14px] border border-[#303730] bg-[#1A1D1A] text-[13px] font-semibold text-[#F4F5F1]"
              >
                Continuar séries
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = earlyFinishTarget.id;
                  setConfirmEarlyFinishExId(null);
                  void dispatchCommand({
                    type: "FINISH_EXERCISE_EARLY",
                    clientMutationId: generateMutationId("early"),
                    exerciseSessionId: targetId,
                  });
                }}
                className="min-h-[46px] rounded-[14px] bg-[#CCEC7D] text-[13px] font-bold text-[#0E1110]"
              >
                Finalizar e avançar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirmação para pular exercício */}
      {confirmSkipExerciseId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
          onClick={() => setConfirmSkipExerciseId(null)}
        >
          <div
            className="safe-bottom w-full max-w-[440px] rounded-t-[24px] border border-[#303730] bg-[#141715] p-5 sm:rounded-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
              <div>
                <h3 className="text-[16px] font-bold text-[#F4F5F1]">
                  Confirmar pular exercício?
                </h3>
                <p className="mt-1 text-[13px] text-[#A5ABA5]">
                  Ele será registrado como pulado no histórico real — nunca como realizado.
                </p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSkipExerciseId(null)}
                className="min-h-[46px] rounded-[14px] border border-[#303730] bg-[#1A1D1A] text-[13px] font-semibold text-[#F4F5F1]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = confirmSkipExerciseId;
                  setConfirmSkipExerciseId(null);
                  void dispatchCommand({
                    type: "SKIP_EXERCISE",
                    clientMutationId: generateMutationId("skip"),
                    exerciseSessionId: targetId,
                    reason: "Pulado pelo aluno",
                  });
                }}
                className="min-h-[46px] rounded-[14px] bg-red-500/85 text-[13px] font-bold text-white"
              >
                Confirmar pulo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirmação para encerrar treino com resumo real */}
      {confirmFinishModal && state && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
          onClick={() => setConfirmFinishModal(false)}
        >
          <div
            className="safe-bottom w-full max-w-[440px] rounded-t-[24px] border border-[#303730] bg-[#141715] p-5 sm:rounded-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[17px] font-bold text-[#F4F5F1]">
              {hasPendingOrSkipped
                ? "Encerrar treino parcialmente?"
                : "Finalizar treino completo?"}
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3 text-[12px] tabular-nums">
              <div>
                <p className="text-[#A5ABA5]">Séries registradas</p>
                <p className="font-bold text-[#CCEC7D]">
                  {totalDoneSets}/{totalPrescribedSets}
                </p>
              </div>
              <div>
                <p className="text-[#A5ABA5]">Concluídos</p>
                <p className="font-bold text-emerald-400">{sessionCounts.completed}</p>
              </div>
              <div>
                <p className="text-[#A5ABA5]">Parciais</p>
                <p className="font-bold text-amber-300">{sessionCounts.partial}</p>
              </div>
              <div>
                <p className="text-[#A5ABA5]">Pulados / pend.</p>
                <p className="font-bold text-[#F4F5F1]">
                  {sessionCounts.skipped} / {sessionCounts.pending + sessionCounts.deferred}
                </p>
              </div>
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-[#A5ABA5]">
              {hasPendingOrSkipped
                ? "Séries pendentes nunca serão marcadas como realizadas."
                : "Todas as séries e exercícios foram concluídos."}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmFinishModal(false)}
                className="min-h-[46px] rounded-[14px] border border-[#303730] bg-[#1A1D1A] text-[13px] font-semibold text-[#F4F5F1]"
              >
                Continuar treino
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmFinishModal(false);
                  void dispatchCommand(
                    {
                      type: "FINISH_WORKOUT",
                      clientMutationId: generateMutationId("fin"),
                      mode: hasPendingOrSkipped ? "PARTIAL" : "AUTO",
                    },
                    { redirectOnFinish: true },
                  );
                }}
                className="min-h-[46px] rounded-[14px] bg-[#CCEC7D] text-[13px] font-bold text-[#0E1110]"
              >
                Confirmar e encerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </StudentShell>
  );
}
