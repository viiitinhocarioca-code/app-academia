"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  ClipboardCheck,
  ClipboardPlus,
  Users,
} from "lucide-react";
import { NutritionistShell } from "@/components/layout/NutritionistShell";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface NutriDashboardResponse {
  summary: {
    totalPatients: number;
    activePatients: number;
    inactivePatients: number;
    activePlans: number;
    expiringPlans: number;
    scheduledAppointments: number;
    pendingFollowUps: number;
  };
  upcomingAppointments: Array<{
    id: string;
    studentId: string;
    studentName: string;
    title: string;
    scheduledDate: string;
    scheduledTime: string;
    status: string;
  }>;
  attentionPatients: Array<{
    studentId: string;
    name: string;
    alerts: Array<{ category: string; label: string; detail: string }>;
  }>;
}

export default function NutriDashboardPage() {
  const [data, setData] = useState<NutriDashboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/nutritionist/dashboard", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          setError("Acesso restrito a nutricionistas aprovados.");
          return;
        }
        if (!res.ok) {
          setError("Não foi possível carregar o painel nutricional.");
          return;
        }
        setData((await res.json()) as NutriDashboardResponse);
      })
      .catch(() => setError("Falha de conexão com o servidor."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <NutritionistShell
      title="Painel Nutricional"
      subtitle="Indicadores reais de pacientes, planos alimentares e agenda"
      action={
        <Link href="/nutri/planos/novo">
          <Button size="md">
            <ClipboardPlus className="h-4 w-4" />
            Novo Plano
          </Button>
        </Link>
      }
    >
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-[18px] bg-[#171717]" />
          ))}
        </div>
      ) : error || !data ? (
        <Card padding="lg" className="space-y-3">
          <p className="text-sm text-red-300">{error ?? "Sem dados disponíveis."}</p>
          <Link href="/login">
            <Button variant="secondary" size="md">
              Ir para login
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card padding="md" className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Pacientes ativos</span>
                <Users className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="text-3xl font-bold text-[#F5F5F5]">
                {data.summary.activePatients}
              </p>
              <p className="text-xs text-[#A1A1AA]">
                {data.summary.totalPatients} cadastrados • {data.summary.inactivePatients} inativos
              </p>
            </Card>
            <Card padding="md" className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Planos publicados</span>
                <ClipboardCheck className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="text-3xl font-bold text-[#F5F5F5]">
                {data.summary.activePlans}
              </p>
              <p className="text-xs text-[#A1A1AA]">
                {data.summary.expiringPlans} vencendo em 7 dias
              </p>
            </Card>
            <Card padding="md" className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Consultas agendadas</span>
                <CalendarDays className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="text-3xl font-bold text-[#F5F5F5]">
                {data.summary.scheduledAppointments}
              </p>
              <p className="text-xs text-[#A1A1AA]">Próximos atendimentos</p>
            </Card>
            <Card padding="md" className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Precisam atenção</span>
                <AlertTriangle className="h-4 w-4 text-amber-300" />
              </div>
              <p className="text-3xl font-bold text-[#F5F5F5]">
                {data.summary.pendingFollowUps}
              </p>
              <p className="text-xs text-[#A1A1AA]">Monitoramento de retenção</p>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Próximas consultas</h2>
                <Link href="/nutri/agenda" className="text-xs text-[#CDFA48] hover:underline">
                  Ver agenda
                </Link>
              </div>
              {data.upcomingAppointments.length === 0 ? (
                <p className="text-sm text-[#A1A1AA]">
                  Nenhuma consulta futura agendada.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.upcomingAppointments.map((a) => (
                    <Link
                      key={a.id}
                      href={`/nutri/pacientes/${a.studentId}`}
                      className="flex items-center justify-between rounded-[12px] bg-[#242424] px-3.5 py-3 hover:bg-white/[0.08]"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#F5F5F5]">{a.studentName}</p>
                        <p className="text-xs text-[#A1A1AA]">{a.title}</p>
                      </div>
                      <Badge tone="accent">
                        {a.scheduledDate} • {a.scheduledTime}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Pacientes para acompanhamento</h2>
                <Link href="/nutri/retencao" className="text-xs text-[#CDFA48] hover:underline">
                  Abrir retenção
                </Link>
              </div>
              {data.attentionPatients.length === 0 ? (
                <p className="text-sm text-[#A1A1AA]">
                  Nenhum alerta ativo no momento.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.attentionPatients.map((p) => (
                    <Link
                      key={p.studentId}
                      href={`/nutri/pacientes/${p.studentId}`}
                      className="block rounded-[12px] bg-[#242424] px-3.5 py-3 hover:bg-white/[0.08]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-[#F5F5F5]">{p.name}</p>
                        <Badge tone="warning">{p.alerts.length} alerta(s)</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#A1A1AA]">
                        {p.alerts.map((al) => al.label).join(" • ")}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </NutritionistShell>
  );
}
