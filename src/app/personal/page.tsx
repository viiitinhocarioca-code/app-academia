import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ClipboardPlus,
  Dumbbell,
  UserPlus,
  Users,
} from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { Badge, Card } from "@/components/ui/primitives";
import { DEMO_EXERCISES, DEMO_TRAINER_STUDENTS } from "@/data/demo";

export default function PersonalDashboardPage() {
  const activeCount = DEMO_TRAINER_STUDENTS.filter(
    (s) => s.status !== "Pendente",
  ).length;
  const attentionStudents = DEMO_TRAINER_STUDENTS.filter(
    (s) => s.status === "Atenção",
  );
  const pendingMediaCount = DEMO_EXERCISES.filter(
    (e) => e.mediaStatus === "PENDING_AI",
  ).length;

  return (
    <TrainerShell
      title="Dashboard do Personal"
      subtitle="Visão operacional do seu ambiente multitenant · RM Performance"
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
      {/* Indicadores principais */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Alunos ativos</span>
            <Users className="h-4 w-4 text-[#CDFA48]" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[#F5F5F5]">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            1 convite aguardando ativação
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Treinos na semana</span>
            <Activity className="h-4 w-4 text-[#CDFA48]" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[#CDFA48]">
            14
          </p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Média de 85% de aderência
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Alertas de feedback</span>
            <AlertTriangle className="h-4 w-4 text-amber-300" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[#F5F5F5]">
            {attentionStudents.length}
          </p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Relato de desconforto / RPE alto
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Mídias pendentes</span>
            <Dumbbell className="h-4 w-4 text-[#CDFA48]" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[#F5F5F5]">
            {pendingMediaCount}
          </p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Exercícios para piloto visual
          </p>
        </Card>
      </div>

      {/* Alertas e Alunos Recentes */}
      <div className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <Card padding="lg">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Acompanhamento de alunos
            </h2>
            <Link
              href="/personal/alunos"
              className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[#CDFA48]"
            >
              Gerenciar todos
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {DEMO_TRAINER_STUDENTS.map((st) => (
              <div
                key={st.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[#242424] px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[#F5F5F5]">
                      {st.name}
                    </p>
                    <Badge
                      tone={
                        st.status === "Ativo"
                          ? "success"
                          : st.status === "Atenção"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {st.status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-[#A1A1AA]">
                    {st.activePlan} · {st.lastWorkoutLabel}
                  </p>
                  {st.alertMessage && (
                    <p className="mt-1 text-xs text-amber-300">
                      {st.alertMessage}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="tabular-nums text-sm font-bold text-[#CDFA48]">
                    {st.adherencePercent}%
                  </p>
                  <p className="text-[11px] text-[#A1A1AA]">aderência</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card padding="lg" className="space-y-3">
          <h2 className="text-base font-semibold text-[#F5F5F5]">
            Ações rápidas
          </h2>
          <Link
            href="/personal/alunos"
            className="flex min-h-[54px] items-center justify-between rounded-[14px] bg-[#242424] px-4 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c2c2c]"
          >
            <span className="flex items-center gap-3">
              <UserPlus className="h-4 w-4 text-[#CDFA48]" />
              Convidar novo aluno
            </span>
            <ArrowRight className="h-4 w-4 text-[#A1A1AA]" />
          </Link>
          <Link
            href="/personal/fichas/nova"
            className="flex min-h-[54px] items-center justify-between rounded-[14px] bg-[#242424] px-4 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c2c2c]"
          >
            <span className="flex items-center gap-3">
              <ClipboardPlus className="h-4 w-4 text-[#CDFA48]" />
              Montar ficha de treino
            </span>
            <ArrowRight className="h-4 w-4 text-[#A1A1AA]" />
          </Link>
          <Link
            href="/personal/exercicios"
            className="flex min-h-[54px] items-center justify-between rounded-[14px] bg-[#242424] px-4 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c2c2c]"
          >
            <span className="flex items-center gap-3">
              <Dumbbell className="h-4 w-4 text-[#CDFA48]" />
              Auditar biblioteca de exercícios
            </span>
            <ArrowRight className="h-4 w-4 text-[#A1A1AA]" />
          </Link>
        </Card>
      </div>
    </TrainerShell>
  );
}
