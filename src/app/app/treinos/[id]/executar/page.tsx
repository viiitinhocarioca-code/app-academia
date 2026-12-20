"use client";

import {getTrainingMethodDefinition,stageInfo} from "@/modules/biomechanics/training-methods";
import React, { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  CloudOff,
  Flag,
  Footprints,
  Info,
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
import { Badge, Button, Card, ProgressBar } from "@/components/ui/primitives";
import { ExerciseMediaViewer } from "@/components/workout/ExerciseMediaViewer";
import { RestTimer } from "@/components/workout/RestTimer";
import type {
  ExecutionCommand,
  ExecutionMachineState,
  WorkoutExecutionState,
} from "@/modules/execution/contracts";
import { reconcileExecutionClock } from "@/modules/execution/engine";
import {
  createOfflineExecutionStore,
  generateMutationId,
} from "@/modules/execution/offline-store";

const MACHINE_STATE_LABELS: Record<
  ExecutionMachineState,
  { label: string; tone: "neutral" | "accent" | "success" | "warning" }
> = {
  NOT_STARTED: { label: "Não iniciado", tone: "neutral" },
  SET_IN_PROGRESS: { label: "Série em execução", tone: "accent" },
  RESTING: { label: "Descanso ativo", tone: "accent" },
  EXERCISE_COMPLETED: { label: "Exercício concluído", tone: "success" },
  PAUSED: { label: "Treino pausado", tone: "warning" },
  COMPLETED: { label: "Treino concluído", tone: "success" },
  PARTIALLY_COMPLETED: { label: "Encerrado parcialmente", tone: "warning" },
};

function parseSuggestedReps(repsRange: string): number {
  const match = repsRange.match(/\d+/);
  return match ? Number(match[0]) : 10;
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
  const [isOnline, setIsOnline] = useState(true);

  const [loadInput, setLoadInput] = useState<string>("20");
  const [repsInput, setRepsInput] = useState<string>("10");
  const [setNotesInput, setSetNotesInput] = useState<string>("");
  const [editingSetNumber, setEditingSetNumber] = useState<number | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);
  const [confirmSkipExerciseId, setConfirmSkipExerciseId] = useState<string | null>(null);
  const [confirmFinishModal, setConfirmFinishModal] = useState(false);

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
    } finally {
      syncInFlightRef.current = false;
    }
  }, []);

  const syncInputsFromExercise = useCallback((execState: WorkoutExecutionState) => {
    const ex = execState.exercises[execState.currentExerciseIndex];
    if (!ex) return;
    const lastSet = ex.sets[ex.sets.length - 1];
    const defaultLoad =
      lastSet?.loadKg ?? ex.prescribedTargetLoadKg ?? ex.lastLoadKg ?? "";
    const defaultReps = lastSet?.reps ?? parseSuggestedReps(ex.prescribedReps);
    setLoadInput(String(defaultLoad));
    setRepsInput(String(defaultReps));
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
      // Primeiro tenta carregar como sessionId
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

      // Se não existir como sessionId (404), tenta tratar [id] como dayId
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
          if (res.reason) setError(res.reason);
          return;
        }

        setState(res.state);
        if(command.type==="COMPLETE_SET" && state.exercises[state.currentExerciseIndex]?.trainingMethod==="DROP_SET") setLoadInput("");
        setPendingSyncCount(res.pendingCount);

        if (
          command.type === "NEXT_EXERCISE" ||
          command.type === "SUBSTITUTE_WITH_ALTERNATIVE" ||
          command.type === "DEFER_BUSY_EXERCISE" ||
          state.currentExerciseIndex!==res.state.currentExerciseIndex ||
          command.type === "SELECT_EXERCISE" ||
          command.type === "SKIP_EXERCISE"
        ) {
          syncInputsFromExercise(res.state);
        }

        if (typeof navigator === "undefined" || navigator.onLine) {
          await syncWithServer(res.state.sessionId);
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

  const hasPendingOrSkipped = state
    ? state.exercises.some((ex) => ex.status !== "COMPLETED")
    : false;

  const handleCompleteSet = () => {
    if (!state || !currentExercise) return;
    const loadKg = Number(loadInput.replace(",", "."));
    const reps = Number(repsInput);

    if (!loadInput.trim() || !Number.isFinite(loadKg) || loadKg < 0) {
      setError("Informe uma carga válida em kg (>= 0).");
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
        notes: setNotesInput || null,
      });
      setEditingSetNumber(null);
      setSetNotesInput("");
      return;
    }

    void dispatchCommand({
      type: "COMPLETE_SET",
      clientMutationId: generateMutationId("set"),
      exerciseSessionId: currentExercise.id,
      reps,
      loadKg,
      notes: setNotesInput || null,
    });
    setSetNotesInput("");
  };

  const stateBadge = state ? MACHINE_STATE_LABELS[state.machineState] : null;

  return (
    <StudentShell
      hideBottomNav
      header={
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/app/treinos"
              aria-label="Voltar para fichas"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#171717] text-[#F5F5F5]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <p className="truncate text-xs text-[#A1A1AA]">
                {state ? state.dayLabel : "Execução de Treino"}
              </p>
              <h1 className="truncate text-sm font-bold text-[#F5F5F5]">
                {state ? `${state.planName} (v${state.planVersion})` : "Carregando..."}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              title={isOnline ? "Conectado" : "Modo offline"}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                isOnline && pendingSyncCount === 0
                  ? "bg-emerald-400/10 text-emerald-300"
                  : "bg-amber-400/15 text-amber-300"
              }`}
            >
              {isOnline ? (
                <Cloud className="h-3.5 w-3.5" />
              ) : (
                <CloudOff className="h-3.5 w-3.5" />
              )}
              {pendingSyncCount > 0
                ? `${pendingSyncCount} pend.`
                : isOnline
                  ? "Sinc."
                  : "Offline"}
            </span>

            {state &&
              state.machineState !== "COMPLETED" &&
              state.machineState !== "PARTIALLY_COMPLETED" && (
                <Button
                  variant="secondary"
                  className="min-h-[38px] px-3 text-xs"
                  onClick={() =>
                    dispatchCommand({
                      type:
                        state.machineState === "PAUSED"
                          ? "RESUME_WORKOUT"
                          : "PAUSE_WORKOUT",
                      clientMutationId: generateMutationId("pause"),
                    })
                  }
                >
                  {state.machineState === "PAUSED" ? (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      Retomar
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      Pausar
                    </>
                  )}
                </Button>
              )}
          </div>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={bootstrapSession} />
      ) : loading ? (
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-[18px] bg-[#171717]" />
          <div className="h-64 animate-pulse rounded-[18px] bg-[#171717]" />
        </div>
      ) : !state || !currentExercise ? (
        <Card>
          <p className="text-sm text-red-400">
            {error ?? "Nenhum exercício encontrado nesta sessão."}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Barra de progresso geral */}
          <Card padding="sm">
            <div className="flex items-center justify-between gap-2">
              {stateBadge && <Badge tone={stateBadge.tone}>{stateBadge.label}</Badge>}
              <span className="tabular-nums text-xs text-[#A1A1AA]">
                {totalDoneSets}/{totalPrescribedSets} séries totais
              </span>
            </div>
            <ProgressBar
              value={totalDoneSets}
              max={Math.max(1, totalPrescribedSets)}
              className="mt-2.5"
            />
            {/* Seletor rápido de exercícios */}
            <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
              {state.exercises.map((ex, idx) => {
                const isSelected = idx === state.currentExerciseIndex;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() =>
                      dispatchCommand({
                        type: "SELECT_EXERCISE",
                        clientMutationId: generateMutationId("sel"),
                        exerciseIndex: idx,
                      })
                    }
                    className={`shrink-0 rounded-[10px] border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      isSelected
                        ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                        : ex.status === "COMPLETED"
                          ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                          : ex.status === "SKIPPED"
                            ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                            : "border-white/10 bg-[#242424] text-[#A1A1AA]"
                    }`}
                  >
                    {idx + 1}. {ex.name.split(" ")[0]}
                  </button>
                );
              })}
            </div>
          </Card>

          {error && (
            <div className="rounded-[14px] border border-red-400/30 bg-red-400/10 px-4 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          {/* Sessão já encerrada */}
          {(state.machineState === "COMPLETED" ||
            state.machineState === "PARTIALLY_COMPLETED") && (
            <Card padding="lg" className="border-[#CDFA48]/40 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#CDFA48]" />
              <h2 className="mt-2 text-lg font-bold text-[#F5F5F5]">
                Sessão encerrada
              </h2>
              <p className="mt-1 text-sm text-[#A1A1AA]">
                Confira o resumo completo e envie seu feedback para o personal.
              </p>
              <Link
                href={`/app/treinos/${state.sessionId}/resumo`}
                className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-[14px] bg-[#CDFA48] px-4 text-sm font-semibold text-[#090909]"
              >
                Abrir resumo do treino
              </Link>
            </Card>
          )}

          {/* Cronômetro circular ativo no descanso */}
          {state.machineState === "RESTING" && state.rest && (
            <RestTimer
              rest={state.rest}
              nextLabel={
                currentExercise.sets.length < currentExercise.prescribedSets
                  ? `${currentExercise.name} · Série ${currentExercise.sets.length + 1} de ${currentExercise.prescribedSets}`
                  : "Avançar para o próximo exercício"
              }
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
              onSkip={() =>
                dispatchCommand({
                  type: "SKIP_REST",
                  clientMutationId: generateMutationId("rskip"),
                })
              }
              onElapsed={() =>
                dispatchCommand({
                  type: "FINISH_REST_ELAPSED",
                  clientMutationId: generateMutationId("relap"),
                })
              }
            />
          )}

          {/* Card principal do exercício atual */}
          <Card className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#CDFA48]">
                  Exercício {state.currentExerciseIndex + 1} de{" "}
                  {state.exercises.length} · {currentExercise.muscleGroup}
                </p>
                <h2 className="mt-0.5 text-xl font-bold text-[#F5F5F5]">
                  {currentExercise.name}
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Equipamento: {currentExercise.equipment}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInstructions(true)}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[12px] border border-white/10 bg-[#242424] px-3 text-xs font-medium text-[#F5F5F5] hover:bg-[#2c2c2c]"
              >
                <Info className="h-4 w-4 text-[#CDFA48]" />
                Instruções
              </button>
            </div>

            {/* Demonstração visual autorizada (ou fallback neutro seguro) */}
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

            {/* Prescrição e última carga */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-[12px] bg-[#242424] p-2.5">
                <p className="text-[11px] text-[#A1A1AA]">Prescrito</p>
                <p className="mt-0.5 tabular-nums text-sm font-semibold text-[#F5F5F5]">
                  {currentExercise.prescribedSets}×{currentExercise.prescribedReps}
                </p>
              </div>
              <div className="rounded-[12px] bg-[#242424] p-2.5">
                <p className="text-[11px] text-[#A1A1AA]">Descanso</p>
                <p className="mt-0.5 tabular-nums text-sm font-semibold text-[#F5F5F5]">
                  {currentExercise.prescribedRestSeconds}s
                </p>
              </div>
              <div className="rounded-[12px] bg-[#242424] p-2.5">
                <p className="text-[11px] text-[#A1A1AA]">Meta carga</p>
                <p className="mt-0.5 tabular-nums text-sm font-semibold text-[#CDFA48]">
                  {currentExercise.prescribedTargetLoadKg !== null
                    ? `${currentExercise.prescribedTargetLoadKg} kg`
                    : "Livre"}
                </p>
              </div>
              <div className="rounded-[12px] bg-[#242424] p-2.5">
                <p className="text-[11px] text-[#A1A1AA]">Última carga</p>
                <p className="mt-0.5 tabular-nums text-sm font-semibold text-[#F5F5F5]">
                  {currentExercise.lastLoadKg !== null
                    ? `${currentExercise.lastLoadKg} kg`
                    : "1ª vez"}
                </p>
              </div>
            </div>

            {currentExercise.trainingMethod && currentExercise.trainingMethod!=="TRADITIONAL" && <p className="rounded-xl bg-white/5 p-3 text-sm">
              {getTrainingMethodDefinition(currentExercise.trainingMethod).labelPt} · {currentExercise.blockId && "Bloco "+currentExercise.blockId+" · "}
              {stageInfo(currentExercise.trainingMethod,currentExercise.methodConfig,Math.min(currentExercise.sets.length,currentExercise.prescribedSets-1))?.stageLabel ?? "Série "+Math.min(currentExercise.sets.length+1,currentExercise.prescribedSets)+" de "+currentExercise.prescribedSets}
              {currentExercise.blockId && <span className="block">{state.exercises.filter(e=>e.blockId===currentExercise.blockId).map(e=>e.name).join(" → ")}</span>}
            </p>}
            {currentExercise.trainerNotes && (
              <div className="rounded-[12px] border border-[#CDFA48]/20 bg-[#CDFA48]/5 px-3 py-2 text-xs text-[#F5F5F5]">
                <span className="font-semibold text-[#CDFA48]">Nota do personal: </span>
                {currentExercise.trainerNotes}
              </div>
            )}

            {/* Checklist individual das séries */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#F5F5F5]">
                  Séries ({currentExercise.sets.length}/{currentExercise.prescribedSets})
                </p>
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
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Desfazer última
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {Array.from(
                  { length: currentExercise.prescribedSets },
                  (_, idx) => idx + 1,
                ).map((setNum) => {
                  const logged = currentExercise.sets.find(
                    (s) => s.setNumber === setNum,
                  );
                  const isNext = setNum === currentExercise.sets.length + 1;
                  return (
                    <div
                      key={setNum}
                      className={`flex items-center justify-between rounded-[12px] border px-3 py-2.5 ${
                        logged
                          ? "border-emerald-400/25 bg-emerald-400/10"
                          : isNext
                            ? "border-[#CDFA48]/40 bg-[#242424]"
                            : "border-white/[0.06] bg-[#171717]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                            logged
                              ? "bg-emerald-400 text-[#090909]"
                              : isNext
                                ? "bg-[#CDFA48] text-[#090909]"
                                : "bg-[#242424] text-[#A1A1AA]"
                          }`}
                        >
                          {logged ? <Check className="h-3.5 w-3.5" /> : setNum}
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-[#F5F5F5]">
                            {stageInfo(currentExercise.trainingMethod,currentExercise.methodConfig,setNum-1)?.stageLabel ?? "Série "+setNum}
                          </p>
                          <p className="tabular-nums text-[11px] text-[#A1A1AA]">
                            {logged
                              ? `${logged.loadKg} kg × ${logged.reps} reps`
                              : isNext
                                ? "Pronta para registro"
                                : "Aguardando"}
                          </p>
                        </div>
                      </div>

                      {logged && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSetNumber(logged.setNumber);
                            setLoadInput(String(logged.loadKg));
                            setRepsInput(String(logged.reps));
                            setSetNotesInput(logged.notes ?? "");
                          }}
                          className="min-h-[34px] rounded-[8px] px-2.5 text-xs font-medium text-[#CDFA48] hover:bg-white/5"
                        >
                          Corrigir
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Registro de carga/reps + botão Concluir série */}
            {(currentExercise.sets.length < currentExercise.prescribedSets ||
              editingSetNumber !== null) &&
              state.machineState !== "COMPLETED" &&
              state.machineState !== "PARTIALLY_COMPLETED" && (
                <div className="space-y-3 rounded-[16px] border border-white/[0.08] bg-[#242424] p-3.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#F5F5F5]">
                      {editingSetNumber !== null
                        ? `Editando Série ${editingSetNumber}`
                        : `Registrar Série ${currentExercise.sets.length + 1}`}
                    </p>
                    {editingSetNumber !== null && (
                      <button
                        type="button"
                        onClick={() => setEditingSetNumber(null)}
                        className="text-xs text-[#A1A1AA] hover:text-[#F5F5F5]"
                      >
                        Cancelar edição
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="input-load-kg"
                        className="mb-1 block text-xs text-[#A1A1AA]"
                      >
                        Carga (kg)
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Reduzir 2.5 kg"
                          onClick={() =>
                            setLoadInput((v) =>
                              String(Math.max(0, Number(v || 0) - 2.5)),
                            )
                          }
                          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#171717] text-[#F5F5F5]"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <input
                          id="input-load-kg"
                          type="number"
                          inputMode="decimal"
                          step="0.5"
                          min="0"
                          value={loadInput}
                          onChange={(e) => setLoadInput(e.target.value)}
                          className="h-11 w-full rounded-[10px] border border-white/10 bg-[#171717] px-2 text-center tabular-nums text-base font-bold text-[#F5F5F5]"
                        />
                        <button
                          type="button"
                          aria-label="Aumentar 2.5 kg"
                          onClick={() =>
                            setLoadInput((v) => String(Number(v || 0) + 2.5))
                          }
                          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#171717] text-[#F5F5F5]"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="input-reps"
                        className="mb-1 block text-xs text-[#A1A1AA]"
                      >
                        Repetições
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Reduzir 1 repetição"
                          onClick={() =>
                            setRepsInput((v) =>
                              String(Math.max(1, Number(v || 1) - 1)),
                            )
                          }
                          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#171717] text-[#F5F5F5]"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <input
                          id="input-reps"
                          type="number"
                          inputMode="numeric"
                          min="1"
                          value={repsInput}
                          onChange={(e) => setRepsInput(e.target.value)}
                          className="h-11 w-full rounded-[10px] border border-white/10 bg-[#171717] px-2 text-center tabular-nums text-base font-bold text-[#F5F5F5]"
                        />
                        <button
                          type="button"
                          aria-label="Aumentar 1 repetição"
                          onClick={() =>
                            setRepsInput((v) => String(Number(v || 0) + 1))
                          }
                          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#171717] text-[#F5F5F5]"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <input
                    type="text"
                    placeholder="Observação opcional da série (ex: falha concêntrica)"
                    value={setNotesInput}
                    onChange={(e) => setSetNotesInput(e.target.value)}
                    className="min-h-[42px] w-full rounded-[10px] border border-white/10 bg-[#171717] px-3 text-xs text-[#F5F5F5] placeholder:text-[#A1A1AA]"
                  />

                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    onClick={handleCompleteSet}
                    disabled={state.machineState === "PAUSED"}
                  >
                    <Check className="h-5 w-5" />
                    {editingSetNumber !== null
                      ? `Salvar Série ${editingSetNumber}`
                      : "Concluir série"}
                  </Button>
                </div>
              )}

            {/* Ações de transição do exercício */}
            {currentExercise.sets.length >= currentExercise.prescribedSets &&
              state.currentExerciseIndex < state.exercises.length - 1 && (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  onClick={() =>
                    dispatchCommand({
                      type: "NEXT_EXERCISE",
                      clientMutationId: generateMutationId("next"),
                    })
                  }
                >
                  Avançar para o próximo exercício
                  <ChevronRight className="h-5 w-5" />
                </Button>
              )}

            {/* Bloco híbrido aeróbico / corrida vinculado ao dia */}
            {state.hybridCardio?.enabled && (
              <div className="flex items-center justify-between gap-3 rounded-[14px] border border-[#CDFA48]/25 bg-[#191d11] p-3">
                <div className="flex items-start gap-2.5 text-xs">
                  <Footprints className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
                  <div>
                    <p className="font-semibold text-[#F5F5F5]">
                      Treino Híbrido ({state.hybridCardio.mode === "TREADMILL" ? "Esteira" : state.hybridCardio.mode === "WALKING" ? "Caminhada" : "Corrida"})
                    </p>
                    <p className="mt-0.5 text-[#A1A1AA]">
                      {state.hybridCardio.targetKm ? `${state.hybridCardio.targetKm} km` : ""}
                      {state.hybridCardio.targetDurationMin ? ` · ${state.hybridCardio.targetDurationMin} min` : ""}
                      {state.hybridCardio.notes ? ` · ${state.hybridCardio.notes}` : ""}
                    </p>
                  </div>
                </div>
                <Link
                  href="/app/corrida"
                  className="shrink-0 rounded-xl bg-[#CDFA48] px-3 py-2 text-xs font-semibold text-[#090909]"
                >
                  Running Mode
                </Link>
              </div>
            )}

            {/* Opções de aparelho ocupado */}
            {currentExercise.status !== "COMPLETED" &&
              currentExercise.status !== "SKIPPED" && (
                <div className="space-y-2 rounded-[14px] border border-white/10 bg-[#1a1a1a] p-3">
                  <p className="text-xs font-semibold text-[#F5F5F5]">
                    Aparelho ocupado ou indisponível?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="rounded-xl border border-white/10 px-3 text-xs" onClick={async()=>{
                      try {
                        const response=await fetch("/api/student/whatsapp-context",{cache:"no-store"});
                        if (!response.ok) throw new Error();
                        const {trainer}=await response.json();
                        if(!trainer?.phoneDigits) return setError("Nenhum contato autorizado pelo personal.");
                        window.location.assign("https://wa.me/"+trainer.phoneDigits+"?text="+encodeURIComponent("Olá! O aparelho está ocupado. Qual substituição você recomenda?"));
                      } catch {setError("Não foi possível consultar o contato. Confira sua conexão.");}
                    }}>Pedir orientação pelo WhatsApp</button>
                    {state.exercises.length > 1 && currentExercise.allowReorder!==false && !currentExercise.blockOrderLocked && (
                      <button
                        type="button"
                        onClick={() =>
                          dispatchCommand({
                            type: "DEFER_BUSY_EXERCISE",
                            clientMutationId: generateMutationId("defer"),
                            exerciseSessionId: currentExercise.id,
                          })
                        }
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#242424] px-3 text-xs font-medium text-[#F5F5F5] hover:border-[#CDFA48]/40"
                      >
                        <Clock className="h-3.5 w-3.5 text-[#CDFA48]" />
                        Adiar para depois
                      </button>
                    )}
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
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 text-xs font-medium text-amber-200"
                    >
                      Equipamento indisponível
                    </button>
                  </div>

                  {currentExercise.sets.length === 0 &&
                    (currentExercise.prescribedAlternatives?.length ?? 0) > 0 && (
                      <div className="border-t border-white/8 pt-2">
                        <p className="mb-1.5 text-[11px] text-[#A1A1AA]">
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
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-2.5 text-xs font-medium text-[#CDFA48]"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                              Trocar por {alt.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {currentExercise.status !== "COMPLETED" &&
                currentExercise.status !== "SKIPPED" && (
                  <Button
                    variant="outline"
                    onClick={() => setConfirmSkipExerciseId(currentExercise.id)}
                  >
                    <SkipForward className="h-4 w-4" />
                    Pular exercício
                  </Button>
                )}
              <Button
                variant={hasPendingOrSkipped ? "secondary" : "primary"}
                className={
                  currentExercise.status === "COMPLETED" ||
                  currentExercise.status === "SKIPPED"
                    ? "col-span-2"
                    : ""
                }
                onClick={() => setConfirmFinishModal(true)}
              >
                <Flag className="h-4 w-4" />
                {hasPendingOrSkipped ? "Encerrar treino" : "Finalizar treino"}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Drawer / Modal de instruções sem sair da sessão */}
      {showInstructions && currentExercise && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"
        >
          <div className="w-full max-w-[480px] rounded-[24px] border border-white/10 bg-[#171717] p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-[#CDFA48]">
                  Instruções de execução
                </p>
                <h3 className="text-lg font-bold text-[#F5F5F5]">
                  {currentExercise.name}
                </h3>
                <p className="text-xs text-[#A1A1AA]">
                  {currentExercise.muscleGroup} · {currentExercise.equipment}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar instruções"
                onClick={() => setShowInstructions(false)}
                className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#242424] text-[#F5F5F5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {currentExercise.instructions.length > 0 ? (
              <ol className="mt-4 max-h-[55vh] list-decimal space-y-2 overflow-y-auto pl-5 text-sm text-[#F5F5F5]">
                {currentExercise.instructions.map((step, i) => (
                  <li key={i} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-4 text-sm text-[#A1A1AA]">
                Siga as orientações prescritas pelo seu personal trainer e execute o movimento com controle.
              </p>
            )}

            <Button
              variant="primary"
              fullWidth
              className="mt-5"
              onClick={() => setShowInstructions(false)}
            >
              Voltar para a série
            </Button>
          </div>
        </div>
      )}

      {/* Confirmação para pular exercício */}
      {confirmSkipExerciseId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"
        >
          <div className="w-full max-w-[440px] rounded-[24px] border border-white/10 bg-[#171717] p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <h3 className="text-base font-bold text-[#F5F5F5]">
                  Confirmar pular exercício?
                </h3>
                <p className="mt-1 text-xs text-[#A1A1AA]">
                  Ele será registrado como pulado no histórico real — nunca como realizado.
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <Button
                variant="secondary"
                onClick={() => setConfirmSkipExerciseId(null)}
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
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
              >
                Confirmar pulo
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmação para finalizar / encerrar parcialmente */}
      {confirmFinishModal && state && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"
        >
          <div className="w-full max-w-[440px] rounded-[24px] border border-white/10 bg-[#171717] p-5">
            <h3 className="text-base font-bold text-[#F5F5F5]">
              {hasPendingOrSkipped
                ? "Encerrar treino parcialmente?"
                : "Finalizar treino completo?"}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
              {hasPendingOrSkipped
                ? "Ainda existem séries ou exercícios pendentes/pulados. O treino será salvo com seu estado real de conclusão parcial."
                : "Todas as séries e exercícios foram concluídos. Vamos gerar o resumo e liberar seu feedback."}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <Button
                variant="secondary"
                onClick={() => setConfirmFinishModal(false)}
              >
                Continuar treino
              </Button>
              <Button
                variant="primary"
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
              >
                Confirmar e encerrar
              </Button>
            </div>
          </div>
        </div>
      )}
    </StudentShell>
  );
}
