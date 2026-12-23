"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { WorkoutHistoryPanel } from "@/components/student/treinos/WorkoutHistoryPanel";

export default function StudentHistoryPage() {
  const [authRetryKey, setAuthRetryKey] = useState(0);
  const [needsAuth] = useState(false);

  return (
    <StudentShell
      surfaceClassName="bg-[#0E1110]"
      containerClassName="max-w-[540px] md:max-w-[700px]"
      header={
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/app/treinos?tab=historico"
              aria-label="Voltar para Treinos"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#303730] bg-[#1A1D1A] text-[#F4F5F1]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
            <h1 className="truncate text-lg font-bold text-[#F4F5F1]">
              Histórico de Treinos
            </h1>
          </div>
          <Link href="/app/evolucao" className="text-xs font-semibold text-[#CCEC7D]">
            Ver evolução
          </Link>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={() => setAuthRetryKey((k) => k + 1)} />
      ) : (
        <WorkoutHistoryPanel key={authRetryKey} />
      )}
    </StudentShell>
  );
}
