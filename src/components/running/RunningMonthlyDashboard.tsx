"use client";

import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { RunningBottomSheet } from "./RunningBottomSheet";
import {
  formatKmPtBr,
  formatPacePrime,
  formatShortDayLabel,
} from "@/modules/running/calendar-utils";
import {
  DIFFICULTY_LEVEL_META,
  formatDurationClock,
  formatPace,
  type RunningMonthlyDashboardDTO,
} from "@/modules/running/contracts";

interface RunningMonthlyDashboardProps {
  monthYearLabel: string;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  data: RunningMonthlyDashboardDTO | null;
  loading: boolean;
  onOpenPendingFeedback: (session: {
    id: string;
    distanceKm: number;
    durationSeconds: number;
  }) => void;
}

type MonthlySheet =
  | null
  | "pending"
  | "records"
  | "comparison"
  | "feedbacks"
  | "others";

/**
 * Tela 05 — Mensal (V2_03_Mascote).
 * - Período selecionável com navegação de mês.
 * - Cartão protagonista único com anel SVG discreto (ocultado quando não há meta).
 * - 3 métricas em linha + gráfico semanal + 5 linhas de navegação abrindo bottom sheets reais.
 */
export function RunningMonthlyDashboard({
  monthYearLabel,
  onPrevMonth,
  onNextMonth,
  data,
  loading,
  onOpenPendingFeedback,
}: RunningMonthlyDashboardProps) {
  const [openSheet, setOpenSheet] = useState<MonthlySheet>(null);
  const [selectedWeekStart, setSelectedWeekStart] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-10 animate-pulse rounded-[12px] bg-[#20281D]/60" />
        <div className="h-36 animate-pulse rounded-[24px] bg-[#20281D]/60" />
        <div className="h-44 animate-pulse rounded-[20px] bg-[#20281D]/40" />
      </div>
    );
  }

  const maxWeeklyKm =
    data && data.weeklyPaceTrend.length > 0
      ? Math.max(1, ...data.weeklyPaceTrend.map((w) => w.distanceKm))
      : 1;
  const totalDiffVotes = data
    ? data.difficultyDistribution.reduce((s, d) => s + d.count, 0)
    : 0;
  const hasGoal = Boolean(data && data.plannedKm > 0);
  const completionPct =
    hasGoal && data ? Math.min(100, Math.max(0, data.completionPercent ?? 0)) : 0;

  const ringRadius = 36;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - completionPct / 100);

  const selectedWeek =
    data && selectedWeekStart
      ? data.weeklyPaceTrend.find((w) => w.startDate === selectedWeekStart) ?? null
      : null;

  return (
    <div className="space-y-5">
      {/* Navegador de mês */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[20px] font-bold tracking-tight text-[#F4F5F1]">
          {monthYearLabel}
        </h2>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedWeekStart(null);
              onPrevMonth();
            }}
            aria-label="Mês anterior"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#D0ED83] hover:bg-[#20281D]"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedWeekStart(null);
              onNextMonth();
            }}
            aria-label="Próximo mês"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#D0ED83] hover:bg-[#20281D]"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!data ? (
        <div className="rounded-[22px] bg-[#20281D] p-6 text-center text-[14px] text-[#A6AFA8]">
          Nenhum dado mensal disponível para este período.
        </div>
      ) : (
        <>
          {/* Cartão protagonista Volume no mês */}
          <section
            aria-label="Volume no mês"
            className="flex items-center justify-between gap-4 rounded-[24px] bg-[#20281D] px-5 py-5"
          >
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-[#A6AFA8]">Volume no mês</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-[42px] font-bold leading-none tabular-nums text-[#F4F5F1] min-[360px]:text-[48px]">
                  {formatKmPtBr(data.actualKm)}
                </span>
                <span className="text-[18px] text-[#A6AFA8]">km</span>
              </div>
              <p className="mt-2.5 text-[12px] tabular-nums text-[#A6AFA8]">
                {hasGoal
                  ? `Meta · ${formatKmPtBr(data.plannedKm)} km`
                  : "Sem meta agendada no mês"}
              </p>
            </div>

            {hasGoal && (
              <div className="relative flex h-[92px] w-[92px] shrink-0 items-center justify-center">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 92 92" aria-hidden="true">
                  <circle
                    cx="46"
                    cy="46"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="9"
                  />
                  <circle
                    cx="46"
                    cy="46"
                    r={ringRadius}
                    fill="none"
                    stroke="#D0ED83"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <span className="absolute text-[16px] font-bold tabular-nums text-[#D0ED83]">
                  {Math.round(completionPct)}%
                </span>
              </div>
            )}
          </section>

          {/* 3 métricas em linha */}
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <p className="text-[12px] text-[#A6AFA8]">
                  Pace médio{data.anomaliesCount > 0 ? "¹" : ""}
                </p>
                <p className="mt-1 text-[22px] font-bold tabular-nums text-[#F4F5F1] min-[360px]:text-[24px]">
                  {formatPacePrime(data.averagePaceSecPerKm)}
                </p>
              </div>
              <div>
                <p className="text-[12px] text-[#A6AFA8]">Treinos</p>
                <p className="mt-1 text-[22px] font-bold tabular-nums text-[#F4F5F1] min-[360px]:text-[24px]">
                  {data.totalSessions}
                </p>
              </div>
              <div>
                <p className="text-[12px] text-[#A6AFA8]">Dificuldade</p>
                <p className="mt-1 text-[22px] font-bold tabular-nums text-[#F4F5F1] min-[360px]:text-[24px]">
                  {data.averageDifficultyScore !== null
                    ? `${data.averageDifficultyScore.toFixed(1).replace(".", ",")}/5`
                    : "—"}
                </p>
              </div>
            </div>

            {data.anomaliesCount > 0 && (
              <p className="text-[11px] text-[#A6AFA8]">
                ¹ {data.anomaliesCount}{" "}
                {data.anomaliesCount === 1
                  ? "registro está em revisão de integridade e foi excluído do cálculo."
                  : "registros estão em revisão de integridade e foram excluídos do cálculo."}
              </p>
            )}
          </div>

          {/* Volume por semana */}
          <section aria-label="Volume por semana" className="space-y-3 pt-1">
            <h3 className="text-[20px] font-bold tracking-tight text-[#F4F5F1]">
              Volume por semana
            </h3>

            {data.weeklyPaceTrend.length === 0 ? (
              <p className="rounded-[16px] bg-[#20281D]/60 p-4 text-center text-[13px] text-[#A6AFA8]">
                Sem corridas registradas neste mês.
              </p>
            ) : (
              <>
                <div className="flex items-end justify-around gap-3 px-2 pt-2">
                  {data.weeklyPaceTrend.map((w) => {
                    const barHeightPx = Math.max(
                      18,
                      Math.round((w.distanceKm / maxWeeklyKm) * 110),
                    );
                    const isSelected = selectedWeekStart === w.startDate;
                    return (
                      <button
                        key={w.startDate}
                        type="button"
                        onClick={() =>
                          setSelectedWeekStart(isSelected ? null : w.startDate)
                        }
                        aria-pressed={isSelected}
                        className="flex min-w-0 flex-1 flex-col items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D0ED83] rounded-lg py-1"
                      >
                        <span className="text-[13px] font-bold tabular-nums text-[#F4F5F1]">
                          {formatKmPtBr(w.distanceKm)}
                        </span>
                        <div className="flex h-[112px] w-full items-end justify-center">
                          <div
                            className={`w-10 max-w-full rounded-[10px] transition-opacity ${
                              isSelected ? "bg-[#D0ED83]" : "bg-[#D0ED83]/85"
                            }`}
                            style={{ height: `${barHeightPx}px` }}
                          />
                        </div>
                        <span className="text-[12px] text-[#A6AFA8]">
                          {formatShortDayLabel(w.startDate)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {selectedWeek && (
                  <p className="text-center text-[12px] text-[#A6AFA8]">
                    Semana de {formatShortDayLabel(selectedWeek.startDate)}:{" "}
                    <strong className="text-[#F4F5F1]">
                      {formatKmPtBr(selectedWeek.distanceKm)} km
                    </strong>{" "}
                    · Pace médio:{" "}
                    <strong className="text-[#D0ED83]">
                      {formatPace(selectedWeek.averagePaceSecPerKm)}
                    </strong>
                  </p>
                )}
              </>
            )}
          </section>

          {/* 5 linhas de navegação com detalhes em bottom sheet */}
          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            <button
              type="button"
              onClick={() => setOpenSheet("pending")}
              className="flex min-h-[64px] w-full items-center justify-between gap-3 py-3 text-left"
            >
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[#F4F5F1]">
                  Feedback pendente
                </p>
                <p className="text-[12px] text-[#A6AFA8]">
                  {data.pendingFeedbackSessions.length === 0
                    ? "Todas as corridas avaliadas"
                    : `${data.pendingFeedbackSessions.length} ${
                        data.pendingFeedbackSessions.length === 1
                          ? "corrida precisa de avaliação"
                          : "corridas precisam de avaliação"
                      }`}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-semibold text-[#D0ED83]">
                {data.pendingFeedbackSessions.length > 0 ? "Avaliar" : "Ver"}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setOpenSheet("records")}
              className="flex min-h-[64px] w-full items-center justify-between gap-3 py-3 text-left"
            >
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[#F4F5F1]">
                  Recordes pessoais
                </p>
                <p className="text-[12px] tabular-nums text-[#A6AFA8]">
                  {data.verifiedRecords.longestDistanceKm !== null
                    ? `${formatKmPtBr(data.verifiedRecords.longestDistanceKm, 2)} km · maior distância`
                    : "Sem recordes verificados ainda"}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#D0ED83]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setOpenSheet("comparison")}
              className="flex min-h-[64px] w-full items-center justify-between gap-3 py-3 text-left"
            >
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[#F4F5F1]">
                  Comparativo mensal
                </p>
                <p className="text-[12px] tabular-nums text-[#A6AFA8]">
                  {data.deltaVsPreviousMonthKm >= 0 ? "+" : ""}
                  {formatKmPtBr(data.deltaVsPreviousMonthKm)} km · em relação ao mês anterior
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#D0ED83]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setOpenSheet("feedbacks")}
              className="flex min-h-[64px] w-full items-center justify-between gap-3 py-3 text-left"
            >
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[#F4F5F1]">
                  Feedbacks e retornos
                </p>
                <p className="text-[12px] text-[#A6AFA8]">
                  {totalDiffVotes}{" "}
                  {totalDiffVotes === 1 ? "avaliação" : "avaliações"} · respostas do treinador
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#D0ED83]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setOpenSheet("others")}
              className="flex min-h-[64px] w-full items-center justify-between gap-3 py-3 text-left"
            >
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[#F4F5F1]">
                  Outros indicadores
                </p>
                <p className="text-[12px] text-[#A6AFA8]">
                  {data.physiologicalSummary.avgHeartRateBpm !== null ||
                  data.physiologicalSummary.caloriesTotal !== null
                    ? "FC, calorias e tempo total"
                    : "FC e calorias não coletadas"}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#D0ED83]" aria-hidden="true" />
            </button>
          </div>

          {/* Bottom Sheets de detalhes mensais */}
          <RunningBottomSheet
            open={openSheet === "pending"}
            onClose={() => setOpenSheet(null)}
            title="Feedback pendente"
            subtitle="Selecione uma corrida para enviar dificuldade e relato"
          >
            {data.pendingFeedbackSessions.length === 0 ? (
              <p className="text-[13px] text-[#A6AFA8]">
                Nenhuma corrida pendente de avaliação.
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.08]">
                {data.pendingFeedbackSessions.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-[14px] font-semibold tabular-nums text-[#F4F5F1]">
                        {formatKmPtBr(s.distanceKm, 2)} km ·{" "}
                        {formatDurationClock(s.durationSeconds)}
                      </p>
                      <p className="text-[12px] text-[#A6AFA8]">
                        {formatShortDayLabel(s.localDate)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenSheet(null);
                        onOpenPendingFeedback(s);
                      }}
                      className="min-h-[40px] rounded-full bg-[#D0ED83] px-4 text-[12px] font-semibold text-[#111510]"
                    >
                      Avaliar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </RunningBottomSheet>

          <RunningBottomSheet
            open={openSheet === "records"}
            onClose={() => setOpenSheet(null)}
            title="Recordes pessoais"
            subtitle="Apenas sessões verificadas (anomalias ficam excluídas)"
          >
            <div className="divide-y divide-white/[0.08] text-[14px]">
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Maior distância</span>
                <strong className="tabular-nums text-[#F4F5F1]">
                  {data.verifiedRecords.longestDistanceKm !== null
                    ? `${formatKmPtBr(data.verifiedRecords.longestDistanceKm, 2)} km`
                    : "—"}
                </strong>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Melhor pace válido</span>
                <strong className="tabular-nums text-[#D0ED83]">
                  {formatPace(data.verifiedRecords.bestPaceSecPerKm)}
                </strong>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Melhor 5 km</span>
                <strong className="tabular-nums text-[#F4F5F1]">
                  {data.verifiedRecords.best5kSeconds !== null
                    ? formatDurationClock(data.verifiedRecords.best5kSeconds)
                    : "—"}
                </strong>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Melhor 10 km</span>
                <strong className="tabular-nums text-[#F4F5F1]">
                  {data.verifiedRecords.best10kSeconds !== null
                    ? formatDurationClock(data.verifiedRecords.best10kSeconds)
                    : "—"}
                </strong>
              </div>
            </div>
          </RunningBottomSheet>

          <RunningBottomSheet
            open={openSheet === "comparison"}
            onClose={() => setOpenSheet(null)}
            title="Comparativo mensal"
            subtitle={monthYearLabel}
          >
            <div className="divide-y divide-white/[0.08] text-[14px]">
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Volume deste mês</span>
                <strong className="tabular-nums text-[#F4F5F1]">
                  {formatKmPtBr(data.actualKm)} km
                </strong>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Mês anterior</span>
                <strong className="tabular-nums text-[#F4F5F1]">
                  {formatKmPtBr(data.previousMonthKm)} km
                </strong>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Diferença</span>
                <strong
                  className={`tabular-nums ${
                    data.deltaVsPreviousMonthKm >= 0 ? "text-[#D0ED83]" : "text-amber-300"
                  }`}
                >
                  {data.deltaVsPreviousMonthKm >= 0 ? "+" : ""}
                  {formatKmPtBr(data.deltaVsPreviousMonthKm)} km
                </strong>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Duração total ativa</span>
                <strong className="tabular-nums text-[#F4F5F1]">
                  {formatDurationClock(data.totalActiveSeconds)}
                </strong>
              </div>
            </div>
          </RunningBottomSheet>

          <RunningBottomSheet
            open={openSheet === "feedbacks"}
            onClose={() => setOpenSheet(null)}
            title="Feedbacks e retornos"
            subtitle="Distribuição de dificuldade, relatos e respostas do treinador"
          >
            <div className="space-y-5">
              <div className="space-y-2.5">
                {data.difficultyDistribution.map((d) => {
                  const pct =
                    totalDiffVotes > 0 ? Math.round((d.count / totalDiffVotes) * 100) : 0;
                  return (
                    <div key={d.level} className="flex items-center gap-3 text-[13px]">
                      <span className="w-24 shrink-0 text-[#F4F5F1]">{d.label}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#20281D]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: d.color }}
                        />
                      </div>
                      <span className="w-6 shrink-0 text-right tabular-nums text-[#A6AFA8]">
                        {d.count}
                      </span>
                    </div>
                  );
                })}
              </div>

              {data.recentFeedbacks.length === 0 ? (
                <p className="text-[13px] text-[#A6AFA8]">
                  Nenhum relato registrado neste período.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.08] border-t border-white/[0.08]">
                  {data.recentFeedbacks.map((fb) => {
                    const meta = DIFFICULTY_LEVEL_META.find(
                      (m) => m.value === fb.difficultyLevel,
                    );
                    return (
                      <div key={fb.id} className="space-y-1.5 py-3 text-[13px]">
                        <p className={`text-[12px] font-semibold ${meta?.textClass ?? "text-[#A6AFA8]"}`}>
                          {meta?.label ?? fb.difficultyLevel}
                          {fb.rpe !== null ? ` · RPE ${fb.rpe}/10` : ""}
                        </p>
                        {fb.comment && <p className="text-[#F4F5F1]">{fb.comment}</p>}
                        {fb.trainerReply && (
                          <p className="rounded-[12px] bg-[#20281D] px-3 py-2 text-[12px] text-[#D0ED83]">
                            <strong>Treinador: </strong>
                            {fb.trainerReply}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </RunningBottomSheet>

          <RunningBottomSheet
            open={openSheet === "others"}
            onClose={() => setOpenSheet(null)}
            title="Outros indicadores"
            subtitle="Métricas adicionais apenas quando coletadas por fonte válida"
          >
            <div className="divide-y divide-white/[0.08] text-[14px]">
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Duração total ativa</span>
                <strong className="tabular-nums text-[#F4F5F1]">
                  {formatDurationClock(data.totalActiveSeconds)}
                </strong>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Frequência cardíaca média</span>
                <strong className="tabular-nums text-[#F4F5F1]">
                  {data.physiologicalSummary.avgHeartRateBpm !== null
                    ? `${data.physiologicalSummary.avgHeartRateBpm} bpm`
                    : "Não coletado"}
                </strong>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Calorias registradas</span>
                <strong className="tabular-nums text-[#F4F5F1]">
                  {data.physiologicalSummary.caloriesTotal !== null
                    ? `${data.physiologicalSummary.caloriesTotal} kcal`
                    : "Não coletado"}
                </strong>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#A6AFA8]">Registros em revisão</span>
                <strong className="tabular-nums text-[#F4F5F1]">
                  {data.anomaliesCount}
                </strong>
              </div>
            </div>
          </RunningBottomSheet>
        </>
      )}
    </div>
  );
}
