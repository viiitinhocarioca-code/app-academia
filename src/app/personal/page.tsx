"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  ClipboardPlus,
  Dumbbell,
  UserPlus,
  Users,
} from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { TrainerAuthPrompt } from "@/components/trainer/TrainerAuthGate";
import { Badge, Card } from "@/components/ui/primitives";

interface DashboardResponse {
  indicators: {
    activeStudentsCount: number;
    pausedStudentsCount: number;
    activePlansCount: number;
    draftPlansCount: number;
    completedSessionsTotal: number;
    completedSessionsLast7Days: number;
    completedRunsTotal: number;
    completedRunsLast7Days: number;
    pendingAssessmentsCount: number;
  };
  studentsNeedingAttention: Array<{
    studentId: string;
    name: string;
    reason: string;
    severity: "high" | "medium";
  }>;
  recentActivities: Array<{
    id: string;
    type: "SESSION" | "FEEDBACK" | "INVITE";
    title: string;
    subtitle: string;
    createdAt: string;
  }>;
}

export default function PersonalDashboardPage() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);

  const [refreshTick, setRefreshTick] = useState(0);

  const reloadDashboard = useCallback(() => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/trainer/dashboard", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          setData(null);
          return;
        }
        if (res.ok) {
          const json = (await res.json()) as DashboardResponse;
          if (!cancelled) {
            setData(json);
            setNeedsAuth(false);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  return (
    <TrainerShell
      title="Dashboard do Personal"
      subtitle="Indicadores reais calculados diretamente do seu ambiente"
      action={
        <Link
          href="/personal/fichas/nova"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[#CDFA48] px-4 text-sm font-semibold text-[#090909] hover:bg-[#d8ff66]"
        >
          <ClipboardPlus className="h-4 w-4" />
          Nova ficha
        </Link>
      }
    >
      {needsAuth && <TrainerAuthPrompt onAuthenticated={reloadDashboard} />}

      {loading && !data && !needsAuth && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="h-28 animate-pulse" />
          ))}
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Alunos ativos</span>
                <Users className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="tabular-nums mt-2 text-2xl font-bold text-[#F5F5F5]">
                {data.indicators.activeStudentsCount}
              </p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                {data.indicators.pausedStudentsCount} pausado(s)
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Fichas ativas</span>
                <ClipboardCheck className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="tabular-nums mt-2 text-2xl font-bold text-[#F5F5F5]">
                {data.indicators.activePlansCount}
              </p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                {data.indicators.draftPlansCount} em rascunho
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Treinos realizados</span>
                <Activity className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="tabular-nums mt-2 text-2xl font-bold text-[#CDFA48]">
                {data.indicators.completedSessionsTotal}
              </p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                {data.indicators.completedSessionsLast7Days} nos últimos 7 dias
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Precisam de atenção</span>
                <AlertTriangle className="h-4 w-4 text-amber-300" />
              </div>
              <p className="tabular-nums mt-2 text-2xl font-bold text-[#F5F5F5]">
                {data.studentsNeedingAttention.length}
              </p>
              <Link
                href="/personal/retencao"
                className="mt-1 inline-flex items-center gap-1 text-xs text-[#CDFA48] hover:underline"
              >
                Abrir CRM de Retenção →
              </Link>
            </Card>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Corridas realizadas</span>
                <Activity className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="tabular-nums mt-2 text-2xl font-bold text-[#F5F5F5]">
                {data.indicators.completedRunsTotal}
              </p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                {data.indicators.completedRunsLast7Days} nos últimos 7 dias
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Avaliações pendentes</span>
                <ClipboardCheck className="h-4 w-4 text-amber-300" />
              </div>
              <p className="tabular-nums mt-2 text-2xl font-bold text-[#F5F5F5]">
                {data.indicators.pendingAssessmentsCount}
              </p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                Rascunhos físicos + agendamentos pendentes
              </p>
            </Card>
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <Card padding="lg">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#F5F5F5]">
                  Alunos que precisam de acompanhamento
                </h2>
                <Link
                  href="/personal/alunos"
                  className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[#CDFA48]"
                >
                  Ver todos
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {data.studentsNeedingAttention.length === 0 ? (
                <p className="mt-4 rounded-[12px] bg-[#242424] p-4 text-sm text-[#A1A1AA]">
                  Nenhum alerta pendente entre seus alunos ativos no momento.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {data.studentsNeedingAttention.map((item) => (
                    <Link
                      key={item.studentId}
                      href={`/personal/alunos/${item.studentId}`}
                      className="flex items-center justify-between gap-3 rounded-[14px] bg-[#242424] px-4 py-3 hover:bg-[#2c2c2c]"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-[#F5F5F5]">
                            {item.name}
                          </p>
                          <Badge
                            tone={item.severity === "high" ? "danger" : "warning"}
                          >
                            {item.severity === "high" ? "Prioritário" : "Atenção"}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-[#A1A1AA]">
                          {item.reason}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#A1A1AA]" />
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <div className="space-y-5">
              <Card padding="lg">
                <h2 className="text-base font-semibold text-[#F5F5F5]">
                  Atividades recentes
                </h2>
                {data.recentActivities.length === 0 ? (
                  <p className="mt-3 text-sm text-[#A1A1AA]">
                    Sem atividades registradas ainda.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {data.recentActivities.map((act) => (
                      <div
                        key={act.id}
                        className="rounded-[12px] bg-[#242424] px-3.5 py-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium text-[#F5F5F5]">
                            {act.title}
                          </p>
                          <span className="text-[11px] text-[#A1A1AA]">
                            {new Date(act.createdAt).toLocaleDateString("pt-BR")}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#A1A1AA]">
                          {act.subtitle}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card padding="md" className="space-y-2">
                <Link
                  href="/personal/alunos"
                  className="flex min-h-[48px] items-center justify-between rounded-[12px] bg-[#242424] px-4 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c2c2c]"
                >
                  <span className="flex items-center gap-2.5">
                    <UserPlus className="h-4 w-4 text-[#CDFA48]" />
                    Gerenciar ou cadastrar aluno
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#A1A1AA]" />
                </Link>
                <Link
                  href="/personal/exercicios"
                  className="flex min-h-[48px] items-center justify-between rounded-[12px] bg-[#242424] px-4 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c2c2c]"
                >
                  <span className="flex items-center gap-2.5">
                    <Dumbbell className="h-4 w-4 text-[#CDFA48]" />
                    Explorar 1.300+ exercícios
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#A1A1AA]" />
                </Link>
              </Card>
            </div>
          </div>
        </>
      )}
    </TrainerShell>
  );
}
