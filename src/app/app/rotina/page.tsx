"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Droplets,
  Dumbbell,
  Footprints,
  Moon,
  Stethoscope,
  Utensils,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Card, ProgressBar } from "@/components/ui/primitives";
import type {
  RoutineUnifiedActivity,
  StudentRoutineDashboardData,
} from "@/modules/routine/service";

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function categoryIcon(category: RoutineUnifiedActivity["category"]) {
  switch (category) {
    case "WORKOUT":
      return <Dumbbell className="h-4 w-4 text-[#CDFA48]" />;
    case "RUNNING":
      return <Footprints className="h-4 w-4 text-[#CDFA48]" />;
    case "HYDRATION":
      return <Droplets className="h-4 w-4 text-sky-400" />;
    case "PHYSICAL_ASSESSMENT":
    case "REASSESSMENT":
    case "CONSULTATION":
      return <Stethoscope className="h-4 w-4 text-emerald-400" />;
    default:
      return <CalendarDays className="h-4 w-4 text-[#A1A1AA]" />;
  }
}

export default function StudentRoutinePage() {
  const [routine, setRoutine] = useState<StudentRoutineDashboardData | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRoutine = useCallback(async (targetDate?: string) => {
    try {
      const qs = targetDate ? `?date=${encodeURIComponent(targetDate)}` : "";
      const res = await fetch(`/api/student/routine${qs}`, { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setError("Faça login como aluno para visualizar sua rotina.");
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error("Falha ao carregar rotina.");
      const data = (await res.json()) as StudentRoutineDashboardData;
      setError(null);
      setRoutine(data);
    } catch {
      setError("Não foi possível carregar Minha Rotina.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadRoutine(selectedDate);
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadRoutine, selectedDate]);

  async function handleToggleItem(activity: RoutineUnifiedActivity) {
    if (!activity.scheduledItemId || busyId) return;
    setBusyId(activity.scheduledItemId);
    try {
      const nextStatus = activity.completed ? "PENDING" : "COMPLETED";
      const res = await fetch("/api/student/routine", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: activity.scheduledItemId,
          status: nextStatus,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { routine: StudentRoutineDashboardData };
        setRoutine(data.routine);
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/app"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#171717] text-[#F5F5F5]"
              aria-label="Voltar ao início"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-semibold text-[#F5F5F5]">
                Minha Rotina
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                {routine
                  ? `${routine.selectedDate}${routine.trainerName ? ` • Personal ${routine.trainerName}` : ""}`
                  : "Acompanhamento diário e semanal"}
              </p>
            </div>
          </div>

          {routine && (
            <Badge tone="accent">
              {routine.dailyProgress.completedCount}/{routine.dailyProgress.totalCount}
            </Badge>
          )}
        </div>
      }
    >
      <div className="space-y-4 py-4">
        {error && (
          <Card className="border-red-400/30 bg-red-500/10 py-3 text-sm text-red-200">
            {error}
          </Card>
        )}

        {loading && !routine ? (
          <Card className="py-12 text-center text-sm text-[#A1A1AA]">
            Organizando sua rotina diária...
          </Card>
        ) : routine ? (
          <>
            {/* Calendário Semanal */}
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedDate(shiftIsoDate(routine.selectedDate, -7))
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#202020] text-[#F5F5F5]"
                  aria-label="Semana anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedDate(routine.todayDate)}
                  className="text-xs font-semibold text-[#CDFA48]"
                >
                  {routine.selectedDate === routine.todayDate
                    ? "Hoje"
                    : "Voltar para hoje"}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSelectedDate(shiftIsoDate(routine.selectedDate, 7))
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#202020] text-[#F5F5F5]"
                  aria-label="Próxima semana"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {routine.weeklyCalendar.map((day) => {
                  const isSelected = day.localDate === routine.selectedDate;
                  const isToday = day.localDate === routine.todayDate;
                  return (
                    <button
                      key={day.localDate}
                      type="button"
                      onClick={() => setSelectedDate(day.localDate)}
                      className={`flex flex-col items-center rounded-xl border py-2 px-1 transition-colors ${
                        isSelected
                          ? "border-[#CDFA48] bg-[#CDFA48]/15 text-white"
                          : isToday
                            ? "border-white/25 bg-[#242424] text-white"
                            : "border-white/8 bg-[#181818] text-[#A1A1AA]"
                      }`}
                    >
                      <span className="text-[10px] font-medium">
                        {WEEKDAY_SHORT[day.dayOfWeek]}
                      </span>
                      <span className="mt-0.5 text-xs font-bold tabular-nums text-[#F5F5F5]">
                        {day.localDate.slice(8, 10)}
                      </span>
                      <div className="mt-1.5 flex items-center gap-0.5">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            day.workoutDone ? "bg-[#CDFA48]" : "bg-white/15"
                          }`}
                          title="Musculação"
                        />
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            day.runDone ? "bg-emerald-400" : "bg-white/15"
                          }`}
                          title="Corrida"
                        />
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            day.hydrationMet ? "bg-sky-400" : "bg-white/15"
                          }`}
                          title="Hidratação"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              <ProgressBar
                value={routine.dailyProgress.completedCount}
                max={Math.max(1, routine.dailyProgress.totalCount)}
                label={`Progresso do dia (${routine.dailyProgress.completedCount} de ${routine.dailyProgress.totalCount})`}
              />
            </Card>

            {/* Atalhos diretos Hidratação & Corrida */}
            <div className="grid grid-cols-2 gap-3">
              <Link
                href="/app/hidratacao"
                className="flex items-center gap-3 rounded-[18px] border border-sky-400/25 bg-sky-950/20 p-3.5 transition-colors hover:border-sky-400/50"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                  <Droplets className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">Hidratação</p>
                  <p className="text-[11px] text-sky-200/80">Copos e meta diária</p>
                </div>
              </Link>

              <Link
                href="/app/corrida"
                className="flex items-center gap-3 rounded-[18px] border border-[#CDFA48]/25 bg-[#1b1f12] p-3.5 transition-colors hover:border-[#CDFA48]/60"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CDFA48]/15 text-[#CDFA48]">
                  <Footprints className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">Corrida</p>
                  <p className="text-[11px] text-[#A1A1AA]">Rua ou esteira</p>
                </div>
              </Link>
            </div>

            {/* Checklist Unificado do Dia */}
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  Atividades do dia ({routine.selectedDate})
                </h2>
                <span className="text-xs text-[#A1A1AA]">
                  Integrado às sessões reais
                </span>
              </div>

              <div className="space-y-2.5">
                {routine.activities.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                      item.completed
                        ? "border-emerald-500/30 bg-emerald-500/8"
                        : item.status === "IN_PROGRESS"
                          ? "border-[#CDFA48]/40 bg-[#CDFA48]/10"
                          : "border-white/8 bg-[#202020]"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#141414]">
                        {categoryIcon(item.category)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-[#F5F5F5]">
                            {item.title}
                          </p>
                          {item.timeLabel && (
                            <Badge tone="neutral">{item.timeLabel}</Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#A1A1AA]">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {item.canToggle && item.scheduledItemId ? (
                        <button
                          type="button"
                          disabled={busyId === item.scheduledItemId}
                          onClick={() => void handleToggleItem(item)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#171717]"
                          aria-label={
                            item.completed ? "Marcar pendente" : "Concluir item"
                          }
                        >
                          {item.completed ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                          ) : (
                            <Circle className="h-5 w-5 text-[#A1A1AA]" />
                          )}
                        </button>
                      ) : (
                        <Link
                          href={item.href}
                          className={`inline-flex min-h-[38px] items-center rounded-xl px-3 text-xs font-semibold ${
                            item.completed
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-[#CDFA48] text-[#090909]"
                          }`}
                        >
                          {item.completed
                            ? "Ver"
                            : item.status === "IN_PROGRESS"
                              ? "Retomar"
                              : "Abrir"}
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Espaços estruturados para módulos futuros (Nutrição e Sono) */}
            <Card className="space-y-2.5 border-dashed border-white/15 bg-[#141414]">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Expansões programadas da rotina
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {routine.futureHabitPlaceholders.map((slot) => (
                  <div
                    key={slot.key}
                    className="flex items-start gap-2.5 rounded-xl border border-white/8 bg-[#1b1b1b] p-3"
                  >
                    {slot.key === "nutrition" ? (
                      <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-[#A1A1AA]" />
                    ) : (
                      <Moon className="mt-0.5 h-4 w-4 shrink-0 text-[#A1A1AA]" />
                    )}
                    <div>
                      <p className="text-xs font-semibold text-[#F5F5F5]">
                        {slot.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                        {slot.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </>
        ) : null}
      </div>
    </StudentShell>
  );
}
