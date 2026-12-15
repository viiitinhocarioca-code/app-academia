"use client";

import React, { use, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Minus,
  Plus,
  Timer,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { ExerciseDemoStage } from "@/components/workout/ExerciseDemoStage";
import { RestTimer } from "@/components/workout/RestTimer";
import { getExerciseById, getWorkoutDayById } from "@/data/demo";

interface SetState {
  loadKg: number;
  reps: number;
  done: boolean;
}

export default function WorkoutExecutePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const day = getWorkoutDayById(id);

  const [exIndex, setExIndex] = useState(0);
  const [showTimer, setShowTimer] = useState(false);

  const initialSetsByExercise = useMemo(() => {
    if (!day) return {} as Record<string, SetState[]>;
    const map: Record<string, SetState[]> = {};
    for (const item of day.exercises) {
      const targetReps = parseInt(item.repsRange.split("-")[0] ?? "10", 10) || 10;
      map[item.id] = Array.from({ length: item.sets }, () => ({
        loadKg: item.targetLoadKg,
        reps: targetReps,
        done: false,
      }));
    }
    return map;
  }, [day]);

  const [setsState, setSetsState] = useState<Record<string, SetState[]>>(
    initialSetsByExercise,
  );

  if (!day) {
    return (
      <StudentShell hideBottomNav>
        <Card>
          <p className="text-sm text-[#A1A1AA]">Ficha não encontrada.</p>
          <Link href="/app/treinos" className="mt-3 inline-block text-sm text-[#CDFA48]">
            Voltar para fichas
          </Link>
        </Card>
      </StudentShell>
    );
  }

  const currentPrescription = day.exercises[exIndex];
  const currentExercise = getExerciseById(currentPrescription.exerciseId)!;
  const currentSets = setsState[currentPrescription.id] ?? [];

  const totalSetsCount = Object.values(setsState).reduce(
    (sum, list) => sum + list.length,
    0,
  );
  const doneSetsCount = Object.values(setsState).reduce(
    (sum, list) => sum + list.filter((s) => s.done).length,
    0,
  );

  function updateSet(setIdx: number, patch: Partial<SetState>) {
    setSetsState((prev) => {
      const list = [...(prev[currentPrescription.id] ?? [])];
      list[setIdx] = { ...list[setIdx], ...patch };
      return { ...prev, [currentPrescription.id]: list };
    });
  }

  function completeNextPendingSet() {
    const nextIdx = currentSets.findIndex((s) => !s.done);
    if (nextIdx === -1) {
      if (exIndex < day!.exercises.length - 1) {
        setExIndex((i) => i + 1);
      } else {
        router.push(`/app/treinos/${day!.id}/resumo`);
      }
      return;
    }

    updateSet(nextIdx, { done: true });
    setShowTimer(true);
  }

  return (
    <StudentShell
      hideBottomNav
      header={
        <div className="flex items-center justify-between gap-2">
          <Link
            href={`/app/treinos/${day.id}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            Sair
          </Link>
          <div className="text-center">
            <p className="text-xs font-semibold text-[#CDFA48]">{day.label}</p>
            <p className="tabular-nums text-[11px] text-[#A1A1AA]">
              {doneSetsCount}/{totalSetsCount} séries
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => setShowTimer((v) => !v)}
            aria-label="Abrir cronômetro de descanso"
          >
            <Timer className="h-4 w-4 text-[#CDFA48]" />
          </Button>
        </div>
      }
    >
      <div className="space-y-4 pb-24">
        {/* Navegação rápida entre exercícios */}
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="secondary"
            disabled={exIndex === 0}
            onClick={() => {
              setShowTimer(false);
              setExIndex((i) => Math.max(0, i - 1));
            }}
            aria-label="Exercício anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0 text-center">
            <p className="text-xs text-[#A1A1AA]">
              Exercício {exIndex + 1} de {day.exercises.length}
            </p>
            <h1 className="truncate text-lg font-bold text-[#F5F5F5]">
              {currentExercise.namePt}
            </h1>
          </div>
          <Button
            variant="secondary"
            disabled={exIndex === day.exercises.length - 1}
            onClick={() => {
              setShowTimer(false);
              setExIndex((i) => Math.min(day.exercises.length - 1, i + 1));
            }}
            aria-label="Próximo exercício"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Palco de Demonstração ou Cronômetro */}
        {showTimer ? (
          <RestTimer
            key={`${currentPrescription.id}-${doneSetsCount}`}
            initialSeconds={currentPrescription.restSeconds}
            nextLabel={`${currentExercise.namePt} · Alvo ${currentPrescription.repsRange} reps`}
            onSkip={() => setShowTimer(false)}
            onComplete={() => setShowTimer(false)}
          />
        ) : (
          <ExerciseDemoStage exercise={currentExercise} compact />
        )}

        {/* Séries registradas com 1 mão */}
        <Card padding="md">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              Registro de séries
            </h2>
            <Badge tone="neutral">
              Meta {currentPrescription.repsRange} reps
            </Badge>
          </div>

          <div className="mt-3 space-y-2.5">
            {currentSets.map((setItem, sIdx) => (
              <div
                key={sIdx}
                className={`flex items-center justify-between gap-2 rounded-[14px] border p-2.5 transition-colors ${
                  setItem.done
                    ? "border-[#CDFA48]/35 bg-[#CDFA48]/10"
                    : "border-white/[0.06] bg-[#242424]"
                }`}
              >
                <span className="tabular-nums w-8 text-center text-xs font-bold text-[#A1A1AA]">
                  S{sIdx + 1}
                </span>

                {/* Ajuste de carga */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Diminuir carga série ${sIdx + 1}`}
                    onClick={() =>
                      updateSet(sIdx, {
                        loadKg: Math.max(0, setItem.loadKg - 2.5),
                      })
                    }
                    className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#171717] text-[#F5F5F5] active:bg-[#090909]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="tabular-nums min-w-[54px] text-center text-sm font-semibold text-[#F5F5F5]">
                    {setItem.loadKg}kg
                  </span>
                  <button
                    type="button"
                    aria-label={`Aumentar carga série ${sIdx + 1}`}
                    onClick={() =>
                      updateSet(sIdx, { loadKg: setItem.loadKg + 2.5 })
                    }
                    className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#171717] text-[#F5F5F5] active:bg-[#090909]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Ajuste de reps */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Diminuir repetições série ${sIdx + 1}`}
                    onClick={() =>
                      updateSet(sIdx, { reps: Math.max(1, setItem.reps - 1) })
                    }
                    className="flex h-10 w-9 items-center justify-center rounded-[10px] bg-[#171717] text-[#F5F5F5]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="tabular-nums min-w-[34px] text-center text-sm font-semibold text-[#F5F5F5]">
                    {setItem.reps}
                  </span>
                  <button
                    type="button"
                    aria-label={`Aumentar repetições série ${sIdx + 1}`}
                    onClick={() => updateSet(sIdx, { reps: setItem.reps + 1 })}
                    className="flex h-10 w-9 items-center justify-center rounded-[10px] bg-[#171717] text-[#F5F5F5]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  aria-label={`Concluir série ${sIdx + 1}`}
                  onClick={() => updateSet(sIdx, { done: !setItem.done })}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] transition-colors ${
                    setItem.done
                      ? "bg-[#CDFA48] text-[#090909]"
                      : "bg-[#171717] text-[#A1A1AA] hover:text-[#F5F5F5]"
                  }`}
                >
                  <Check className="h-5 w-5" strokeWidth={2.5} />
                </button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Barra fixa de ação */}
      <div className="safe-bottom fixed bottom-0 left-1/2 z-40 w-full max-w-[520px] -translate-x-1/2 border-t border-white/[0.08] bg-[#171717]/95 px-4 pt-3 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <Link
            href={`/app/treinos/${day.id}/resumo`}
            className="inline-flex min-h-[50px] items-center justify-center gap-1.5 rounded-[14px] border border-white/10 bg-[#242424] px-4 text-sm font-medium text-[#F5F5F5]"
          >
            <Flag className="h-4 w-4 text-[#CDFA48]" />
            Finalizar
          </Link>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={completeNextPendingSet}
          >
            <Check className="h-5 w-5" strokeWidth={2.5} />
            {currentSets.every((s) => s.done)
              ? exIndex < day.exercises.length - 1
                ? "Próximo exercício"
                : "Concluir treino"
              : "Concluir série"}
          </Button>
        </div>
      </div>
    </StudentShell>
  );
}
