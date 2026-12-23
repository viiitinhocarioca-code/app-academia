"use client";

import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { RunningBottomSheet } from "./RunningBottomSheet";
import { RunningMascotImage, type MascotGender } from "./RunningMascotImage";
import {
  formatKmPtBr,
  formatPtMonthYear,
  formatPtWeekdayShort,
  formatShortDayLabel,
  getMonthCalendarGrid,
  resolveDaySummary,
  WEEKDAY_INITIALS_MON_FIRST,
} from "@/modules/running/calendar-utils";
import {
  formatDurationClock,
  formatPace,
  getRunningWorkoutTypeLabel,
  type RunningRaceGoalDTO,
  type RunningScheduledWorkoutDTO,
  type RunningSessionDTO,
} from "@/modules/running/contracts";

interface RunningTreinosTabProps {
  todayDate: string;
  viewYear: number;
  viewMonth: number;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  workouts: RunningScheduledWorkoutDTO[];
  completedSessions: RunningSessionDTO[];
  activeSession: RunningSessionDTO | null;
  liveSeconds: number;
  weeklyCompletedKm: number;
  weeklyTargetKm: number;
  raceGoals: RunningRaceGoalDTO[];
  mascotGender: MascotGender;
  onResumeActiveSession: () => void;
  onPrepareWorkout: (w: RunningScheduledWorkoutDTO) => void;
  onStartFreeRun: () => void;
  onViewSessionReport: (s: RunningSessionDTO) => void;
  onCloseCurrentAndOpenWorkout: (w: RunningScheduledWorkoutDTO) => void;
}

/**
 * Tela 01 — Treinos (V2_03_Mascote).
 * - Cartão protagonista único com mascote à direita (espaço independente).
 * - Calendário mensal SEMPRE visível (inclusive durante sessão ativa ou pausada).
 * - Não deduz descanso automaticamente de dias vazios.
 * - Agenda compacta abaixo com separadores finos.
 */
