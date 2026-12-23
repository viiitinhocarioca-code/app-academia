"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, Moon, AlertTriangle } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { RunningDayDetailCard } from "@/components/running/RunningDayDetailCard";
import { RunningDayIndicator } from "@/components/running/RunningDayIndicator";
import { RunningSessionReportModal } from "@/components/running/RunningSessionReportModal";
import {
  formatKmPtBr,
  formatPtMonthYear,
  getMonthCalendarGrid,
  parseIsoDateParts,
  resolveDaySummary,
  WEEKDAY_LABELS_MON_FIRST,
} from "@/modules/running/calendar-utils";
import type {
  RunningScheduledWorkoutDTO,
  RunningSessionDTO,
} from "@/modules/running/contracts";

interface CalendarApiResponse {
  todayDate: string;
  startDate: string;
  endDate: string;
  periodCompletedKm?: number;
  prescriptionSummary?: {
    title: string | null;
    dailyGoalKm: number;
    weeklyGoalKm: number;
    runDaysOfWeek: number[];
    restDaysOfWeek: number[];
  } | null;
  workouts: RunningScheduledWorkoutDTO[];
  completedSessions: RunningSessionDTO[];
}

export default function RunningMonthlyPlanningPage() {
  const initialNow = new Date();
  const [viewYear, setViewYear] = useState(initialNow.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialNow.getMonth());
  const [todayDate, setTodayDate] = useState("");
  const [workouts, setWorkouts] = useState<RunningScheduledWorkoutDTO[]>([]);
  const [sessions, setSessions] = useState<RunningSessionDTO[]>([]);
  const [restDays, setRestDays] = useState<number[] | undefined>(undefined);
  const [periodCompletedKm, setPeriodCompletedKm] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [reportSession, setReportSession] = useState<RunningSessionDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const initializedMonthRef = useRef(false);

  const loadMonth = useCallback(async (year: number, monthIndex0: number, useTodayAnchor = false) => {
    setLoading(true);
    setError(null);
    try {
      const mm = String(monthIndex0 + 1).padStart(2, "0");
      const query = useTodayAnchor ? "" : `?anchorDate=${year}-${mm}-15`;
      const res = await fetch(`/api/student/running/calendar${query}`, {
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        setError("Faça login como aluno vinculado a um treinador para ver o planejamento.");
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error("Falha ao carregar planejamento mensal.");
      const data = (await res.json()) as CalendarApiResponse;
      setTodayDate(data.todayDate);
      if (useTodayAnchor && data.todayDate) {
        const parts = parseIsoDateParts(data.todayDate);
        setViewYear(parts.year);
        setViewMonth(parts.monthIndex0);
      }
      setWorkouts(data.workouts ?? []);
      setSessions(data.completedSessions ?? []);
      setRestDays(data.prescriptionSummary?.restDaysOfWeek);
      setPeriodCompletedKm(
        typeof data.periodCompletedKm === "number"
          ? data.periodCompletedKm
          : Number(
              (data.completedSessions ?? [])
                .reduce((acc, s) => acc + (s.distanceKm || 0), 0)
                .toFixed(2),
            ),
      );
    } catch {
      setError("Não foi possível carregar o planejamento deste mês.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const useToday = !initializedMonthRef.current;
    initializedMonthRef.current = true;
    const id = window.setTimeout(() => {
      void loadMonth(viewYear, viewMonth, useToday);
    }, 0);
    return () => window.clearTimeout(id);
  }, [viewYear, viewMonth, loadMonth]);

  function handlePrevMonth() {
    setSelectedDate(null);
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    setSelectedDate(null);
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  const gridCells = getMonthCalendarGrid(viewYear, viewMonth);
  const resolvedToday =
    todayDate ||
    `${initialNow.getFullYear()}-${String(initialNow.getMonth() + 1).padStart(2, "0")}-${String(initialNow.getDate()).padStart(2, "0")}`;

  const selectedSummary = selectedDate
    ? resolveDaySummary(selectedDate, {
        workouts,
        sessions,
        prescriptionRestDays: restDays,
        todayDate: resolvedToday,
      })
    : null;

  return (
    <StudentShell
      surfaceClassName="bg-[#111510]"
      containerClassName="max-w-[520px] md:max-w-[680px]"
      header={
        <div className="flex items-center gap-2">
          <Link
            href="/app/corrida"
            aria-label="Voltar para corrida"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#D0ED83] transition-colors hover:bg-[#20281D]"
          >
            <ArrowLeft className="h-6 w-6" aria-hidden="true" />
          </Link>
          <h1 className="truncate text-[22px] font-bold tracking-tight text-[#F4F5F1]">
            Planejamento
          </h1>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Navegador de mês */}
        <div className="flex items-center justify-between gap-2 rounded-[16px] bg-[#20281D] px-1.5 py-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Mês anterior"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#D0ED83] transition-colors hover:bg-white/[0.06]"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <p className="truncate text-center text-[15px] font-bold text-[#F4F5F1]">
            {formatPtMonthYear(viewYear, viewMonth)}
          </p>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Próximo mês"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#D0ED83] transition-colors hover:bg-white/[0.06]"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[14px] border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Grade mensal real (sempre disponível mesmo sem treinos agendados) */}
        <section
          aria-label={`Calendário de ${formatPtMonthYear(viewYear, viewMonth)}`}
          className="rounded-[20px] border border-white/[0.08] bg-[#121413] px-2 pb-3.5 pt-3 sm:px-3"
        >
          <div className="grid grid-cols-7 gap-0.5 pb-2 text-center">
            {WEEKDAY_LABELS_MON_FIRST.map((lbl) => (
              <span
                key={lbl}
                className="text-[10px] font-semibold tracking-[0.04em] text-[#A1A1AA]"
              >
                {lbl}
              </span>
            ))}
          </div>

          {loading ? (
            <div className="grid grid-cols-7 gap-1 py-2" aria-busy="true">
              {Array.from({ length: 35 }).map((_, i) => (
                <div
                  key={i}
                  className="mx-auto h-11 w-9 animate-pulse rounded-full bg-white/[0.05]"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-y-1">
              {gridCells.map((dateStr, idx) => {
                if (!dateStr) {
                  return <div key={`empty-${idx}`} className="min-h-[52px]" />;
                }
                const summary = resolveDaySummary(dateStr, {
                  workouts,
                  sessions,
                  prescriptionRestDays: restDays,
                  todayDate: resolvedToday,
                });
                const isSelected = selectedDate === dateStr;
                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setSelectedDate(isSelected ? null : dateStr)}
                    aria-pressed={isSelected}
                    aria-label={`${summary.dayNumber} de ${formatPtMonthYear(viewYear, viewMonth)}`}
                    className="flex min-h-[52px] min-w-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CBEF6D]"
                  >
                    <span
                      className={`flex h-12 w-10 flex-col items-center justify-center gap-1 rounded-full transition-colors ${
                        isSelected
                          ? "bg-[#CBEF6D]/10 ring-[1.8px] ring-[#CBEF6D]"
                          : summary.isToday
                            ? "ring-1 ring-[#CBEF6D]/45"
                            : "hover:bg-white/[0.04]"
                      }`}
                    >
                      <span
                        className={`text-[13px] font-bold leading-none tabular-nums ${
                          isSelected || summary.isToday
                            ? "text-[#F5F5F5]"
                            : "text-[#E4E4E7]"
                        }`}
                      >
                        {summary.dayNumber}
                      </span>
                      <span className="flex h-3.5 items-center justify-center">
                        <RunningDayIndicator
                          status={summary.status}
                          isLocked={summary.isLocked}
                          isMissed={summary.isMissed}
                          isPartial={summary.isPartial}
                        />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Legenda compacta e responsiva */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-white/[0.08] pt-3 text-[11px] text-[#B4B4BC]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-[#CBEF6D]" />
              Treino
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Moon className="h-3 w-3 text-[#60A5FA]" fill="#60A5FA" aria-hidden="true" />
              Descanso
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-3 w-3 items-center justify-center rounded-full border-[1.5px] border-[#CBEF6D]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#CBEF6D]" />
              </span>
              Realizado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-[2px] w-2.5 rounded-full bg-white/25" />
              Livre
            </span>
          </div>
        </section>

        {/* Detalhes exibidos SOMENTE após selecionar uma data */}
        {selectedSummary ? (
          <RunningDayDetailCard
            summary={selectedSummary}
            dateFormat="short"
            prepareHrefPrefix="/app/corrida"
            onViewSessionReport={(s) => setReportSession(s)}
          />
        ) : (
          <p className="px-2 py-1 text-center text-xs text-[#71717A]">
            Selecione uma data no calendário para ver o treino programado ou atividade realizada.
          </p>
        )}

        {/* Resumo mensal compacto */}
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-white/[0.08] pt-3.5">
          <p className="text-sm text-[#A1A1AA]">
            <strong className="text-[17px] font-extrabold tabular-nums text-[#F5F5F5]">
              {formatKmPtBr(periodCompletedKm)} km
            </strong>{" "}
            realizados
          </p>
          <p className="text-xs tabular-nums text-[#A1A1AA]">
            {sessions.length} {sessions.length === 1 ? "atividade" : "atividades"}
          </p>
        </div>
      </div>

      {reportSession && (
        <RunningSessionReportModal
          session={reportSession}
          onClose={() => setReportSession(null)}
        />
      )}
    </StudentShell>
  );
}
