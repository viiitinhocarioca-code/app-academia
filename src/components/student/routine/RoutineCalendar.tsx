"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { RoutineWeekDaySummary } from "@/modules/routine/service";

const WEEKDAY_SHORT_MON_FIRST = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const WEEKDAY_SHORT_SUN_FIRST = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function monthLabel(prefix: string): string {
  const [y, m] = prefix.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  const raw = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(dt);
  const clean = raw.replace(/\s+de\s+/i, " ");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

interface RoutineCalendarProps {
  viewMode: "daily" | "weekly" | "monthly";
  todayDate: string;
  selectedDate: string;
  weeklyCalendar: RoutineWeekDaySummary[];
  monthlyCalendar: {
    monthPrefix: string;
    days: RoutineWeekDaySummary[];
    averageCompletionPercent: number;
    activeDays: number;
  };
  onSelectDate: (date: string) => void;
  onOpenDailyDate: (date: string) => void;
}

export function RoutineCalendar({
  viewMode,
  todayDate,
  selectedDate,
  weeklyCalendar,
  monthlyCalendar,
  onSelectDate,
  onOpenDailyDate,
}: RoutineCalendarProps) {
  if (viewMode === "monthly") {
    const firstDow = monthlyCalendar.days[0]?.dayOfWeek ?? 0;
    return (
      <section aria-label="Calendário mensal" className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectDate(shiftIsoDate(selectedDate, -30))}
            aria-label="Mês anterior"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#222422] text-[#F5F5F5] hover:bg-[#2a2d2a]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="text-center">
            <h2 className="text-sm font-bold text-[#F5F5F5]">
              {monthLabel(monthlyCalendar.monthPrefix)}
            </h2>
            <p className="text-[11px] text-[#A1A1AA]">
              Média: {monthlyCalendar.averageCompletionPercent}% · {monthlyCalendar.activeDays}{" "}
              {monthlyCalendar.activeDays === 1 ? "dia ativo" : "dias ativos"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectDate(shiftIsoDate(selectedDate, 30))}
            aria-label="Próximo mês"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#222422] text-[#F5F5F5] hover:bg-[#2a2d2a]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-[#A1A1AA]">
          {WEEKDAY_SHORT_SUN_FIRST.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstDow }).map((_, idx) => (
            <div key={`pad-${idx}`} />
          ))}
          {monthlyCalendar.days.map((day) => {
            const dayNum = Number(day.localDate.slice(8, 10));
            const isSelected = day.localDate === selectedDate;
            const isToday = day.localDate === todayDate;
            const toneClass =
              day.percent >= 80
                ? "bg-[#CBEA77] text-[#0D0F0F]"
                : day.percent >= 40
                  ? "bg-[#CBEA77]/30 text-[#F5F5F5]"
                  : day.completedCount > 0
                    ? "bg-emerald-500/20 text-emerald-100"
                    : "bg-[#222422] text-[#A1A1AA]";
            return (
              <button
                key={day.localDate}
                type="button"
                onClick={() => onOpenDailyDate(day.localDate)}
                aria-label={`${day.localDate}${isToday ? " (Hoje)" : ""}, ${day.completedCount}/${day.totalCount}`}
                className={`flex h-10 w-full items-center justify-center rounded-full text-xs font-bold tabular-nums transition-transform hover:scale-105 ${toneClass} ${
                  isSelected
                    ? "ring-2 ring-[#F5F5F5]"
                    : isToday
                      ? "ring-1 ring-[#CBEA77]"
                      : ""
                }`}
              >
                {dayNum}
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Calendário semanal" className="space-y-3">
      {/* Month/Year header with circular prev/next buttons */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectDate(shiftIsoDate(selectedDate, -7))}
          aria-label="Semana anterior"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#F5F5F5] transition-colors hover:bg-[#222422]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <h2 className="text-[15px] font-bold tracking-tight text-[#F5F5F5]">
          {monthLabel(selectedDate.slice(0, 7))}
        </h2>

        <button
          type="button"
          onClick={() => onSelectDate(shiftIsoDate(selectedDate, 7))}
          aria-label="Próxima semana"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#F5F5F5] transition-colors hover:bg-[#222422]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* 7-day strip */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {weeklyCalendar.map((day, index) => {
          const isSelected = day.localDate === selectedDate;
          const isToday = day.localDate === todayDate;
          const dayNum = Number(day.localDate.slice(8, 10));
          const label = WEEKDAY_SHORT_MON_FIRST[index] ?? WEEKDAY_SHORT_SUN_FIRST[day.dayOfWeek];
          const mealsDone = day.mealsTotalCount > 0 && day.mealsDoneCount >= day.mealsTotalCount;

          return (
            <button
              key={day.localDate}
              type="button"
              onClick={() =>
                viewMode === "weekly" ? onOpenDailyDate(day.localDate) : onSelectDate(day.localDate)
              }
              aria-current={isSelected ? "date" : undefined}
              className={`flex min-h-[70px] flex-col items-center justify-between rounded-[14px] px-0.5 py-2 transition-colors ${
                isSelected
                  ? "bg-[#CBEA77] text-[#0D0F0F]"
                  : isToday
                    ? "border border-[#CBEA77]/70 bg-[#181A19] text-[#F5F5F5]"
                    : "border border-[#2D302D] bg-[#181A19] text-[#A1A1AA] hover:bg-[#222422]"
              }`}
            >
              <span
                className={`text-[10px] font-medium leading-none ${
                  isSelected ? "text-[#0D0F0F]/80" : "text-[#A1A1AA]"
                }`}
              >
                {label}
              </span>
              <span
                className={`text-sm font-bold leading-none tabular-nums sm:text-[15px] ${
                  isSelected ? "text-[#0D0F0F]" : "text-[#F5F5F5]"
                }`}
              >
                {dayNum}
              </span>
              {isToday ? (
                <span
                  className={`text-[9px] font-bold leading-none ${
                    isSelected ? "text-[#0D0F0F]" : "text-[#CBEA77]"
                  }`}
                >
                  Hoje
                </span>
              ) : (
                <span className="flex items-center gap-0.5" aria-hidden="true">
                  <span
                    className={`h-1 w-1 rounded-full ${
                      day.workoutDone
                        ? isSelected
                          ? "bg-[#0D0F0F]"
                          : "bg-[#CBEA77]"
                        : isSelected
                          ? "bg-[#0D0F0F]/25"
                          : "bg-white/20"
                    }`}
                  />
                  <span
                    className={`h-1 w-1 rounded-full ${
                      day.hydrationMet || mealsDone
                        ? isSelected
                          ? "bg-[#0D0F0F]"
                          : "bg-sky-400"
                        : isSelected
                          ? "bg-[#0D0F0F]/25"
                          : "bg-white/20"
                    }`}
                  />
                  <span
                    className={`h-1 w-1 rounded-full ${
                      day.checkInDone
                        ? isSelected
                          ? "bg-[#0D0F0F]"
                          : "bg-emerald-400"
                        : isSelected
                          ? "bg-[#0D0F0F]/25"
                          : "bg-white/20"
                    }`}
                  />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Extra weekly summary rows when viewing "Semanal" */}
      {viewMode === "weekly" && (
        <div className="divide-y divide-[#2D302D]/80 overflow-hidden rounded-[16px] border border-[#2D302D] bg-[#181A19]">
          {weeklyCalendar.map((day, idx) => {
            const label = WEEKDAY_SHORT_MON_FIRST[idx] ?? WEEKDAY_SHORT_SUN_FIRST[day.dayOfWeek];
            const isToday = day.localDate === todayDate;
            return (
              <button
                key={`row-${day.localDate}`}
                type="button"
                onClick={() => onOpenDailyDate(day.localDate)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#222422]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F5F5F5]">
                    {label} · {day.localDate.slice(8, 10)}/{day.localDate.slice(5, 7)}
                    {isToday ? " (Hoje)" : ""}
                  </p>
                  <p className="text-xs text-[#A1A1AA]">
                    {day.completedCount}/{day.totalCount} concluídas
                    {day.mealsTotalCount > 0
                      ? ` · Refeições ${day.mealsDoneCount}/${day.mealsTotalCount}`
                      : ""}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                    day.percent >= 80
                      ? "bg-[#CBEA77] text-[#0D0F0F]"
                      : day.completedCount > 0
                        ? "bg-[#CBEA77]/20 text-[#CBEA77]"
                        : "bg-[#222422] text-[#A1A1AA]"
                  }`}
                >
                  {day.totalCount > 0 ? `${day.percent}%` : "—"}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