export function RunningTreinosTab({
  todayDate,
  viewYear,
  viewMonth,
  onPrevMonth,
  onNextMonth,
  selectedDate,
  onSelectDate,
  workouts,
  completedSessions,
  activeSession,
  liveSeconds,
  weeklyCompletedKm,
  weeklyTargetKm,
  raceGoals,
  mascotGender,
  onResumeActiveSession,
  onPrepareWorkout,
  onStartFreeRun,
  onViewSessionReport,
  onCloseCurrentAndOpenWorkout,
}: RunningTreinosTabProps) {
  const [conflictWorkout, setConflictWorkout] =
    useState<RunningScheduledWorkoutDTO | null>(null);

  const gridCells = useMemo(
    () => getMonthCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const selectedSummary = useMemo(
    () =>
      resolveDaySummary(selectedDate, {
        workouts,
        sessions: completedSessions,
        todayDate,
      }),
    [selectedDate, workouts, completedSessions, todayDate],
  );

  const selectedNonRest = selectedSummary.workouts.filter(
    (w) => !w.isRestDay && w.status !== "REST",
  );
  const selectedFirstWorkout = selectedNonRest[0] ?? null;
  const selectedIsRest =
    selectedNonRest.length === 0 &&
    selectedSummary.workouts.some((w) => w.isRestDay || w.status === "REST");

  const nextRace = raceGoals.find((r) => r.daysRemaining >= 0) ?? null;

  // Monta linhas reais da Agenda (sem inventar itens de exemplo)
  const agendaItems = useMemo(() => {
    const items: Array<{
      key: string;
      date: string;
      dayNum: number;
      title: string;
      subtitle: string;
      statusLabel: string;
      highlight: boolean;
      onClick: () => void;
    }> = [];

    if (activeSession) {
      items.push({
        key: `active-${activeSession.id}`,
        date: todayDate,
        dayNum: Number(todayDate.slice(8, 10)),
        title: "Corrida em andamento",
        subtitle: `${formatPtWeekdayShort(todayDate)} · ${
          activeSession.environment === "TREADMILL" ? "Esteira" : "Rua"
        }`,
        statusLabel: activeSession.status === "PAUSED" ? "Pausado" : "Ativo",
        highlight: true,
        onClick: onResumeActiveSession,
      });
    }

    // Prioriza treinos agendados/descanso da data selecionada em diante (até 6 itens reais)
    const upcomingOrSelected = workouts
      .filter((w) => w.scheduledDate >= selectedDate)
      .slice(0, activeSession ? 4 : 5);

    const sourceWorkouts =
      upcomingOrSelected.length > 0
        ? upcomingOrSelected
        : workouts.slice(-4).reverse();

    for (const w of sourceWorkouts) {
      if (activeSession && activeSession.scheduledWorkoutId === w.id) continue;
      const isRest = w.isRestDay || w.status === "REST";
      const weekday = formatPtWeekdayShort(w.scheduledDate);
      const subtitle = isRest
        ? `${weekday} · Recuperação`
        : w.targetDistanceKm
          ? `${weekday} · ${formatKmPtBr(w.targetDistanceKm)} km`
          : `${weekday} · ${getRunningWorkoutTypeLabel(w.workoutType)}`;
      const statusLabel = isRest
        ? "Descanso"
        : w.isLocked
          ? "Bloqueado"
          : w.status === "COMPLETED"
            ? "Realizado"
            : w.status === "PARTIAL"
              ? "Parcial"
              : w.status === "MISSED"
                ? "Pendente"
                : "Previsto";

      items.push({
        key: `wk-${w.id}`,
        date: w.scheduledDate,
        dayNum: Number(w.scheduledDate.slice(8, 10)),
        title: w.title,
        subtitle,
        statusLabel,
        highlight: w.scheduledDate === selectedDate,
        onClick: () => {
          onSelectDate(w.scheduledDate);
          if (isRest || w.isLocked) return;
          if (w.status === "COMPLETED") {
            const linked = completedSessions.find(
              (s) => s.scheduledWorkoutId === w.id || s.localDate === w.scheduledDate,
            );
            if (linked) {
              onViewSessionReport(linked);
              return;
            }
          }
          if (activeSession) {
            setConflictWorkout(w);
          } else {
            onPrepareWorkout(w);
          }
        },
      });
    }

    // Se houver sessão concluída na data selecionada sem workout vinculado, exibe
    for (const s of selectedSummary.sessions) {
      if (items.some((i) => i.date === s.localDate && i.statusLabel === "Realizado")) {
        continue;
      }
      items.push({
        key: `sess-${s.id}`,
        date: s.localDate,
        dayNum: Number(s.localDate.slice(8, 10)),
        title: getRunningWorkoutTypeLabel(s.workoutType),
        subtitle: `${formatPtWeekdayShort(s.localDate)} · ${formatKmPtBr(s.distanceKm, 2)} km`,
        statusLabel: "Realizado",
        highlight: true,
        onClick: () => onViewSessionReport(s),
      });
    }

    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [
    activeSession,
    todayDate,
    workouts,
    selectedDate,
    selectedSummary.sessions,
    completedSessions,
    onResumeActiveSession,
    onSelectDate,
    onViewSessionReport,
    onPrepareWorkout,
  ]);

  const agendaRangeLabel =
    agendaItems.length > 0
      ? agendaItems.length === 1
        ? formatShortDayLabel(agendaItems[0].date)
        : `${formatShortDayLabel(agendaItems[0].date).split(" ")[0]}–${formatShortDayLabel(
            agendaItems[agendaItems.length - 1].date,
          )}`
      : formatShortDayLabel(selectedDate);

  const heroPose =
    activeSession && activeSession.status === "IN_PROGRESS"
      ? "correndo"
      : "pausado";

  return (
    <div className="space-y-6">
      {/* Cartão protagonista único */}
      <section
        aria-label={activeSession ? "Sessão de corrida em andamento" : "Treino previsto"}
        className="relative flex min-h-[206px] items-center overflow-hidden rounded-[24px] bg-[#20281D] px-5 py-5 min-[375px]:min-h-[220px]"
      >
        <div className="relative z-10 w-full max-w-[60%] min-w-0 space-y-1.5 min-[360px]:max-w-[58%]">
          {activeSession ? (
            <>
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#D0ED83]">
                {activeSession.status === "PAUSED"
                  ? "SESSÃO PAUSADA"
                  : "SESSÃO EM ANDAMENTO"}
              </p>
              <h2 className="text-[22px] font-bold leading-tight text-[#F4F5F1]">
                Seu ritmo
              </h2>
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 pt-0.5">
                <span className="text-[36px] font-bold leading-none tabular-nums text-[#F4F5F1] min-[360px]:text-[40px]">
                  {formatDurationClock(liveSeconds)}
                </span>
                <span className="text-[14px] text-[#A6AFA8]">
                  {activeSession.environment === "TREADMILL" ? "Esteira" : "Rua"}
                </span>
              </div>
              <div className="pt-3">
                <button
                  type="button"
                  onClick={onResumeActiveSession}
                  className="min-h-[46px] w-full max-w-[190px] rounded-full bg-[#D0ED83] px-4 text-[14px] font-semibold text-[#111510] transition-opacity active:opacity-90"
                >
                  Retomar corrida
                </button>
              </div>
            </>
          ) : selectedFirstWorkout ? (
            <>
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#D0ED83]">
                {selectedFirstWorkout.isLocked
                  ? "BLOQUEADO"
                  : selectedFirstWorkout.status === "COMPLETED"
                    ? "CONCLUÍDO"
                    : "TREINO PREVISTO"}
              </p>
              <h2 className="break-words text-[20px] font-bold leading-tight text-[#F4F5F1]">
                {selectedFirstWorkout.title}
              </h2>
              <p className="text-[13px] tabular-nums text-[#A6AFA8]">
                {selectedFirstWorkout.targetDistanceKm
                  ? `${formatKmPtBr(selectedFirstWorkout.targetDistanceKm)} km`
                  : getRunningWorkoutTypeLabel(selectedFirstWorkout.workoutType)}
                {selectedFirstWorkout.targetPaceSecPerKm
                  ? ` · ${formatPace(selectedFirstWorkout.targetPaceSecPerKm)}`
                  : ""}
              </p>
              <div className="pt-3">
                {selectedFirstWorkout.isLocked ? (
                  <span className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#161C14] px-4 text-[13px] font-medium text-[#A6AFA8]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Libera em{" "}
                    {selectedFirstWorkout.lockedUntilDate
                      ? formatShortDayLabel(selectedFirstWorkout.lockedUntilDate)
                      : "breve"}
                  </span>
                ) : selectedFirstWorkout.status === "COMPLETED" ? (
                  <button
                    type="button"
                    onClick={() => {
                      const s = selectedSummary.sessions[0];
                      if (s) onViewSessionReport(s);
                    }}
                    className="min-h-[46px] w-full max-w-[190px] rounded-full bg-[#D0ED83] px-4 text-[14px] font-semibold text-[#111510]"
                  >
                    Ver relatório
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onPrepareWorkout(selectedFirstWorkout)}
                    className="min-h-[46px] w-full max-w-[190px] rounded-full bg-[#D0ED83] px-4 text-[14px] font-semibold text-[#111510]"
                  >
                    Iniciar corrida
                  </button>
                )}
              </div>
            </>
          ) : selectedIsRest ? (
            <>
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#A6AFA8]">
                DESCANSO
              </p>
              <h2 className="text-[22px] font-bold leading-tight text-[#F4F5F1]">
                Recuperação
              </h2>
              <p className="text-[13px] leading-relaxed text-[#A6AFA8]">
                Dia de descanso orientado pela assessoria. Consulte a agenda abaixo.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onStartFreeRun}
                  className="min-h-[44px] rounded-full border border-white/15 px-4 text-[13px] font-medium text-[#F4F5F1]"
                >
                  Corrida livre
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#D0ED83]">
                {formatShortDayLabel(selectedDate).toUpperCase()}
              </p>
              <h2 className="text-[20px] font-bold leading-tight text-[#F4F5F1]">
                Sem treino previsto
              </h2>
              <p className="text-[13px] tabular-nums text-[#A6AFA8]">
                Semana: {formatKmPtBr(weeklyCompletedKm)} km
                {weeklyTargetKm > 0 ? ` de ${formatKmPtBr(weeklyTargetKm)} km` : ""}
              </p>
              <div className="pt-3">
                <button
                  type="button"
                  onClick={onStartFreeRun}
                  className="min-h-[46px] w-full max-w-[190px] rounded-full bg-[#D0ED83] px-4 text-[14px] font-semibold text-[#111510]"
                >
                  Corrida livre
                </button>
              </div>
            </>
          )}
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-1 z-0 flex h-[192px] w-[148px] items-end justify-end min-[360px]:h-[206px] min-[360px]:w-[164px] min-[390px]:h-[214px] min-[390px]:w-[174px] sm:h-[224px] sm:w-[186px]"
        >
          <RunningMascotImage
            gender={mascotGender}
            pose={heroPose}
            priority
            sizes="(max-width: 360px) 164px, 186px"
            alt={`Mascote oficial ApexFit (${mascotGender === "female" ? "feminino" : "masculino"})`}
            className="h-full w-full object-contain object-bottom"
          />
        </div>
      </section>

      {/* Calendário mensal SEMPRE visível (inclusive durante sessão ativa/pausada) */}
      <section aria-label={`Calendário de ${formatPtMonthYear(viewYear, viewMonth)}`}>
        <div className="flex items-center justify-between gap-2 pb-3">
          <h2 className="text-[20px] font-bold tracking-tight text-[#F4F5F1]">
            {formatPtMonthYear(viewYear, viewMonth)}
          </h2>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onPrevMonth}
              aria-label="Mês anterior"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#D0ED83] hover:bg-[#20281D]"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              aria-label="Próximo mês"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#D0ED83] hover:bg-[#20281D]"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 pb-1.5 text-center">
          {WEEKDAY_INITIALS_MON_FIRST.map((lbl, idx) => (
            <span key={idx} className="text-[12px] font-medium text-[#A6AFA8]">
              {lbl}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-1">
          {gridCells.map((dateStr, idx) => {
            if (!dateStr) return <div key={`e-${idx}`} className="min-h-[44px]" />;
            const summary = resolveDaySummary(dateStr, {
              workouts,
              sessions: completedSessions,
              todayDate,
            });
            const isSelected = dateStr === selectedDate;
            const dotColor =
              summary.status === "COMPLETED"
                ? "bg-[#D0ED83]"
                : summary.status === "REST"
                  ? "bg-[#A6AFA8]"
                  : summary.status === "SCHEDULED"
                    ? "bg-[#7FA8E8]"
                    : "";

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => onSelectDate(dateStr)}
                aria-pressed={isSelected}
                aria-label={`${summary.dayNumber} de ${formatPtMonthYear(viewYear, viewMonth)}`}
                className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D0ED83]"
              >
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-[14px] tabular-nums transition-colors ${
                    isSelected
                      ? "bg-[#D0ED83] font-bold text-[#111510]"
                      : summary.isToday
                        ? "font-bold text-[#D0ED83] ring-1 ring-[#D0ED83]/60"
                        : "font-medium text-[#F4F5F1]"
                  }`}
                >
                  {summary.dayNumber}
                </span>
                <span className="flex h-2 items-center justify-center">
                  {dotColor && !isSelected && (
                    <span className={`inline-block h-1.5 w-1.5 rounded-full ${dotColor}`} />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-[12px] text-[#A6AFA8]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#D0ED83]" />
            Realizado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#A6AFA8]" />
            Descanso
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#7FA8E8]" />
            Previsto
          </span>
        </div>
      </section>

      {/* Agenda compacta com separadores finos */}
      <section aria-label="Agenda de corridas">
        <div className="flex items-baseline justify-between gap-2 pb-2">
          <h2 className="text-[20px] font-bold tracking-tight text-[#F4F5F1]">
            Agenda
          </h2>
          <span className="text-[12px] font-semibold text-[#D0ED83]">
            {agendaRangeLabel}
          </span>
        </div>

        {agendaItems.length === 0 ? (
          <p className="border-t border-white/[0.08] py-4 text-[13px] text-[#A6AFA8]">
            Nenhum treino programado para esta data.
            {nextRace
              ? ` Próxima prova: ${nextRace.raceName} (${nextRace.daysRemaining} dias).`
              : ""}
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {agendaItems.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={item.onClick}
                  className="flex min-h-[60px] w-full items-center gap-3.5 py-3 text-left transition-colors hover:bg-white/[0.02]"
                >
                  <span
                    className={`w-8 shrink-0 text-[20px] font-bold tabular-nums ${
                      item.highlight ? "text-[#D0ED83]" : "text-[#F4F5F1]"
                    }`}
                  >
                    {item.dayNum}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-[#F4F5F1]">
                      {item.title}
                    </p>
                    <p className="truncate text-[12px] text-[#A6AFA8]">
                      {item.subtitle}
                    </p>
                  </div>
                  <span className="shrink-0 text-[12px] text-[#A6AFA8]">
                    {item.statusLabel}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Modal de conflito quando há sessão aberta e o aluno toca em outro treino */}
      <RunningBottomSheet
        open={Boolean(conflictWorkout)}
        onClose={() => setConflictWorkout(null)}
        title="Já existe uma corrida aberta"
        subtitle="Evitamos duas sessões simultâneas para preservar seus registros."
      >
        {conflictWorkout && (
          <div className="space-y-3">
            <p className="text-[14px] leading-relaxed text-[#A6AFA8]">
              Você possui uma sessão em andamento/pausada. Deseja retornar para ela ou
              encerrá-la para abrir <strong className="text-[#F4F5F1]">{conflictWorkout.title}</strong>?
            </p>
            <button
              type="button"
              onClick={() => {
                setConflictWorkout(null);
                onResumeActiveSession();
              }}
              className="min-h-[48px] w-full rounded-full bg-[#D0ED83] px-4 text-[14px] font-semibold text-[#111510]"
            >
              Retomar sessão atual
            </button>
            <button
              type="button"
              onClick={() => {
                const target = conflictWorkout;
                setConflictWorkout(null);
                onCloseCurrentAndOpenWorkout(target);
              }}
              className="min-h-[48px] w-full rounded-full border border-white/15 bg-[#20281D] px-4 text-[14px] font-semibold text-[#F4F5F1]"
            >
              Encerrar atual e abrir este treino
            </button>
          </div>
        )}
      </RunningBottomSheet>
    </div>
  );
}
