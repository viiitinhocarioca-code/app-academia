"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import {
  WorkoutBuilder,
  type InitialTemplateData,
} from "@/components/trainer/WorkoutBuilder";
import { Card } from "@/components/ui/primitives";

export default function EditTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [initialTemplate, setInitialTemplate] =
    useState<InitialTemplateData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/trainer/templates/${id}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.error ?? "Modelo não encontrado.");
        }
        return res.json();
      })
      .then(async (json) => {
        const t = json.template;
        const rawDays = Array.isArray(t.structureJson?.days)
          ? t.structureJson.days
          : [];

        // Resolve nomes dos exercícios em paralelo para exibir corretamente na edição
        const resolvedDays = await Promise.all(
          rawDays.map(
            async (
              d: {
                label: string;
                name: string;
                notes?: string | null;
                exercises?: Array<{
                  exerciseId: string;
                  sets: number;
                  repsRange: string;
                  targetLoadKg?: number | null;
                  restSeconds?: number;
                  notes?: string | null;
                }>;
              },
              dIdx: number,
            ) => {
              const exList = await Promise.all(
                (d.exercises ?? []).map(async (ex, eIdx) => {
                  const exRes = await fetch(`/api/exercises/${ex.exerciseId}`);
                  const exJson = exRes.ok ? await exRes.json() : null;
                  const detail = exJson?.exercise;
                  return {
                    uid: `tpl-ed-${dIdx}-${eIdx}`,
                    exerciseId: ex.exerciseId,
                    namePt: detail?.namePt ?? "Exercício",
                    musclePt: detail?.primaryMuscle?.namePt ?? "Geral",
                    equipmentPt: detail?.equipment?.namePt ?? "Equipamento",
                    sets: ex.sets,
                    repsRange: ex.repsRange,
                    targetLoadKg:
                      ex.targetLoadKg !== null && ex.targetLoadKg !== undefined
                        ? String(ex.targetLoadKg)
                        : "",
                    restSeconds: ex.restSeconds ?? 60,
                    notes: ex.notes ?? "",
                    media: detail?.distributableMedia ?? [],
                    instructions: detail?.instructions ?? null,
                  };
                }),
              );
              return {
                uid: `tpl-day-${dIdx}`,
                label: d.label,
                name: d.name,
                notes: d.notes ?? "",
                exercises: exList,
              };
            },
          ),
        );

        if (!active) return;
        setInitialTemplate({
          id: t.id,
          name: t.name,
          goal: t.goal,
          days:
            resolvedDays.length > 0
              ? resolvedDays
              : [
                  {
                    uid: "tpl-day-0",
                    label: "Treino A",
                    name: "Divisão principal",
                    notes: "",
                    exercises: [],
                  },
                ],
        });
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro.");
      });

    return () => {
      active = false;
    };
  }, [id]);

  return (
    <TrainerShell
      title={initialTemplate ? `Editar Modelo: ${initialTemplate.name}` : "Editar Modelo"}
      subtitle="Alterações em modelos não afetam fichas já publicadas"
    >
      <div className="mb-4">
        <Link
          href="/personal/modelos"
          className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para modelos
        </Link>
      </div>
      {error && <Card className="text-sm text-red-400">{error}</Card>}
      {!initialTemplate && !error && (
        <div className="h-64 animate-pulse rounded-[18px] bg-[#171717]" />
      )}
      {initialTemplate && <WorkoutBuilder initialTemplate={initialTemplate} />}
    </TrainerShell>
  );
}
