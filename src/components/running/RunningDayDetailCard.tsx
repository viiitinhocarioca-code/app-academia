"use client";

import Link from "next/link";
import {
  CalendarX2,
  CheckCircle2,
  Clock,
  Lock,
  Moon,
  Play,
  ChevronRight,
} from "lucide-react";
import {
  formatKmPtBr,
  formatPtDayMonth,
  formatPtFullDate,
  type CalendarDaySummary,
} from "@/modules/running/calendar-utils";
import {
  computePaceSecPerKm,
  formatDurationClock,
  formatPace,
  getRunningWorkoutTypeLabel,
  type RunningScheduledWorkoutDTO,
  type RunningSessionDTO,
} from "@/modules/running/contracts";

interface RunningDayDetailCardProps {
  summary: CalendarDaySummary;
  dateFormat?: "full" | "short";
  onPrepareWorkout?: (w: RunningScheduledWorkoutDTO) => void;
  prepareHrefPrefix?: string;
  onViewSessionReport?: (s: RunningSessionDTO) => void;
}

export function RunningDayDetailCard({
  summary,
  dateFormat = "full",
  onPrepareWorkout,
  prepareHrefPrefix,
  onViewSessionReport,
}: RunningDayDetailCardProps) {
  const heading =
    dateFormat === "full"
      ? formatPtFullDate(summary.date)
      : formatPtDayMonth(summary.date);

  const nonRestWorkouts = summary.workouts.filter(
    (w) => !w.isRestDay && w.status !== "REST",
  );
  const restWorkout = summary.workouts.find(
    (w) => w.isRestDay || w.status === "REST",
  );

  return (
    <section
      aria-label={`Detalhes de ${heading}`}
      className="rounded-[18px] border border-white/[0.08] bg-[#161817] p-4"
    >
      <h3 className="text-[15px] font-bold leading-snug text-[#F5F5F5]">
        {heading}
      </h3>

      <div className="mt-3 border-t border-white/[0.06] pt-3">
        {summary.status === "REST" && nonRestWorkouts.length === 0 && summary.sessions.length === 0 ? (
          <div className="flex items-center gap-3.5 py-1">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#60A5FA]/10">
              <Moon
                className="h-5 w-5 text-[#60A5FA]"
                fill="#60A5FA"
                strokeWidth={1.6}
                aria-hidden="true"
              />
            </div>
            <div className="h-9 w-px shrink-0 bg-white/10" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold leading-tight text-[#F5F5F5]">
                Descanso programado
              </p>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                {restWorkout?.notes || "Orientado pela assessoria"}
              </p>
            </div>
          </div>
        ) : summary.status === "EMPTY" ? (
          <div className="flex items-center gap-3.5 py-1">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.05]">
              <CalendarX2 className="h-5 w-5 text-[#71717A]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#E4E4E7]">
                Sem treino programado
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">
                Nenhum treino agendado para esta data. Você pode iniciar uma corrida livre.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Treinos prescritos */}
            {nonRestWorkouts.map((w, idx) => {
              const isMissed =
                w.status === "MISSED" ||
                (summary.sessions.length === 0 &&
                  w.scheduledDate <
                    (summary.isToday ? summary.date : "9999-12-31") &&
                  w.status === "SCHEDULED");
              const isCompleted = w.status === "COMPLETED";
              const isPartial = w.status === "PARTIAL";

              return (
                <div
                  key={w.id}
                  className={idx > 0 ? "border-t border-white/[0.06] pt-3" : ""}
                >
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#CBEF6D]/15 px-2.5 py-0.5 font-semibold text-[#CBEF6D]">
                      {getRunningWorkoutTypeLabel(w.workoutType)}
                    </span>
                    {w.isLocked && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-300">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Bloqueado
                      </span>
                    )}
                    {isPartial && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-300">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Parcial
                      </span>
                    )}
                    {!isCompleted && !isPartial && !w.isLocked && isMissed && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 font-semibold text-red-300">
                        Não registrado
                      </span>
                    )}
                    {isCompleted && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#CBEF6D]/15 px-2 py-0.5 font-semibold text-[#CBEF6D]">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Realizado
                      </span>
                    )}
                  </div>

                  <p className="mt-1.5 break-words text-[15px] font-bold leading-snug text-[#F5F5F5]">
                    {w.title}
                  </p>

                  <p className="mt-1 text-xs tabular-nums text-[#B4B4BC]">
                    {w.targetDistanceKm ? `${formatKmPtBr(w.targetDistanceKm)} km` : ""}
                    {w.targetDistanceKm && w.estimatedDurationSec ? " · " : ""}
                    {w.estimatedDurationSec
                      ? formatDurationClock(w.estimatedDurationSec)
                      : ""}
                    {w.targetPaceSecPerKm
                      ? ` · Pace ${formatPace(w.targetPaceSecPerKm)}`
                      : ""}
                  </p>

                  {w.goal && (
                    <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                      {w.goal}
                    </p>
                  )}

                  {w.isLocked ? (
                    <p className="mt-2.5 text-[11px] text-amber-200/90">
                      Liberação programada pela assessoria
                      {w.lockedUntilDate
                        ? ` em ${w.lockedUntilDate.slice(8, 10)}/${w.lockedUntilDate.slice(5, 7)}`
                        : ""}
                      .
                    </p>
                  ) : !isCompleted && (onPrepareWorkout || prepareHrefPrefix) ? (
                    prepareHrefPrefix ? (
                      <Link
                        href={`${prepareHrefPrefix}?workoutId=${encodeURIComponent(w.id)}`}
                        className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#CBEF6D] px-4 text-sm font-extrabold text-[#0B0D0C] transition-opacity active:opacity-90"
                      >
                        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        Preparar treino
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPrepareWorkout?.(w)}
                        className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#CBEF6D] px-4 text-sm font-extrabold text-[#0B0D0C] transition-opacity active:opacity-90"
                      >
                        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        Preparar treino
                      </button>
                    )
                  ) : null}
                </div>
              );
            })}

            {/* Sessões concluídas na data */}
            {summary.sessions.map((s, idx) => {
              const pace = computePaceSecPerKm(s.distanceKm, s.durationSeconds);
              const showDivider = nonRestWorkouts.length > 0 || idx > 0;
              return (
                <div
                  key={s.id}
                  className={showDivider ? "border-t border-white/[0.06] pt-3" : ""}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-[#CBEF6D]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Atividade concluída
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold tabular-nums text-[#F5F5F5]">
                        {formatKmPtBr(s.distanceKm)} km · {formatDurationClock(s.durationSeconds)}
                      </p>
                      <p className="mt-0.5 text-[11px] tabular-nums text-[#A1A1AA]">
                        {s.environment === "TREADMILL" ? "Esteira" : "Rua"} · Pace{" "}
                        {formatPace(pace)}
                      </p>
                    </div>
                    {onViewSessionReport && (
                      <button
                        type="button"
                        onClick={() => onViewSessionReport(s)}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full border border-white/15 bg-[#1D201E] px-3.5 text-xs font-semibold text-[#F5F5F5]"
                      >
                        Ver relatório
                        <ChevronRight className="h-3.5 w-3.5 text-[#CBEF6D]" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
