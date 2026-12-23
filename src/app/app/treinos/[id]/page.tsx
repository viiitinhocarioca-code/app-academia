"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import { getForcaStartPath } from "@/components/forca/start";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Dumbbell,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { DetalhesExerciseCard } from "@/components/student/treinos/DetalhesExerciseCard";
import { DetalhesHeroHeader } from "@/components/student/treinos/DetalhesHeroHeader";
import { ExerciseExecutionModal } from "@/components/student/treinos/ExerciseExecutionModal";
import type {
  WorkoutDetailDay,
  WorkoutDetailExercise,
} from "@/components/student/treinos/detalhes-catalog";
import {
  createOfflineExecutionStore,
  generateMutationId,
} from "@/modules/execution/offline-store";

interface ApiPlanDay {
  id: string;
  label: string;
  name: string;
  notes: string | null;
  activeSessionId: string | null;
  exercises: WorkoutDetailExercise[];
}

interface ApiPlan {
  id: string;
  name: string;
  version: number;
  trainerName: string;
  days: ApiPlanDay[];
}

interface ParsedPlansResult {
  day: WorkoutDetailDay | null;
  otherActiveDay: WorkoutDetailDay | null;
}

function findDayFromPlans(plans: ApiPlan[], targetId: string): ParsedPlansResult {
  let targetDay: WorkoutDetailDay | null = null;
  let otherActiveDay: WorkoutDetailDay | null = null;

  for (const p of plans) {
    for (const d of p.days ?? []) {
      const mapped: WorkoutDetailDay = {
        ...d,
        planId: p.id,
        planName: p.name,
        planVersion: p.version,
        trainerName: p.trainerName,
      };
      if (d.id === targetId) {
        targetDay = mapped;
      } else if (!otherActiveDay && d.activeSessionId) {
        otherActiveDay = mapped;
      }
    }
  }

  return { day: targetDay, otherActiveDay };
}

function readSafeReturnTo(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("returnTo");
  if (!raw) return null;
  if (!raw.startsWith("/app") || raw.startsWith("//") || raw.includes("://")) {
    return null;
  }
  return raw;
}

