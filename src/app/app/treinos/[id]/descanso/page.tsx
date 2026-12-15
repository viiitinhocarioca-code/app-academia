"use client";

import React, { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { RestTimer } from "@/components/workout/RestTimer";
import { getExerciseById, getWorkoutDayById } from "@/data/demo";

export default function RestTimerScreen({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const day = getWorkoutDayById(id);
  const firstPrescription = day?.exercises[0];
  const firstExercise = firstPrescription
    ? getExerciseById(firstPrescription.exerciseId)
    : undefined;

  return (
    <StudentShell
      hideBottomNav
      header={
        <div className="flex items-center justify-between">
          <Link
            href={`/app/treinos/${id}/executar`}
            className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar ao treino
          </Link>
          <span className="text-xs font-semibold text-[#CDFA48]">
            {day?.label ?? "Descanso"}
          </span>
        </div>
      }
    >
      <div className="py-4">
        <h1 className="mb-4 text-xl font-bold tracking-tight text-[#F5F5F5]">
          Cronômetro de descanso
        </h1>
        <RestTimer
          initialSeconds={firstPrescription?.restSeconds ?? 90}
          nextLabel={
            firstExercise
              ? `${firstExercise.namePt} · ${firstPrescription?.sets}×${firstPrescription?.repsRange}`
              : "Próxima série do treino"
          }
          onSkip={() => router.push(`/app/treinos/${id}/executar`)}
        />
      </div>
    </StudentShell>
  );
}
