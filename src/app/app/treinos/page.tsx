"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { getForcaStartPath } from "@/components/forca/start";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Dumbbell,
  History,
  Info,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { TrainingModeSwitcher } from "@/components/student/TrainingModeSwitcher";
import {
  TreinosDayCard,
  type StudentPlanDay,
} from "@/components/student/treinos/TreinosDayCard";
import { TreinosPlanBanner } from "@/components/student/treinos/TreinosPlanBanner";
import { WorkoutHistoryPanel } from "@/components/student/treinos/WorkoutHistoryPanel";
import { ActivitiesPanel } from "@/components/student/atividades/ActivitiesPanel";
import {
  createOfflineExecutionStore,
  generateMutationId,
} from "@/modules/execution/offline-store";

interface StudentPlan {
  id: string;
  name: string;
  goal: string | null;
  version: number;
  isActive: boolean;
  publishedAt: string | null;
  validUntil: string | null;
  trainerName: string;
  days: StudentPlanDay[];
}

interface PlansResponse {
  plans: StudentPlan[];
}

function StudentPlansPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab: "plans" | "history" | "activities" =
    tabParam === "historico" ? "history" : tabParam === "atividades" ? "activities" : "plans";

  const switchTab = useCallback(
    (tab: "plans" | "history" | "activities") => {
      const href =
        tab === "history" ? "/app/treinos?tab=historico" : tab === "activities" ? "/app/treinos?tab=atividades" : "/app/treinos";
      router.replace(href, { scroll: false });
    },
    [router],
  );

  const [plansData, setPlansData] = useState<PlansResponse | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [startingDayId, setStartingDayId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{
    target: StudentPlanDay;
    activeDay: StudentPlanDay;
  } | null>(null);

  const loadPlans = useCallback(async () => {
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
        setError("Não foi possível carregar suas fichas.");
        setLoading(false);
        return;
      }
      const json = (await res.json()) as PlansResponse;
      setPlansData(json);
      setNeedsAuth(false);
    } catch {
      setError("Sem conexão para listar suas fichas.");
    } finally {
      setLoading(false);
    }
  }, []);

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
          setError("Não foi possível carregar suas fichas.");
          return;
        }
        const json = (await res.json()) as PlansResponse;
        setPlansData(json);
        setNeedsAuth(false);
      })
      .catch(() => {
        if (!cancelled) setError("Sem conexão para listar suas fichas.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!conflict) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setConflict(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [conflict]);

  const startSessionForDay = useCallback(
    async (dayId: string) => {
      if (startingDayId) return;
      setStartingDayId(dayId);
      setActionError(null);
      try {
        const res = await fetch("/api/student/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dayId,
            clientSessionUuid: generateMutationId("sess"),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          const checkPath = getForcaStartPath(json.code, dayId);
          if (checkPath) {
            router.push(checkPath);
            return;
          }
          setActionError(json.error ?? "Erro ao iniciar divisão.");
          setStartingDayId(null);
          return;
        }
        const store = createOfflineExecutionStore();
        store.saveServerSessionSnapshot(json.executionState);
        router.push(`/app/treinos/${json.executionState.sessionId}/executar`);
      } catch {
        setActionError("Falha de conexão ao iniciar sessão.");
        setStartingDayId(null);
      }
    },
    [router, startingDayId],
  );

  const handleStartOrResume = useCallback(
    (day: StudentPlanDay) => {
      if (day.activeSessionId) {
        router.push(`/app/treinos/${day.activeSessionId}/executar`);
        return;
      }
      if (startingDayId) return;

      const allDays = plansData?.plans.flatMap((p) => p.days) ?? [];
      const otherOpenDay = allDays.find(
        (d) => d.id !== day.id && Boolean(d.activeSessionId),
      );
      if (otherOpenDay) {
        setConflict({ target: day, activeDay: otherOpenDay });
        return;
      }

      void startSessionForDay(day.id);
    },
    [plansData, router, startSessionForDay, startingDayId],
  );

  const primaryPlan =
    plansData?.plans.find((p) => p.isActive) ?? plansData?.plans[0] ?? null;
  const secondaryPlans =
    plansData && primaryPlan
      ? plansData.plans.filter((p) => p.id !== primaryPlan.id)
      : [];

  return (
    <StudentShell
      containerClassName="max-w-[520px] md:max-w-[680px] lg:max-w-[920px]"
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/app"
              aria-label="Voltar para o início"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.09] bg-[#171918] text-[#F5F5F5] transition-colors hover:border-white/20 hover:bg-[#222523]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-[22px] font-extrabold leading-tight tracking-tight text-[#F5F5F5]">
                Treinos
              </h1>
              <p className="truncate text-xs text-[#A1A1AA]">
                Musculação e corrida em um só lugar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => switchTab(activeTab === "history" ? "plans" : "history")}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-[#CBEF6D]/45 bg-[#171B13] px-3.5 text-xs font-semibold text-[#CBEF6D] transition-colors hover:border-[#CBEF6D]/75 hover:bg-[#1E2418]"
          >
            <History className="h-4 w-4" aria-hidden="true" />
            <span>{activeTab === "history" ? "Ver fichas" : "Histórico"}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <TrainingModeSwitcher active="strength" />

        {/* Navegação interna do módulo Treinos: Meus treinos | Histórico | Atividades */}
        <div
          role="tablist"
          aria-label="Seções de treinos"
          className="grid grid-cols-3 border-b border-white/[0.08]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "plans"}
            onClick={() => switchTab("plans")}
            className={`relative flex min-h-[44px] items-center justify-center text-[14px] transition-colors ${
              activeTab === "plans"
                ? "font-bold text-[#F5F5F5]"
                : "font-medium text-[#A1A1AA]"
            }`}
          >
            Meus treinos
            {activeTab === "plans" && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 h-[3px] w-14 rounded-full bg-[#CBEF6D]"
              />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "history"}
            onClick={() => switchTab("history")}
            className={`relative flex min-h-[44px] items-center justify-center text-[14px] transition-colors ${
              activeTab === "history"
                ? "font-bold text-[#F5F5F5]"
                : "font-medium text-[#A1A1AA]"
            }`}
          >
            Histórico
            {activeTab === "history" && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 h-[3px] w-14 rounded-full bg-[#CBEF6D]"
              />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "activities"}
            onClick={() => switchTab("activities")}
            className={`relative flex min-h-[44px] items-center justify-center text-[14px] transition-colors ${
              activeTab === "activities"
                ? "font-bold text-[#F5F5F5]"
                : "font-medium text-[#A1A1AA]"
            }`}
          >
            Atividades
            {activeTab === "activities" && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 h-[3px] w-14 rounded-full bg-[#CBEF6D]"
              />
            )}
          </button>
        </div>

        {needsAuth ? (
          <StudentAuthPrompt onAuthenticated={loadPlans} />
        ) : activeTab === "history" ? (
          <WorkoutHistoryPanel />
        ) : activeTab === "activities" ? (
          <ActivitiesPanel />
        ) : loading ? (
          <div className="space-y-4" aria-busy="true" aria-label="Carregando fichas">
            <div className="mt-5 h-[160px] animate-pulse rounded-[20px] border border-white/[0.06] bg-[#171918]" />
            <div className="h-6 w-36 animate-pulse rounded-md bg-[#171918]" />
            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
              <div className="h-[180px] animate-pulse rounded-[20px] border border-white/[0.06] bg-[#171918]" />
              <div className="h-[180px] animate-pulse rounded-[20px] border border-white/[0.06] bg-[#171918]" />
            </div>
          </div>
        ) : error ? (
          <section className="rounded-[20px] border border-red-500/25 bg-[#1A1515] p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-red-400"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-3">
                <p className="text-sm font-medium text-red-300">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadPlans()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-[#242121] px-4 text-xs font-semibold text-[#F5F5F5] transition-colors hover:bg-[#2E2929]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Tentar novamente
                </button>
              </div>
            </div>
          </section>
        ) : !primaryPlan ? (
          <section className="rounded-[20px] border border-white/[0.09] bg-[#171918] p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#222523] text-[#CBEF6D]">
                <Dumbbell className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold text-[#F5F5F5]">
                  Nenhuma ficha publicada
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[#A1A1AA]">
                  Assim que seu personal publicar uma ficha de treino, todas as
                  divisões aparecerão aqui.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void loadPlans()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#CBEF6D] px-4 text-xs font-bold text-[#0B0D0C] transition-colors hover:bg-[#d7f587]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Atualizar
                  </button>
                  <Link
                    href="/app"
                    className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 px-4 text-xs font-semibold text-[#F5F5F5] transition-colors hover:bg-white/5"
                  >
                    Voltar ao início
                  </Link>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            {actionError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 rounded-[16px] border border-red-500/25 bg-[#1A1515] px-4 py-3 text-xs text-red-300"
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

            <TreinosPlanBanner
              name={primaryPlan.name}
              isActive={primaryPlan.isActive}
              trainerName={primaryPlan.trainerName}
              version={primaryPlan.version}
              goal={primaryPlan.goal}
            />

            <section aria-labelledby="seus-treinos-heading" className="space-y-3.5">
              <h2
                id="seus-treinos-heading"
                className="text-[21px] font-extrabold tracking-tight text-[#F5F5F5] sm:text-[22px]"
              >
                Seus treinos
              </h2>

              {primaryPlan.days.length === 0 ? (
                <div className="rounded-[20px] border border-white/[0.08] bg-[#171918] p-4 text-sm text-[#A1A1AA]">
                  Esta ficha ainda não possui divisões cadastradas pelo personal.
                </div>
              ) : (
                <div
                  className={`grid grid-cols-1 gap-3.5 ${
                    primaryPlan.days.length >= 2 ? "lg:grid-cols-2 lg:items-start" : ""
                  }`}
                >
                  {primaryPlan.days.map((day) => (
                    <TreinosDayCard
                      key={day.id}
                      day={day}
                      starting={startingDayId === day.id}
                      onStartOrResume={handleStartOrResume}
                    />
                  ))}
                </div>
              )}
            </section>

            {secondaryPlans.map((plan) => (
              <section key={plan.id} className="space-y-3.5 pt-2">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F5F5]">{plan.name}</h2>
                  <p className="text-xs text-[#A1A1AA]">
                    Personal {plan.trainerName} · Versão {plan.version}
                    {plan.goal ? ` · ${plan.goal}` : ""}
                  </p>
                </div>

                {plan.days.length > 0 && (
                  <div
                    className={`grid grid-cols-1 gap-3.5 ${
                      plan.days.length >= 2 ? "lg:grid-cols-2 lg:items-start" : ""
                    }`}
                  >
                    {plan.days.map((day) => (
                      <TreinosDayCard
                        key={day.id}
                        day={day}
                        starting={startingDayId === day.id}
                        onStartOrResume={handleStartOrResume}
                      />
                    ))}
                  </div>
                )}
              </section>
            ))}

            <footer className="flex items-center justify-center gap-2 pt-2 text-center text-xs text-[#A1A1AA]">
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Atualizações da ficha preservam seu histórico.</span>
            </footer>
          </div>
        )}
      </div>

      {conflict && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="session-conflict-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-xs sm:items-center"
          onClick={() => setConflict(null)}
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
                  id="session-conflict-title"
                  className="text-base font-bold text-[#F5F5F5]"
                >
                  Você já tem um treino em andamento
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                  O treino <strong className="text-[#F5F5F5]">{conflict.activeDay.label}</strong>{" "}
                  ({conflict.activeDay.name}) ainda está aberto. Nenhum registro
                  será descartado se você iniciar{" "}
                  <strong className="text-[#F5F5F5]">{conflict.target.label}</strong>.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const activeId = conflict.activeDay.activeSessionId;
                  setConflict(null);
                  if (activeId) {
                    router.push(`/app/treinos/${activeId}/executar`);
                  }
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEF6D] px-4 text-sm font-bold text-[#0B0D0C] transition-colors hover:bg-[#d7f587]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Retomar {conflict.activeDay.label}
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetId = conflict.target.id;
                  setConflict(null);
                  void startSessionForDay(targetId);
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-white/15 bg-[#202321] px-4 text-sm font-semibold text-[#F5F5F5] transition-colors hover:bg-[#2A2E2B]"
              >
                Iniciar {conflict.target.label} mesmo assim
              </button>

              <button
                type="button"
                onClick={() => setConflict(null)}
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

export default function StudentPlansPage() {
  return (
    <Suspense
      fallback={
        <StudentShell>
          <div className="h-40 animate-pulse rounded-[18px] bg-[#171918]" />
        </StudentShell>
      }
    >
      <StudentPlansPageContent />
    </Suspense>
  );
}
