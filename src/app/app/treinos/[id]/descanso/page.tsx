"use client";

import React, { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Card } from "@/components/ui/primitives";
import { RestTimer } from "@/components/workout/RestTimer";
import type { ExecutionCommand, WorkoutExecutionState } from "@/modules/execution/contracts";
import {
  createOfflineExecutionStore,
  generateMutationId,
} from "@/modules/execution/offline-store";

export default function WorkoutRestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const storeRef = useRef(createOfflineExecutionStore());

  const [state, setState] = useState<WorkoutExecutionState | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    const local = storeRef.current.getSession(id);
    if (local) setState(local);

    try {
      const res = await fetch(`/api/student/sessions/${id}/execution`, {
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        setState(null);
        setNeedsAuth(true);
        return;
      }
      if (res.ok) {
        const json = await res.json();
        const merged = storeRef.current.saveServerSessionSnapshot(json.executionState);
        setState(merged);
        setNeedsAuth(false);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    const local = storeRef.current.getSession(id);
    if (local && !cancelled) setState(local);

    fetch(`/api/student/sessions/${id}/execution`, { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          setState(null);
          setNeedsAuth(true);
          return;
        }
        if (res.ok) {
          const json = await res.json();
          const merged = storeRef.current.saveServerSessionSnapshot(json.executionState);
          setState(merged);
          setNeedsAuth(false);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const sendCommand = async (cmd: ExecutionCommand, backToExec = false) => {
    if (!state) return;
    const res = storeRef.current.dispatchOfflineCommand(state.sessionId, cmd, Date.now());
    if (res.state) setState(res.state);

    if (typeof navigator === "undefined" || navigator.onLine) {
      await storeRef.current.flushPendingMutations(state.sessionId, async (commands) => {
        const apiRes = await fetch(
          `/api/student/sessions/${state.sessionId}/execution`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ commands }),
          },
        );
        if (!apiRes.ok) return { ok: false };
        const json = await apiRes.json();
        return {
          ok: true,
          state: json.executionState,
          processedIds: json.processedIds,
        };
      });
    }

    if (backToExec) {
      router.push(`/app/treinos/${state.sessionId}/executar`);
    }
  };

  return (
    <StudentShell
      hideBottomNav
      header={
        <div className="flex items-center gap-3">
          <Link
            href={`/app/treinos/${id}/executar`}
            className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#171717] text-[#F5F5F5]"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-base font-bold text-[#F5F5F5]">Cronômetro de Descanso</h1>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={loadSession} />
      ) : loading && !state ? (
        <div className="h-64 animate-pulse rounded-[24px] bg-[#171717]" />
      ) : state?.rest ? (() => {
        const restTarget =
          state.exercises.find((e) => e.id === state.rest?.exerciseSessionId) ??
          state.exercises[state.currentExerciseIndex];
        const nextNum = restTarget ? restTarget.sets.length + 1 : 0;
        const nextSetLabel =
          restTarget && nextNum <= restTarget.prescribedSets
            ? `Série ${nextNum}/${restTarget.prescribedSets}`
            : "Próx. exerc.";
        return (
          <RestTimer
            rest={state.rest}
            fullscreen
            exerciseId={restTarget?.exerciseId}
            exerciseName={restTarget?.name ?? state.rest.exerciseName}
            muscleGroup={restTarget?.muscleGroup}
            equipment={restTarget?.equipment}
            mediaUrl={restTarget?.mediaUrl}
            instructions={restTarget?.instructions ?? []}
            nextSetLabel={nextSetLabel}
            prescribedRestSeconds={restTarget?.prescribedRestSeconds}
            onMinimize={() => router.push(`/app/treinos/${state.sessionId}/executar`)}
            onAdjust={(delta) =>
              sendCommand({
                type: "ADJUST_REST",
                clientMutationId: generateMutationId("adj"),
                deltaSeconds: delta,
              })
            }
            onTogglePause={() =>
              sendCommand({
                type:
                  state.rest?.pausedRemainingSeconds !== null
                    ? "RESUME_REST"
                    : "PAUSE_REST",
                clientMutationId: generateMutationId("rpause"),
              })
            }
            onSkip={() =>
              sendCommand(
                { type: "SKIP_REST", clientMutationId: generateMutationId("rskip") },
                true,
              )
            }
            onElapsed={() =>
              sendCommand(
                {
                  type: "FINISH_REST_ELAPSED",
                  clientMutationId: generateMutationId("relap"),
                },
                true,
              )
            }
          />
        );
      })() : (
        <Card padding="lg" className="text-center">
          <p className="text-sm text-[#A1A1AA]">Nenhum descanso ativo no momento.</p>
          <Link
            href={`/app/treinos/${id}/executar`}
            className="mt-4 inline-flex min-h-[46px] items-center justify-center rounded-[12px] bg-[#CDFA48] px-5 text-sm font-semibold text-[#090909]"
          >
            Voltar para execução
          </Link>
        </Card>
      )}
    </StudentShell>
  );
}
