"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  Clock,
  Dumbbell,
  Play,
  RotateCcw,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { createOfflineExecutionStore, generateMutationId } from "@/modules/execution/offline-store";

interface PlansResponse {
  plans: Array<{
    id: string;
    name: string;
    goal: string | null;
    version: number;
    isActive: boolean;
    publishedAt: string | null;
    validUntil: string | null;
    trainerName: string;
    days: Array<{
      id: string;
      label: string;
      name: string;
      notes: string | null;
      activeSessionId: string | null;
      exercises: Array<{
        id: string;
        exerciseId: string;
        name: string;
        muscleGroup: string;
        equipment: string;
        sets: number;
        repsRange: string;
        targetLoadKg: number | null;
        restSeconds: number;
        notes: string | null;
      }>;
    }>;
  }>;
}

export default function StudentPlansPage() {
  const router = useRouter();
  const [plansData, setPlansData] = useState<PlansResponse | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [startingDayId, setStartingDayId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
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
      setError("Sem conexão para listar fichas.");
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
        if (!cancelled) setError("Sem conexão para listar fichas.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleStartOrResume(dayId: string, activeSessionId: string | null) {
    if (activeSessionId) {
      router.push(`/app/treinos/${activeSessionId}/executar`);
      return;
    }
    if (startingDayId) return;
    setStartingDayId(dayId);
    setError(null);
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
        setError(json.error ?? "Erro ao iniciar divisão.");
        setStartingDayId(null);
        return;
      }
      const store = createOfflineExecutionStore();
      store.saveServerSessionSnapshot(json.executionState);
      router.push(`/app/treinos/${json.executionState.sessionId}/executar`);
    } catch {
      setError("Falha de conexão ao iniciar sessão.");
      setStartingDayId(null);
    }
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold text-[#F5F5F5]">Minhas Fichas</h1>
          <Link
            href="/app/historico"
            className="text-xs font-medium text-[#CDFA48]"
          >
            Histórico
          </Link>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={loadPlans} />
      ) : loading ? (
        <div className="space-y-3">
          <div className="h-36 animate-pulse rounded-[18px] bg-[#171717]" />
          <div className="h-36 animate-pulse rounded-[18px] bg-[#171717]" />
        </div>
      ) : error ? (
        <Card>
          <p className="text-sm text-red-400">{error}</p>
        </Card>
      ) : !plansData || plansData.plans.length === 0 ? (
        <Card padding="lg">
          <div className="flex items-start gap-3">
            <Dumbbell className="mt-0.5 h-5 w-5 text-[#A1A1AA]" />
            <div>
              <h2 className="text-base font-semibold text-[#F5F5F5]">
                Nenhuma ficha publicada
              </h2>
              <p className="mt-1 text-sm text-[#A1A1AA]">
                Assim que seu personal publicar uma ficha, todas as divisões aparecerão aqui.
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {plansData.plans.map((plan) => (
            <section key={plan.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-[#F5F5F5]">{plan.name}</h2>
                    {plan.isActive && <Badge tone="accent">Ativa</Badge>}
                  </div>
                  <p className="text-xs text-[#A1A1AA]">
                    Personal: {plan.trainerName} · Versão {plan.version}
                    {plan.goal ? ` · ${plan.goal}` : ""}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {plan.days.map((day) => (
                  <Card key={day.id} className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-[#CDFA48]/15 px-2 py-0.5 text-xs font-bold text-[#CDFA48]">
                            {day.label}
                          </span>
                          <h3 className="text-base font-semibold text-[#F5F5F5]">
                            {day.name}
                          </h3>
                        </div>
                        <p className="mt-1 text-xs text-[#A1A1AA]">
                          {day.exercises.length} exercícios prescritos
                        </p>
                      </div>
                      <Link
                        href={`/app/treinos/${day.id}`}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-[10px] border border-white/10 px-2.5 text-xs font-medium text-[#F5F5F5] hover:bg-white/5"
                      >
                        Detalhes
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    {day.notes && (
                      <div className="rounded-[12px] bg-[#242424] px-3 py-2 text-xs text-[#A1A1AA]">
                        <span className="font-medium text-[#F5F5F5]">Orientação: </span>
                        {day.notes}
                      </div>
                    )}

                    <ul className="space-y-1.5">
                      {day.exercises.slice(0, 4).map((ex) => (
                        <li
                          key={ex.id}
                          className="flex items-center justify-between text-xs text-[#A1A1AA]"
                        >
                          <span className="truncate pr-2 text-[#F5F5F5]">{ex.name}</span>
                          <span className="shrink-0 tabular-nums">
                            {ex.sets}x{ex.repsRange} · {ex.restSeconds}s
                          </span>
                        </li>
                      ))}
                      {day.exercises.length > 4 && (
                        <li className="text-[11px] text-[#A1A1AA]">
                          + {day.exercises.length - 4} exercícios na divisão
                        </li>
                      )}
                    </ul>

                    <Button
                      variant={day.activeSessionId ? "primary" : "secondary"}
                      fullWidth
                      loading={startingDayId === day.id}
                      onClick={() =>
                        handleStartOrResume(day.id, day.activeSessionId)
                      }
                    >
                      {day.activeSessionId ? (
                        <>
                          <RotateCcw className="h-4 w-4" />
                          Retomar treino interrompido
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 fill-current" />
                          Iniciar {day.label}
                        </>
                      )}
                    </Button>
                  </Card>
                ))}
              </div>
            </section>
          ))}

          <Card padding="sm" className="border-white/[0.06]">
            <p className="flex items-center gap-2 text-xs text-[#A1A1AA]">
              <Clock className="h-3.5 w-3.5 text-[#CDFA48]" />
              Alterações futuras do personal atualizam a versão da ficha sem alterar suas sessões já concluídas.
            </p>
          </Card>
        </div>
      )}
    </StudentShell>
  );
}
