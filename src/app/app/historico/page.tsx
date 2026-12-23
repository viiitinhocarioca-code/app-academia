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
      surfaceClassName="bg-[#101211]"
      containerClassName="max-w-[540px] md:max-w-[700px]"
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/app/treinos"
              aria-label="Voltar para Treinos"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#30352E] bg-[#1B1E1B] text-[#F4F5F0]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-[24px] font-bold leading-tight text-[#F4F5F0]">
                Histórico
              </h1>
              <p className="truncate text-[13px] text-[#A7ADA6]">Seus treinos registrados</p>
            </div>
          </div>
          <Link
            href="/app/evolucao"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-[#30352E] bg-[#1B1E1B] px-4 text-[13px] font-semibold text-[#CEF07B]"
          >
            Ver evolução ›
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