export default function WorkoutDayDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [day, setDay] = useState<WorkoutDetailDay | null>(null);
  const [otherActiveDay, setOtherActiveDay] = useState<WorkoutDetailDay | null>(
    null,
  );
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showConflict, setShowConflict] = useState(false);
  const [selectedExecution, setSelectedExecution] = useState<{
    exercise: WorkoutDetailExercise;
    order: number;
  } | null>(null);

  const fetchDay = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/plans", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setError("Não foi possível carregar os detalhes desta ficha.");
        setLoading(false);
        return;
      }
      const json = (await res.json()) as { plans?: ApiPlan[] };
      const parsed = findDayFromPlans(json.plans ?? [], id);
      if (!parsed.day) {
        setError("Divisão de treino não encontrada na sua ficha atual.");
        setDay(null);
        setOtherActiveDay(null);
      } else {
        setDay(parsed.day);
        setOtherActiveDay(parsed.otherActiveDay);
      }
      setNeedsAuth(false);
    } catch {
      setError("Sem conexão para carregar os detalhes do treino.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/plans", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          return;
        }
        if (!res.ok) {
          setError("Não foi possível carregar os detalhes desta ficha.");
          return;
        }
        const json = (await res.json()) as { plans?: ApiPlan[] };
        const parsed = findDayFromPlans(json.plans ?? [], id);
        if (!parsed.day) {
          setError("Divisão de treino não encontrada na sua ficha atual.");
          return;
        }
        setDay(parsed.day);
        setOtherActiveDay(parsed.otherActiveDay);
        setNeedsAuth(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Sem conexão para carregar os detalhes do treino.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!showConflict) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowConflict(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showConflict]);

  const handleBack = useCallback(() => {
    const returnTo = readSafeReturnTo();
    if (returnTo) {
      router.push(returnTo);
      return;
    }
    if (
      typeof window !== "undefined" &&
      window.history.length > 1 &&
      document.referrer.startsWith(window.location.origin)
    ) {
      router.back();
      return;
    }
    router.push("/app/treinos");
  }, [router]);

  const startSession = useCallback(async () => {
    if (!day || starting) return;
    setStarting(true);
    setActionError(null);
    try {
      const res = await fetch("/api/student/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dayId: day.id,
          clientSessionUuid: generateMutationId("sess"),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const checkPath = getForcaStartPath(json.code, day.id);
        if (checkPath) {
          router.push(checkPath);
          return;
        }
        setActionError(json.error ?? "Erro ao iniciar sessão.");
        setStarting(false);
        return;
      }
      const store = createOfflineExecutionStore();
      store.saveServerSessionSnapshot(json.executionState);
      router.push(`/app/treinos/${json.executionState.sessionId}/executar`);
    } catch {
      setActionError("Sem conexão para iniciar o treino.");
      setStarting(false);
    }
  }, [day, router, starting]);

  const handleStartOrResume = useCallback(() => {
    if (!day) return;
    if (day.activeSessionId) {
      router.push(`/app/treinos/${day.activeSessionId}/executar`);
      return;
    }
    if (starting) return;
    if (otherActiveDay?.activeSessionId) {
      setShowConflict(true);
      return;
    }
    void startSession();
  }, [day, otherActiveDay, router, startSession, starting]);

  return (
    <StudentShell containerClassName="max-w-[520px] md:max-w-[640px] lg:max-w-[680px]">
      {needsAuth ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Voltar"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-[#161918] text-[#F5F5F5]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="text-lg font-bold text-[#F5F5F5]">Detalhes do treino</h1>
          </div>
          <StudentAuthPrompt onAuthenticated={fetchDay} />
        </div>
      ) : loading ? (
        <div
          className="space-y-4"
          aria-busy="true"
          aria-label="Carregando detalhes do treino"
        >
          <div className="-mx-4 -mt-4 h-[290px] animate-pulse bg-[#151816]" />
          <div className="h-[172px] animate-pulse rounded-[20px] border border-white/[0.06] bg-[#161817]" />
          <div className="h-[172px] animate-pulse rounded-[20px] border border-white/[0.06] bg-[#161817]" />
        </div>
      ) : error || !day ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Voltar"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-[#161918] text-[#F5F5F5] transition-colors hover:border-white/25"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <section className="rounded-[20px] border border-red-500/25 bg-[#1A1515] p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-red-400"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-3">
                <p className="text-sm font-medium text-red-300">
                  {error ?? "Treino não encontrado."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void fetchDay()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-[#242121] px-4 text-xs font-semibold text-[#F5F5F5] transition-colors hover:bg-[#2E2929]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Tentar novamente
                  </button>
                  <Link
                    href="/app/treinos"
                    className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 px-4 text-xs font-semibold text-[#F5F5F5] transition-colors hover:bg-white/5"
                  >
                    Voltar para Treinos
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <DetalhesHeroHeader
            day={day}
            starting={starting}
            onBack={handleBack}
            onStartOrResume={handleStartOrResume}
          />

          {actionError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-[14px] border border-red-500/25 bg-[#1A1515] px-4 py-3 text-xs text-red-300"
            >
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="shrink-0 font-semibold text-red-200 underline-offset-2 hover:underline"
              >
                Fechar
              </button>
            </div>
          )}

          {day.exercises.length === 0 ? (
            <section className="rounded-[20px] border border-white/[0.08] bg-[#161817] p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#222523] text-[#CBEF6D]">
                  <Dumbbell className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#F5F5F5]">
                    Nenhum exercício cadastrado
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                    Esta divisão ainda não possui exercícios prescritos pelo
                    personal.
                  </p>
                </div>
              </div>
            </section>
          ) : (
            <section aria-label="Lista de exercícios" className="space-y-3.5">
              {day.exercises.map((exercise, index) => (
                <DetalhesExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  index={index}
                  onOpenExecution={(ex, order) =>
                    setSelectedExecution({ exercise: ex, order })
                  }
                />
              ))}
            </section>
          )}
        </div>
      )}

      <ExerciseExecutionModal
        exercise={selectedExecution?.exercise ?? null}
        order={selectedExecution?.order ?? null}
        onClose={() => setSelectedExecution(null)}
      />

      {showConflict && otherActiveDay && day && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-conflict-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-xs sm:items-center"
          onClick={() => setShowConflict(false)}
        >
          <div
            className="w-full max-w-md rounded-[22px] border border-white/12 bg-[#161817] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#CBEF6D]/15 text-[#CBEF6D]">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="detail-conflict-title"
                  className="text-base font-bold text-[#F5F5F5]"
                >
                  Você já tem um treino em andamento
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                  O treino{" "}
                  <strong className="text-[#F5F5F5]">
                    {otherActiveDay.label}
                  </strong>{" "}
                  ({otherActiveDay.name}) ainda está aberto. Nenhum registro será
                  descartado se você iniciar{" "}
                  <strong className="text-[#F5F5F5]">{day.label}</strong>.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const activeId = otherActiveDay.activeSessionId;
                  setShowConflict(false);
                  if (activeId) {
                    router.push(`/app/treinos/${activeId}/executar`);
                  }
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEF6D] px-4 text-sm font-bold text-[#0B0D0C] transition-colors hover:bg-[#d7f587]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Retomar {otherActiveDay.label}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowConflict(false);
                  void startSession();
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-white/15 bg-[#202321] px-4 text-sm font-semibold text-[#F5F5F5] transition-colors hover:bg-[#2A2E2B]"
              >
                Iniciar {day.label} mesmo assim
              </button>

              <button
                type="button"
                onClick={() => setShowConflict(false)}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-4 text-xs font-semibold text-[#A1A1AA] transition-colors hover:text-[#F5F5F5]"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </StudentShell>
  );
}
