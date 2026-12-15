"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { WorkoutBuilder } from "@/components/trainer/WorkoutBuilder";

function NewPlanInner() {
  const searchParams = useSearchParams();
  const studentId = searchParams.get("studentId") ?? undefined;
  return <WorkoutBuilder preselectedStudentId={studentId} />;
}

export default function NewWorkoutPlanPage() {
  return (
    <TrainerShell
      title="Construtor de Fichas"
      subtitle="Monte divisões, arraste exercícios e publique com versionamento seguro"
    >
      <Suspense fallback={<div className="h-48 animate-pulse rounded-[18px] bg-[#171717]" />}>
        <NewPlanInner />
      </Suspense>
    </TrainerShell>
  );
}
