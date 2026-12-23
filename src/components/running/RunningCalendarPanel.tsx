"use client";

import Link from "next/link";
import { ChevronRight, Footprints, Trophy } from "lucide-react";
import {
  formatKmPtBr,
  getMondayWeekDates,
  resolveDaySummary,
  WEEKDAY_LABELS_MON_FIRST,
} from "@/modules/running/calendar-utils";
import type {
  RunningRaceGoalDTO,
  RunningScheduledWorkoutDTO,
  RunningSessionDTO,
} from "@/modules/running/contracts";
import { RunningDayDetailCard } from "./RunningDayDetailCard";
import { RunningDayIndicator } from "./RunningDayIndicator";

interface RunningCalendarPanelProps {
  todayDate: string;
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  workouts: RunningScheduledWorkoutDTO[];
  completedSessions: RunningSessionDTO[];
  prescriptionRestDays?: number[];
  raceGoals: RunningRaceGoalDTO[];
  onPrepareWorkout: (w: RunningScheduledWorkoutDTO) => void;
  onViewSessionReport: (s: RunningSessionDTO) => void;
  onStartFreeRun: () => void;
  todayCompletedKm: number;
  todayTargetKm: number;
  todayProgressPercent: number;
  weeklyCompletedKm: number;
  weeklyTargetKm: number;
}

export function RunningCalendarPanel({
  todayDate,
  selectedDate,
  onSelectDate,
  workouts,
  completedSessions,
  prescriptionRestDays,
  raceGoals,
  onPrepareWorkout,
  onViewSessionReport,
  onStartFreeRun,
  todayCompletedKm,
  todayTargetKm,
  todayProgressPercent,
  weeklyCompletedKm,
  weeklyTargetKm,
}: RunningCalendarPanelProps) {
  const weekDates = getMondayWeekDates(todayDate);
  const weekSummaries = weekDates.map((date) =>
    resolveDaySummary(date, {
      workouts,
      sessions: completedSessions,
      prescriptionRestDays,
      todayDate,
    }),
  );

  const selectedSummary = selectedDate
    ? resolveDaySummary(selectedDate, {
        workouts,
        sessions: completedSessions,
        prescriptionRestDays,
        todayDate,
      })
    : null;

  const nextRace = raceGoals.find((r) => r.daysRemaining >= 0) ?? null;

  return (
    <div className="space-y-3.5">
      {/* Card compacto "Minha semana" (Mobile First) */}
      <section
        aria-label="Calendário semanal de corrida"
        className="rounded-[20px] border border-white/[0.08] bg-[#161817] px-3.5 pb-4 pt-3.5 sm:px-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[16px] font-bold tracking-tight text-[#F5F5F5]">
            Minha semana
          </h2>
          <Link
            href="/app/corrida/planejamento"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-0.5 rounded-full px-2 text-xs font-bold text-[#CBEF6D] transition-opacity active:opacity-80"
          >
            Ver mês
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-2 grid grid-cols-7 gap-0.5" role="list">
          {weekSummaries.map((day, idx) => {
            const isSelected = selectedDate === day.date;
            return (
              <div key={day.date} role="listitem" className="min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectDate(isSelected ? null : day.date)}
                  aria-pressed={isSelected}
                  aria-label={`${WEEKDAY_LABELS_MON_FIRST[idx]}, dia ${day.dayNumber}`}
                  className="flex min-h-[64px] w-full flex-col items-center justify-start gap-1.5 rounded-[14px] py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CBEF6D]"
                >
                  <span
                    className={`text-[10px] font-semibold tracking-[0.04em] ${
                      day.isToday || isSelected
                        ? "text-[#F5F5F5]"
                        : "text-[#A1A1AA]"
                    }`}
                  >
                    {WEEKDAY_LABELS_MON_FIRST[idx]}
                  </span>

                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-bold tabular-nums transition-colors ${
                      isSelected
                        ? "bg-[#CBEF6D] text-[#0B0D0C]"
                        : day.isToday
                          ? "text-[#CBEF6D] ring-[1.5px] ring-[#CBEF6D]/70"
                          : "text-[#F5F5F5]"
                    }`}
                  >
                    {day.dayNumber}
                  </span>

                  <span className="flex h-3.5 items-center justify-center">
                    <RunningDayIndicator
                      status={day.status}
                      isLocked={day.isLocked}
                      isMissed={day.isMissed}
                      isPartial={day.isPartial}
                    />
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Detalhes do dia exibidos SOMENTE após selecionar uma data */}
      {selectedSummary ? (
        <RunningDayDetailCard
          summary={selectedSummary}
          dateFormat="full"
          onPrepareWorkout={onPrepareWorkout}
          onViewSessionReport={onViewSessionReport}
        />
      ) : (
        <p className="px-2 py-1 text-center text-xs text-[#71717A]">
          Toque em uma data acima para ver os detalhes do dia.
        </p>
      )}

      {/* Botão principal Corrida livre */}
      <button
        type="button"
        onClick={onStartFreeRun}
        className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-[16px] border-[1.5px] border-[#CBEF6D] bg-[#111312] px-4 text-[15px] font-bold text-[#CBEF6D] transition-colors hover:bg-[#1B2115] active:scale-[0.99]"
      >
        <Footprints className="h-5 w-5 shrink-0" aria-hidden="true" />
        Corrida livre
      </button>

      {/* Resumo semanal e meta diária compactos (sem cards excessivos) */}
      <div className="space-y-2 border-t border-white/[0.08] pt-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="text-sm text-[#A1A1AA]">
            <strong className="text-[17px] font-extrabold tabular-nums text-[#F5F5F5]">
              {formatKmPtBr(weeklyCompletedKm)} km
            </strong>{" "}
            realizados
          </p>
          {weeklyTargetKm > 0 && (
            <p className="text-xs tabular-nums text-[#A1A1AA]">
              Meta sem.: {formatKmPtBr(weeklyTargetKm)} km
            </p>
          )}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[#A1A1AA]">Meta diária</span>
            <span className="font-semibold tabular-nums text-[#CBEF6D]">
              {formatKmPtBr(todayCompletedKm)} /{" "}
              {todayTargetKm > 0 ? `${formatKmPtBr(todayTargetKm)} km` : "Livre"}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-[#CBEF6D] transition-all"
              style={{ width: `${Math.min(100, Math.max(0, todayProgressPercent))}%` }}
            />
          </div>
        </div>

        {nextRace && (
          <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#A1A1AA]">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <Trophy className="h-3.5 w-3.5 shrink-0 text-[#CBEF6D]" aria-hidden="true" />
              <span className="truncate">{nextRace.raceName}</span>
            </span>
            <span className="shrink-0 font-bold tabular-nums text-[#CBEF6D]">
              {nextRace.daysRemaining}d
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
