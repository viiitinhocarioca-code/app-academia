import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  Dumbbell,
  Flame,
  History,
  Play,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Card, ProgressBar } from "@/components/ui/primitives";
import {
  DEMO_SESSIONS,
  DEMO_STUDENT,
  DEMO_WORKOUT_DAYS,
} from "@/data/demo";

export default function StudentHomePage() {
  const todayWorkout = DEMO_WORKOUT_DAYS[0];
  const lastSession = DEMO_SESSIONS[0];
  const weekDays = [
    { label: "S", done: true },
    { label: "T", done: true },
    { label: "Q", done: false },
    { label: "Q", done: true },
    { label: "S", done: false },
    { label: "S", done: false },
    { label: "D", done: false },
  ];

  return (
    <StudentShell>
      {/* Cabeçalho direto do aluno */}
      <div className="flex items-center justify-between pt-2">
        <div>
          <p className="text-sm text-[#A1A1AA]">Bom treino hoje,</p>
          <h1 className="text-2xl font-bold tracking-tight text-[#F5F5F5]">
            {DEMO_STUDENT.firstName}
          </h1>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-3 py-1.5 text-xs font-semibold text-[#CDFA48]">
          <Flame className="h-4 w-4 fill-current" />
          <span className="tabular-nums">{DEMO_STUDENT.streakDays} dias</span>
        </div>
      </div>

      {/* Card Hero — Treino de Hoje (visual fitness estratégico + CTA de 1 toque) */}
      <section className="mt-5">
        <div className="relative overflow-hidden rounded-[24px] border border-[#CDFA48]/25 bg-[#171717] p-5">
          {/* Elemento visual geométrico sutil de performance */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-[#CDFA48]/10 blur-2xl"
          />

          <div className="relative flex items-center justify-between gap-2">
            <Badge tone="accent">Treino do dia</Badge>
            <span className="flex items-center gap-1 text-xs text-[#A1A1AA]">
              <Clock className="h-3.5 w-3.5" />
              ~{todayWorkout.estimatedMinutes} min
            </span>
          </div>

          <h2 className="relative mt-3 text-2xl font-bold tracking-tight text-[#F5F5F5]">
            {todayWorkout.label} · {todayWorkout.title}
          </h2>
          <p className="relative mt-1 text-sm text-[#A1A1AA]">
            {todayWorkout.subtitle}
          </p>

          <div className="relative mt-4 flex flex-wrap gap-2">
            {todayWorkout.muscles.map((muscle) => (
              <span
                key={muscle}
                className="rounded-full bg-[#242424] px-3 py-1 text-xs font-medium text-[#F5F5F5]"
              >
                {muscle}
              </span>
            ))}
          </div>

          <div className="relative mt-5 grid grid-cols-[1fr_auto] gap-2.5">
            <Link
              href={`/app/treinos/${todayWorkout.id}/executar`}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[14px] bg-[#CDFA48] px-5 text-base font-semibold text-[#090909] transition-colors hover:bg-[#d8ff66] active:bg-[#b7e235]"
            >
              <Play className="h-4 w-4 fill-current" />
              Iniciar Treino A
            </Link>
            <Link
              href={`/app/treinos/${todayWorkout.id}`}
              className="inline-flex min-h-[52px] items-center justify-center rounded-[14px] border border-white/10 bg-[#242424] px-4 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c2c2c]"
            >
              Ver ficha
            </Link>
          </div>
        </div>
      </section>

      {/* Consistência Semanal */}
      <section className="mt-5">
        <Card>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-[#CDFA48]" />
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Meta da semana
              </h2>
            </div>
            <span className="tabular-nums text-xs font-semibold text-[#CDFA48]">
              {DEMO_STUDENT.weeklyDone} de {DEMO_STUDENT.weeklyGoal} treinos
            </span>
          </div>

          <div className="mt-3">
            <ProgressBar value={DEMO_STUDENT.weeklyDone} max={DEMO_STUDENT.weeklyGoal} />
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1.5">
            {weekDays.map((day, idx) => (
              <div
                key={idx}
                className={`flex h-10 flex-col items-center justify-center rounded-[12px] text-xs font-semibold ${
                  day.done
                    ? "bg-[#CDFA48] text-[#090909]"
                    : "bg-[#242424] text-[#A1A1AA]"
                }`}
              >
                {day.label}
              </div>
            ))}
          </div>
        </Card>
      </section>

      {/* Próximas Fichas & Último Treino */}
      <section className="mt-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#F5F5F5]">
            Suas fichas ativas
          </h2>
          <Link
            href="/app/treinos"
            className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[#CDFA48]"
          >
            Ver todas
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="space-y-2.5">
          {DEMO_WORKOUT_DAYS.slice(1).map((day) => (
            <Link
              key={day.id}
              href={`/app/treinos/${day.id}`}
              className="flex min-h-[68px] items-center justify-between rounded-[16px] border border-white/[0.08] bg-[#171717] px-4 py-3 transition-colors hover:bg-[#242424]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#242424] text-[#CDFA48]">
                  <Dumbbell className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">
                    {day.label} · {day.title}
                  </p>
                  <p className="text-xs text-[#A1A1AA]">
                    {day.exercises.length} exercícios · {day.lastDoneLabel}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#A1A1AA]" />
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-5">
        <Link
          href="/app/historico"
          className="flex items-center justify-between rounded-[16px] border border-white/[0.08] bg-[#171717] p-4 transition-colors hover:bg-[#242424]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#242424] text-[#F5F5F5]">
              <History className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs text-[#A1A1AA]">Último treino concluído</p>
              <p className="text-sm font-semibold text-[#F5F5F5]">
                {lastSession.dayLabel} · {lastSession.highlight}
              </p>
            </div>
          </div>
          <span className="tabular-nums text-xs font-medium text-[#CDFA48]">
            {lastSession.totalVolumeKg.toLocaleString("pt-BR")} kg
          </span>
        </Link>
      </section>
    </StudentShell>
  );
}
