"use client";

import React, { useState } from "react";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import { DEMO_EXERCISES, DEMO_TRAINER_STUDENTS } from "@/data/demo";

interface DraftExercise {
  key: string;
  exerciseId: string;
  sets: number;
  repsRange: string;
  targetLoadKg: number;
  restSeconds: number;
}

export default function WorkoutBuilderPage() {
  const [studentId, setStudentId] = useState(DEMO_TRAINER_STUDENTS[0].id);
  const [planName, setPlanName] = useState("Hipertrofia ABC — Fase 2");
  const [dayLabel, setDayLabel] = useState("Treino A");
  const [dayTitle, setDayTitle] = useState("Peito, Ombro e Tríceps");
  const [items, setItems] = useState<DraftExercise[]>([
    {
      key: "draft-1",
      exerciseId: DEMO_EXERCISES[0].id,
      sets: 4,
      repsRange: "8-10",
      targetLoadKg: 70,
      restSeconds: 90,
    },
    {
      key: "draft-2",
      exerciseId: DEMO_EXERCISES[3].id,
      sets: 3,
      repsRange: "12-15",
      targetLoadKg: 25,
      restSeconds: 60,
    },
  ]);
  const [savedNotice, setSavedNotice] = useState(false);

  function addExercise(exerciseId: string) {
    setSavedNotice(false);
    setItems((prev) => [
      ...prev,
      {
        key: `draft-${Date.now()}-${Math.random()}`,
        exerciseId,
        sets: 3,
        repsRange: "10-12",
        targetLoadKg: 20,
        restSeconds: 75,
      },
    ]);
  }

  function removeItem(key: string) {
    setItems((prev) => prev.filter((item) => item.key !== key));
  }

  function updateItem(key: string, patch: Partial<DraftExercise>) {
    setItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  }

  function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    setSavedNotice(true);
  }

  return (
    <TrainerShell
      title="Construtor de Fichas de Treino"
      subtitle="Alterações futuras geram nova versão sem modificar o histórico executado"
    >
      <form
        onSubmit={handleSavePlan}
        className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]"
      >
        <div className="space-y-4">
          <Card padding="lg" className="space-y-4">
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Dados da prescrição
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="builder-student"
                  className="block text-sm font-medium text-[#F5F5F5]"
                >
                  Aluno
                </label>
                <select
                  id="builder-student"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-[12px] border border-white/10 bg-[#090909] px-3 text-sm text-[#F5F5F5] focus:border-[#CDFA48] focus:outline-none"
                >
                  {DEMO_TRAINER_STUDENTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="Nome do plano"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Rótulo do dia"
                value={dayLabel}
                onChange={(e) => setDayLabel(e.target.value)}
                required
              />
              <Input
                label="Foco muscular"
                value={dayTitle}
                onChange={(e) => setDayTitle(e.target.value)}
                required
              />
            </div>
          </Card>

          <Card padding="lg">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#F5F5F5]">
                Exercícios na ficha ({items.length})
              </h2>
              <Badge tone="accent">Versão 1</Badge>
            </div>

            <div className="mt-4 space-y-3">
              {items.map((item, idx) => {
                const ex = DEMO_EXERCISES.find((e) => e.id === item.exerciseId);
                return (
                  <div
                    key={item.key}
                    className="rounded-[14px] border border-white/[0.08] bg-[#242424] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#F5F5F5]">
                        {idx + 1}. {ex?.namePt ?? "Exercício"}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeItem(item.key)}
                        aria-label="Remover exercício"
                        className="flex h-10 w-10 items-center justify-center rounded-[10px] text-[#A1A1AA] hover:bg-red-400/15 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <label className="text-xs text-[#A1A1AA]">
                        Séries
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={item.sets}
                          onChange={(e) =>
                            updateItem(item.key, {
                              sets: Number(e.target.value) || 1,
                            })
                          }
                          className="mt-1 min-h-[42px] w-full rounded-[10px] border border-white/10 bg-[#171717] px-2.5 text-sm text-[#F5F5F5]"
                        />
                      </label>
                      <label className="text-xs text-[#A1A1AA]">
                        Repetições
                        <input
                          type="text"
                          value={item.repsRange}
                          onChange={(e) =>
                            updateItem(item.key, { repsRange: e.target.value })
                          }
                          className="mt-1 min-h-[42px] w-full rounded-[10px] border border-white/10 bg-[#171717] px-2.5 text-sm text-[#F5F5F5]"
                        />
                      </label>
                      <label className="text-xs text-[#A1A1AA]">
                        Carga (kg)
                        <input
                          type="number"
                          step="0.5"
                          value={item.targetLoadKg}
                          onChange={(e) =>
                            updateItem(item.key, {
                              targetLoadKg: Number(e.target.value) || 0,
                            })
                          }
                          className="mt-1 min-h-[42px] w-full rounded-[10px] border border-white/10 bg-[#171717] px-2.5 text-sm text-[#F5F5F5]"
                        />
                      </label>
                      <label className="text-xs text-[#A1A1AA]">
                        Descanso (s)
                        <input
                          type="number"
                          step="15"
                          value={item.restSeconds}
                          onChange={(e) =>
                            updateItem(item.key, {
                              restSeconds: Number(e.target.value) || 60,
                            })
                          }
                          className="mt-1 min-h-[42px] w-full rounded-[10px] border border-white/10 bg-[#171717] px-2.5 text-sm text-[#F5F5F5]"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            {savedNotice && (
              <div className="mt-4 flex items-center gap-2 rounded-[12px] bg-[#CDFA48]/15 px-4 py-3 text-sm font-medium text-[#CDFA48]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Protótipo de ficha validado! No backend real cria um WorkoutPlan versionado.
              </div>
            )}

            <Button type="submit" size="lg" fullWidth className="mt-5">
              Publicar ficha de treino
            </Button>
          </Card>
        </div>

        {/* Catálogo lateral para adicionar rapidamente */}
        <Card padding="lg" className="h-fit">
          <h2 className="text-base font-semibold text-[#F5F5F5]">
            Adicionar da biblioteca
          </h2>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            Toque em + para incluir na ficha atual.
          </p>
          <div className="mt-4 max-h-[520px] space-y-2 overflow-y-auto pr-1">
            {DEMO_EXERCISES.map((ex) => (
              <div
                key={ex.id}
                className="flex items-center justify-between gap-2 rounded-[12px] bg-[#242424] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#F5F5F5]">
                    {ex.namePt}
                  </p>
                  <p className="text-xs text-[#A1A1AA]">
                    {ex.muscleGroup} · {ex.equipment}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addExercise(ex.id)}
                  aria-label={`Adicionar ${ex.namePt}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#CDFA48] text-[#090909] hover:bg-[#d8ff66]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </Card>
      </form>
    </TrainerShell>
  );
}
