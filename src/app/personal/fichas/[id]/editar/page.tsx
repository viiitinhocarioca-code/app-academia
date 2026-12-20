"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import {
  WorkoutBuilder,
  type InitialPlanData,
} from "@/components/trainer/WorkoutBuilder";
import { Card } from "@/components/ui/primitives";

export default function EditWorkoutPlanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [initialPlan, setInitialPlan] = useState<InitialPlanData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/trainer/plans/${id}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.error ?? "Não foi possível carregar a ficha.");
        }
        return res.json();
      })
      .then((json) => {
        if (!active) return;
        const p = json.plan;
        setInitialPlan({
          id: p.id,
          studentId: p.studentId,
          name: p.name,
          goal: p.goal,
          status: p.status,
          version: p.version,
          endsAt: p.endsAt,
          days: p.days.map(
            (d: {
              id: string;
              label: string;
              name: string;
              notes: string | null;
              exercises: Array<{
                id: string;
                exerciseId: string;
                sets: number;
                repsRange: string;
                targetLoadKg: number | null;
                restSeconds: number;
                notes: string | null;
                exercise: {
                  namePt: string;
                  instructions: string | null;
                  primaryMuscle: { namePt: string };
                  equipment: { namePt: string };
                };
                alternativeExerciseIds: string[];
              } & import("@/modules/biomechanics/prescription").AdvancedPrescription>;
            }) => ({
              uid: d.id,
              label: d.label,
              name: d.name,
              notes: d.notes ?? "",
              exercises: d.exercises.map((ex) => ({
                uid: ex.id,
                trainingMethod: ex.trainingMethod,
                methodConfigJson: ex.methodConfigJson,
                blockId: ex.blockId,
                allowReorder: ex.allowReorder,
                allowSubstitution: ex.allowSubstitution,
                blockedAlternativeIds: ex.blockedAlternativeIds,
                alternativeExerciseIds: ex.alternativeExerciseIds,
                alternativeConfigsJson: ex.alternativeConfigsJson ?? [],
                exerciseId: ex.exerciseId,
                namePt: ex.exercise.namePt,
                musclePt: ex.exercise.primaryMuscle.namePt,
                equipmentPt: ex.exercise.equipment.namePt,
                sets: ex.sets,
                repsRange: ex.repsRange,
                targetLoadKg:
                  ex.targetLoadKg !== null && ex.targetLoadKg !== undefined
                    ? String(ex.targetLoadKg)
                    : "",
                restSeconds: ex.restSeconds,
                notes: ex.notes ?? "",
                media: [],
                instructions: ex.exercise.instructions,
              })),
            }),
          ),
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
      title={initialPlan ? `Editar: ${initialPlan.name}` : "Editar Ficha"}
      subtitle="Alterações em fichas publicadas incrementam a versão e preservam o histórico"
    >
      <div className="mb-4">
        <Link
          href="/personal/alunos"
          className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para alunos
        </Link>
      </div>
      {error && <Card className="text-sm text-red-400">{error}</Card>}
      {!initialPlan && !error && (
        <div className="h-64 animate-pulse rounded-[18px] bg-[#171717]" />
      )}
      {initialPlan && <WorkoutBuilder initialPlan={initialPlan} />}
    </TrainerShell>
  );
}
