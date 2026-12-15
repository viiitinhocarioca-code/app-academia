"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, History, LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { DEMO_STUDENT } from "@/data/demo";

export default function StudentProfilePage() {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <StudentShell
      header={
        <h1 className="text-xl font-bold tracking-tight text-[#F5F5F5]">
          Perfil
        </h1>
      }
    >
      <div className="space-y-4">
        {/* Identidade do aluno */}
        <Card padding="lg">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#CDFA48] text-xl font-bold text-[#090909]">
              {DEMO_STUDENT.firstName[0]}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-[#F5F5F5]">
                {DEMO_STUDENT.name}
              </h2>
              <p className="truncate text-xs text-[#A1A1AA]">
                {DEMO_STUDENT.email}
              </p>
              <div className="mt-2">
                <Badge tone="accent">{DEMO_STUDENT.goal}</Badge>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-[12px] bg-[#242424] p-3 text-center">
              <p className="text-[11px] text-[#A1A1AA]">Altura</p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-[#F5F5F5]">
                {DEMO_STUDENT.heightCm} cm
              </p>
            </div>
            <div className="rounded-[12px] bg-[#242424] p-3 text-center">
              <p className="text-[11px] text-[#A1A1AA]">Peso atual</p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-[#CDFA48]">
                {DEMO_STUDENT.weightKg} kg
              </p>
            </div>
            <div className="rounded-[12px] bg-[#242424] p-3 text-center">
              <p className="text-[11px] text-[#A1A1AA]">Meta semanal</p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-[#F5F5F5]">
                {DEMO_STUDENT.weeklyGoal}x
              </p>
            </div>
          </div>
        </Card>

        {/* Personal Trainer Responsável */}
        <Card padding="md">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#242424] text-[#CDFA48]">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-[#A1A1AA]">Personal responsável</p>
                <p className="text-sm font-semibold text-[#F5F5F5]">
                  {DEMO_STUDENT.trainer.name}
                </p>
                <p className="text-xs text-[#A1A1AA]">
                  {DEMO_STUDENT.trainer.cref} · {DEMO_STUDENT.trainer.brandName}
                </p>
              </div>
            </div>
            <Badge tone="success">Ativo</Badge>
          </div>
        </Card>

        {/* Atalhos de conta e privacidade */}
        <Card padding="sm" className="space-y-1">
          <Link
            href="/app/historico"
            className="flex min-h-[48px] items-center justify-between rounded-[12px] px-3 text-sm font-medium text-[#F5F5F5] hover:bg-[#242424]"
          >
            <span className="flex items-center gap-2.5">
              <History className="h-4 w-4 text-[#CDFA48]" />
              Histórico completo de treinos
            </span>
          </Link>
          <Link
            href="/app/evolucao"
            className="flex min-h-[48px] items-center justify-between rounded-[12px] px-3 text-sm font-medium text-[#F5F5F5] hover:bg-[#242424]"
          >
            <span className="flex items-center gap-2.5">
              <Award className="h-4 w-4 text-[#CDFA48]" />
              Recordes pessoais
            </span>
          </Link>
          <div className="flex min-h-[48px] items-center justify-between rounded-[12px] px-3 text-sm text-[#A1A1AA]">
            <span className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Consentimento LGPD ativo
            </span>
            <span className="text-xs text-emerald-400">Verificado</span>
          </div>
        </Card>

        <Button
          variant="danger"
          size="lg"
          fullWidth
          loading={loggingOut}
          onClick={handleLogout}
        >
          <LogOut className="h-4 w-4" />
          Sair da conta
        </Button>
      </div>
    </StudentShell>
  );
}
