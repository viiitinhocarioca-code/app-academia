"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Info,
  Layers,
  Play,
  RotateCcw,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Badge, Button, Card } from "@/components/ui/primitives";
import {
  createOfflineExecutionStore,
  generateMutationId,
} from "@/modules/execution/offline-store";

interface DayItem {
  id: string;
  label: string;
  name: string;
  notes: string | null;
  activeSessionId: string | null;
  planName: string;
  planVersion: number;
  trainerName: string;
  exercises: Array<{
    id: string;
    exerciseId: string;
    name: string;
    englishName: string;
    muscleGroup: string;
    equipment: string;
    sets: number;
    repsRange: string;
    targetLoadKg: number | null;
    restSeconds: number;
    notes: string | null;
    instructions: string[];
  }>;
}

export default function WorkoutDayDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [day, setDay] = useState<DayItem | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openInstrId, setOpenInstrId] = useState<string | null>(null);

  const fetchDay = useCallback(async () => {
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
      const json = await res.json();
      for (const p of json.plans ?? []) {
        const found = (p.days ?? []).find((d: { id: string }) => d.id === id);
        if (found) {
          setDay({
            ...found,
            planName: p.name,
            planVersion: p.version,
            trainerName: p.trainerName,
          });
          setNeedsAuth(false);
          setLoading(false);
          return;
        }
      }
      setError("Divisão de treino não encontrada na sua ficha atual.");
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
        const json = await res.json();
        for (const p of json.plans ?? []) {
          const found = (p.days ?? []).find((d: { id: string }) => d.id === id);
          if (found) {
            setDay({
              ...found,
              planName: p.name,
              planVersion: p.version,
              trainerName: p.trainerName,
            });
            setNeedsAuth(false);
            return;
          }
        }
        setError("Divisão de treino não encontrada.");
      })
      .catch(() => {
        if (!cancelled) setError("Sem conexão.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleStartWorkout() {
    if (!day) return;
    if (day.activeSessionId) {
      router.push(`/app/treinos/${day.activeSessionId}/executar`);
      return;
    }
    if (starting) return;
    setStarting(true);
    setError(null);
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
        setError(json.error ?? "Erro ao iniciar sessão.");
        setStarting(false);
        return;
      }
      const store = createOfflineExecutionStore();
      store.saveServerSessionSnapshot(json.executionState);
      router.push(`/app/treinos/${json.executionState.sessionId}/executar`);
    } catch {
      setError("Sem conexão para iniciar o treino.");
      setStarting(false);
    }
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center gap-3">
          <Link
            href="/app/treinos"
            aria-label="Voltar para fichas"
            className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#171717] text-[#F5F5F5]"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-[#F5F5F5]">
              {day ? `${day.label} — ${day.name}` : "Detalhes da Divisão"}
            </h1>
            {day && (
              <p className="truncate text-xs text-[#A1A1AA]">
                {day.planName} · v{day.planVersion}
              </p>
            )}
          </div>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={fetchDay} />
      ) : loading ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-[18px] bg-[#171717]" />
          <div className="h-44 animate-pulse rounded-[18px] bg-[#171717]" />
        </div>
      ) : error || !day ? (
        <Card>
          <p className="text-sm text-red-400">{error ?? "Treino não encontrado."}</p>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone="accent">{day.exercises.length} exercícios</Badge>
              <span className="text-xs text-[#A1A1AA]">
                Personal: {day.trainerName}
              </span>
            </div>
            {day.notes && (
              <p className="mt-3 rounded-[12px] bg-[#242424] px-3 py-2 text-xs text-[#F5F5F5]">
                {day.notes}
              </p>
            )}
            <Button
              variant="primary"
              size="lg"
              fullWidth
              loading={starting}
              className="mt-4"
              onClick={handleStartWorkout}
            >
              {day.activeSessionId ? (
                <>
                  <RotateCcw className="h-4 w-4" />
                  Retomar treino em andamento
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  Iniciar {day.label} agora
                </>
              )}
            </Button>
          </Card>

          <div className="space-y-3">
            {day.exercises.map((ex, index) => {
              const isOpen = openInstrId === ex.id;
              return (
                <Card key={ex.id} className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#CDFA48]">
                        Exercício {index + 1} · {ex.muscleGroup}
                      </p>
                      <h2 className="text-base font-semibold text-[#F5F5F5]">
                        {ex.name}
                      </h2>
                      <p className="text-xs text-[#A1A1AA]">{ex.equipment}</p>
                    </div>
                    {ex.instructions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setOpenInstrId(isOpen ? null : ex.id)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-[10px] border border-white/10 bg-[#242424] px-2.5 text-xs text-[#F5F5F5]"
                      >
                        <Info className="h-3.5 w-3.5 text-[#CDFA48]" />
                        {isOpen ? "Ocultar" : "Execução"}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#242424] px-3 py-1 tabular-nums text-[#F5F5F5]">
                      <Layers className="h-3.5 w-3.5 text-[#CDFA48]" />
                      {ex.sets} séries × {ex.repsRange} reps
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#242424] px-3 py-1 tabular-nums text-[#A1A1AA]">
                      <Clock className="h-3.5 w-3.5" />
                      {ex.restSeconds}s descanso
                    </span>
                    {ex.targetLoadKg !== null && (
                      <span className="inline-flex items-center rounded-full bg-[#242424] px-3 py-1 tabular-nums text-[#CDFA48]">
                        Meta: {ex.targetLoadKg} kg
                      </span>
                    )}
                  </div>

                  {ex.notes && (
                    <p className="text-xs text-[#A1A1AA]">
                      <span className="font-medium text-[#F5F5F5]">Obs: </span>
                      {ex.notes}
                    </p>
                  )}

                  {isOpen && ex.instructions.length > 0 && (
                    <ol className="list-decimal space-y-1 rounded-[12px] bg-[#242424] py-2.5 pl-6 pr-3 text-xs text-[#A1A1AA]">
                      {ex.instructions.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </StudentShell>
  );
}
