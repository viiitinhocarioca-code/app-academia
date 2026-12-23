"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  ChevronRight,
  Clock,
  Download,
  Dumbbell,
  TrendingUp,
  X,
} from "lucide-react";
import {
  buildProtocolHistoryCsv,
  type ExerciseProgressionDTO,
  type HistorySessionDTO,
  type ProtocolHistoryReport,
} from "@/modules/workouts/protocol-history";

const SESSION_STATUS_META: Record<string, { label: string; cls: string }> = {
  COMPLETED: { label: "Concluído", cls: "text-emerald-300 bg-emerald-500/15" },
  PARTIALLY_COMPLETED: { label: "Parcial", cls: "text-amber-300 bg-amber-500/15" },
  IN_PROGRESS: { label: "Em andamento", cls: "text-[#CCEC7D] bg-[#CCEC7D]/15" },
  PAUSED: { label: "Pausado", cls: "text-sky-300 bg-sky-500/15" },
};

function fmtPtDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return dt.toLocaleDateString("pt-BR");
}

function fmtPtShort(iso: string): string {
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

function fmtKg(val: number): string {
  return `${val.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
}

function downloadCsvFile(csv: string, filename: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Painel unificado de Histórico de Treinos por Protocolo, Semana Dinâmica
 * e Evolução de Cargas por Exercício (usado em /app/treinos?tab=historico e /app/historico).
 */
export function WorkoutHistoryPanel() {
  const [report, setReport] = useState<ProtocolHistoryReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [selectedWeek, setSelectedWeek] = useState<number | "ALL">("ALL");
  const [selectedDayLabel, setSelectedDayLabel] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"sessions" | "exercise">("sessions");
  const [selectedExerciseKey, setSelectedExerciseKey] = useState<string>("");
  const [chartMode, setChartMode] = useState<"max" | "set">("max");
  const [detailSession, setDetailSession] = useState<HistorySessionDTO | null>(null);

  const loadReport = useCallback(async (planIdOverride?: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (planIdOverride) qs.set("planId", planIdOverride);
      const url = `/api/student/history${qs.toString() ? `?${qs.toString()}` : ""}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        setError("Não foi possível carregar o histórico de treinos.");
        return;
      }
      const json = (await res.json()) as ProtocolHistoryReport;
      setReport(json);
      if (!planIdOverride && json.activeProtocolId) {
        setSelectedPlanId(json.activeProtocolId);
      }
    } catch {
      setError("Sem conexão para consultar seu histórico.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadReport();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadReport]);

  const activeProtocol = useMemo(() => {
    if (!report) return null;
    if (selectedPlanId) {
      return report.protocols.find((p) => p.id === selectedPlanId) ?? report.protocols[0] ?? null;
    }
    return (
      report.protocols.find((p) => p.id === report.activeProtocolId) ??
      report.protocols[0] ??
      null
    );
  }, [report, selectedPlanId]);

  const protocolSessions = useMemo(() => {
    if (!report) return [];
    return report.sessions.filter((s) => {
      if (activeProtocol) {
        const key = s.planId ?? `snapshot::${s.planName}::v${s.planVersion}`;
        if (key !== activeProtocol.id && s.planId !== activeProtocol.id) return false;
      }
      if (selectedWeek !== "ALL" && s.weekNumber !== selectedWeek) return false;
      if (selectedDayLabel !== "ALL" && s.dayLabel !== selectedDayLabel) return false;
      return true;
    });
  }, [report, activeProtocol, selectedWeek, selectedDayLabel]);

  const availableProgressions: ExerciseProgressionDTO[] = useMemo(() => {
    if (!report) return [];
    if (!activeProtocol) return report.exerciseProgressions;
    return report.exerciseProgressions
      .map((prog) => {
        const filtered = prog.sessions.filter((s) => {
          const matchesPlan = !activeProtocol.id || s.planId === activeProtocol.id || !s.planId;
          const matchesWeek = selectedWeek === "ALL" || s.weekNumber === selectedWeek;
          return matchesPlan && matchesWeek;
        });
        return { ...prog, sessions: filtered };
      })
      .filter((p) => p.sessions.length > 0);
  }, [report, activeProtocol, selectedWeek]);

  const currentProgression = useMemo(() => {
    if (availableProgressions.length === 0) return null;
    return (
      availableProgressions.find((p) => p.exerciseKey === selectedExerciseKey) ??
      availableProgressions[0]
    );
  }, [availableProgressions, selectedExerciseKey]);

  const chartPoints = useMemo(() => {
    if (!currentProgression) return [];
    if (chartMode === "max") {
      return currentProgression.sessions
        .filter((s) => s.maxLoadKg !== null)
        .map((s) => ({
          label: `S${s.weekNumber} ${fmtPtShort(s.date)}`,
          value: s.maxLoadKg as number,
        }));
    }
    return currentProgression.sessions.flatMap((s) =>
      s.sets.map((st) => ({
        label: `S${s.weekNumber}·#${st.setNumber}`,
        value: st.loadKg,
      })),
    );
  }, [currentProgression, chartMode]);

  const handleExportCsv = () => {
    if (!report) return;
    const csv = buildProtocolHistoryCsv({
      ...report,
      sessions: protocolSessions,
    });
    const safeName = (activeProtocol?.name ?? "historico")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    downloadCsvFile(csv, `historico-${safeName}.csv`);
  };

  if (loading && !report) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-24 animate-pulse rounded-[18px] bg-[#1A1D1A]" />
        <div className="h-12 animate-pulse rounded-[14px] bg-[#1A1D1A]" />
        <div className="h-32 animate-pulse rounded-[18px] bg-[#1A1D1A]" />
      </div>
    );
  }

  if (error && !report) {
    return (
      <div className="rounded-[18px] border border-red-500/25 bg-[#1A1515] p-4 text-[13px] text-red-200">
        {error}
      </div>
    );
  }

  if (!report || (report.protocols.length === 0 && report.sessions.length === 0)) {
    return (
      <div className="rounded-[18px] border border-[#303730] bg-[#1A1D1A] p-6 text-center">
        <Dumbbell className="mx-auto mb-2 h-6 w-6 text-[#A5ABA5]" aria-hidden="true" />
        <p className="text-[15px] font-bold text-[#F4F5F1]">
          Nenhum treino registrado ainda
        </p>
        <p className="mt-1 text-[13px] text-[#A5ABA5]">
          Quando você concluir séries, todo o histórico por semana e exercício ficará disponível aqui.
        </p>
      </div>
    );
  }

  const weekNumbers = activeProtocol
    ? Array.from({ length: activeProtocol.totalWeeks }, (_, i) => i + 1)
    : [];
  const weeksWithData = new Set(activeProtocol?.weekNumbersWithSessions ?? []);

  const minChart = chartPoints.length > 0 ? Math.min(...chartPoints.map((p) => p.value)) : 0;
  const maxChart = chartPoints.length > 0 ? Math.max(...chartPoints.map((p) => p.value)) : 1;
  const chartRange = Math.max(1, maxChart - minChart);

  return (
    <div className="space-y-4">
      {/* Cabeçalho do protocolo e seletor de protocolos anteriores */}
      {activeProtocol && (
        <section className="space-y-3 rounded-[18px] border border-[#303730] bg-[#1A1D1A] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#CCEC7D]">
                {activeProtocol.isActive ? "Protocolo ativo" : "Protocolo anterior"} · v{activeProtocol.version}
              </p>
              <h2 className="mt-0.5 truncate text-[17px] font-bold text-[#F4F5F1]">
                {activeProtocol.name}
              </h2>
              <p className="text-[12px] text-[#A5ABA5]">
                Início {fmtPtDate(activeProtocol.startsAt)}
                {activeProtocol.endsAt ? ` · até ${fmtPtDate(activeProtocol.endsAt)}` : ""}
                {activeProtocol.currentWeek
                  ? ` · Semana ${activeProtocol.currentWeek} de ${activeProtocol.totalWeeks}`
                  : ` · ${activeProtocol.totalWeeks} ${activeProtocol.totalWeeks === 1 ? "semana" : "semanas"}`}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[#303730] bg-[#121513] px-3 text-[12px] font-semibold text-[#F4F5F1] hover:border-[#CCEC7D]/50"
            >
              <Download className="h-3.5 w-3.5 text-[#CCEC7D]" aria-hidden="true" />
              CSV
            </button>
          </div>

          {report.protocols.length > 1 && (
            <label className="block space-y-1 text-[11px] text-[#A5ABA5]">
              <span>Consultar protocolo</span>
              <select
                value={activeProtocol.id}
                onChange={(e) => {
                  setSelectedPlanId(e.target.value);
                  setSelectedWeek("ALL");
                  setSelectedDayLabel("ALL");
                }}
                className="min-h-[42px] w-full rounded-[12px] border border-[#303730] bg-[#0E1110] px-3 text-[13px] text-[#F4F5F1]"
              >
                {report.protocols.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (v{p.version}){p.isActive ? " — Ativo" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </section>
      )}

      {/* Navegação dinâmica por semana (nunca força 12 semanas) */}
      {weekNumbers.length > 0 && (
        <div
          className="flex gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filtrar por semana do protocolo"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedWeek === "ALL"}
            onClick={() => setSelectedWeek("ALL")}
            className={`min-h-[40px] shrink-0 rounded-full border px-3.5 text-[12px] font-semibold transition-colors ${
              selectedWeek === "ALL"
                ? "border-[#CCEC7D] bg-[#CCEC7D] text-[#0E1110]"
                : "border-[#303730] bg-[#1A1D1A] text-[#A5ABA5]"
            }`}
          >
            Todos
          </button>
          {weekNumbers.map((w) => {
            const active = selectedWeek === w;
            const hasSessions = weeksWithData.has(w);
            return (
              <button
                key={w}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedWeek(w)}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition-colors ${
                  active
                    ? "border-[#CCEC7D] bg-[#CCEC7D] text-[#0E1110]"
                    : "border-[#303730] bg-[#1A1D1A] text-[#F4F5F1]"
                }`}
              >
                <span>Sem. {w}</span>
                {hasSessions && !active && (
                  <span
                    aria-label="Possui treinos registrados"
                    className="h-1.5 w-1.5 rounded-full bg-[#CCEC7D]"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Filtro por ficha + alternador Sessões / Por exercício */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-[12px] border border-[#303730] bg-[#1A1D1A] p-1">
          <button
            type="button"
            onClick={() => setViewMode("sessions")}
            className={`min-h-[38px] rounded-[9px] px-3 text-[12px] font-bold transition-colors ${
              viewMode === "sessions"
                ? "bg-[#CCEC7D] text-[#0E1110]"
                : "text-[#A5ABA5]"
            }`}
          >
            Sessões
          </button>
          <button
            type="button"
            onClick={() => setViewMode("exercise")}
            className={`min-h-[38px] rounded-[9px] px-3 text-[12px] font-bold transition-colors ${
              viewMode === "exercise"
                ? "bg-[#CCEC7D] text-[#0E1110]"
                : "text-[#A5ABA5]"
            }`}
          >
            Por exercício
          </button>
        </div>

        {viewMode === "sessions" && activeProtocol && activeProtocol.dayLabels.length > 0 && (
          <select
            aria-label="Filtrar por treino"
            value={selectedDayLabel}
            onChange={(e) => setSelectedDayLabel(e.target.value)}
            className="min-h-[42px] max-w-full rounded-[12px] border border-[#303730] bg-[#1A1D1A] px-3 text-[12px] text-[#F4F5F1]"
          >
            <option value="ALL">Todos os treinos</option>
            {activeProtocol.dayLabels.map((lbl) => (
              <option key={lbl} value={lbl}>
                {lbl}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Visão Sessões */}
      {viewMode === "sessions" ? (
        protocolSessions.length === 0 ? (
          <div className="rounded-[18px] border border-[#303730] bg-[#1A1D1A] p-5 text-center text-[13px] text-[#A5ABA5]">
            Nenhuma sessão registrada para o filtro selecionado.
          </div>
        ) : (
          <div className="space-y-2.5">
            {protocolSessions.map((sess) => {
              const meta = SESSION_STATUS_META[sess.status] ?? {
                label: sess.status,
                cls: "text-[#A5ABA5] bg-white/10",
              };
              const mins =
                sess.durationSeconds > 0
                  ? Math.max(1, Math.round(sess.durationSeconds / 60))
                  : null;
              return (
                <button
                  key={sess.id}
                  type="button"
                  onClick={() => setDetailSession(sess)}
                  className="flex w-full items-center justify-between gap-3 rounded-[16px] border border-[#303730] bg-[#1A1D1A] p-3.5 text-left transition-colors hover:border-[#495249]"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}
                      >
                        {meta.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#A5ABA5]">
                        <Calendar className="h-3 w-3" aria-hidden="true" />
                        Sem. {sess.weekNumber} · {fmtPtDate(sess.startedAt)}
                      </span>
                    </div>
                    <p className="truncate text-[15px] font-bold text-[#F4F5F1]">
                      {sess.dayLabel}
                    </p>
                    <p className="flex flex-wrap items-center gap-2.5 text-[12px] tabular-nums text-[#A5ABA5]">
                      <span>
                        {sess.completedSetsTotal}/{sess.prescribedSetsTotal} séries
                      </span>
                      {mins !== null && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-[#CCEC7D]" aria-hidden="true" />
                          {mins} min
                        </span>
                      )}
                      {sess.totalVolumeKg > 0 && (
                        <span>{Math.round(sess.totalVolumeKg).toLocaleString("pt-BR")} kg</span>
                      )}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#A5ABA5]" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )
      ) : (
        /* Visão Por exercício + Evolução de cargas */
        <div className="space-y-3">
          {availableProgressions.length === 0 ? (
            <div className="rounded-[18px] border border-[#303730] bg-[#1A1D1A] p-5 text-center text-[13px] text-[#A5ABA5]">
              Nenhum exercício com séries registradas neste filtro.
            </div>
          ) : (
            <>
              <label className="block space-y-1 text-[11px] text-[#A5ABA5]">
                <span>Exercício</span>
                <select
                  value={currentProgression?.exerciseKey ?? ""}
                  onChange={(e) => setSelectedExerciseKey(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[#303730] bg-[#1A1D1A] px-3 text-[13px] font-medium text-[#F4F5F1]"
                >
                  {availableProgressions.map((prog) => (
                    <option key={prog.exerciseKey} value={prog.exerciseKey}>
                      {prog.exerciseName} ({prog.equipment})
                    </option>
                  ))}
                </select>
              </label>

              {currentProgression && (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3">
                      <p className="text-[11px] text-[#A5ABA5]">Última carga</p>
                      <p className="mt-0.5 text-[14px] font-bold tabular-nums text-[#CCEC7D]">
                        {currentProgression.latestLoadKg !== null
                          ? fmtKg(currentProgression.latestLoadKg)
                          : "Indisponível"}
                      </p>
                      {currentProgression.latestSetContext && (
                        <p className="text-[10px] text-[#A5ABA5]">
                          S{currentProgression.latestSetContext.setNumber} ·{" "}
                          {currentProgression.latestSetContext.reps} reps
                        </p>
                      )}
                    </div>
                    <div className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3">
                      <p className="text-[11px] text-[#A5ABA5]">Sessões</p>
                      <p className="mt-0.5 text-[15px] font-bold tabular-nums text-[#F4F5F1]">
                        {currentProgression.sessions.length}
                      </p>
                    </div>
                    <div className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3">
                      <p className="text-[11px] text-[#A5ABA5]">Variação</p>
                      <p className="mt-0.5 text-[14px] font-bold tabular-nums text-[#F4F5F1]">
                        {currentProgression.deltaLoadKg !== null
                          ? `${currentProgression.deltaLoadKg > 0 ? "+" : ""}${fmtKg(currentProgression.deltaLoadKg)}`
                          : "—"}
                      </p>
                    </div>
                  </div>

                  {!currentProgression.volumeComparable && (
                    <p className="rounded-[12px] border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
                      Exercício de peso corporal/assistido sem carga externa comparável — séries exibidas separadamente.
                    </p>
                  )}

                  {chartPoints.length >= 2 && currentProgression.volumeComparable && (
                    <div className="space-y-2 rounded-[16px] border border-[#303730] bg-[#1A1D1A] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#F4F5F1]">
                          <TrendingUp className="h-3.5 w-3.5 text-[#CCEC7D]" aria-hidden="true" />
                          Evolução de carga (kg)
                        </p>
                        <div className="inline-flex rounded-[9px] border border-[#303730] bg-[#0E1110] p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setChartMode("max")}
                            className={`rounded-[7px] px-2 py-1 font-semibold ${
                              chartMode === "max"
                                ? "bg-[#CCEC7D] text-[#0E1110]"
                                : "text-[#A5ABA5]"
                            }`}
                          >
                            Máx./sessão
                          </button>
                          <button
                            type="button"
                            onClick={() => setChartMode("set")}
                            className={`rounded-[7px] px-2 py-1 font-semibold ${
                              chartMode === "set"
                                ? "bg-[#CCEC7D] text-[#0E1110]"
                                : "text-[#A5ABA5]"
                            }`}
                          >
                            Série a série
                          </button>
                        </div>
                      </div>

                      <svg
                        viewBox="0 0 320 110"
                        className="h-28 w-full overflow-visible"
                        role="img"
                        aria-label="Gráfico de evolução de cargas"
                      >
                        <polyline
                          fill="none"
                          stroke="#CCEC7D"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={chartPoints
                            .map((p, i) => {
                              const x =
                                chartPoints.length === 1
                                  ? 160
                                  : 14 + (i / (chartPoints.length - 1)) * 292;
                              const y = 90 - ((p.value - minChart) / chartRange) * 68;
                              return `${x},${y}`;
                            })
                            .join(" ")}
                        />
                        {chartPoints.map((p, i) => {
                          const x =
                            chartPoints.length === 1
                              ? 160
                              : 14 + (i / (chartPoints.length - 1)) * 292;
                          const y = 90 - ((p.value - minChart) / chartRange) * 68;
                          return (
                            <circle key={`${p.label}-${i}`} cx={x} cy={y} r="3.5" fill="#CCEC7D" />
                          );
                        })}
                      </svg>
                    </div>
                  )}

                  <div className="overflow-x-auto rounded-[16px] border border-[#303730] bg-[#1A1D1A]">
                    <table className="w-full text-left text-[12px]">
                      <thead className="border-b border-[#303730] text-[11px] text-[#A5ABA5]">
                        <tr>
                          <th className="px-3 py-2.5 font-medium">Semana</th>
                          <th className="px-3 py-2.5 font-medium">Sessão</th>
                          <th className="px-2 py-2.5 text-right font-medium">Série</th>
                          <th className="px-2 py-2.5 text-right font-medium">Carga</th>
                          <th className="px-3 py-2.5 text-right font-medium">Repetições</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] tabular-nums text-[#F4F5F1]">
                        {currentProgression.sessions.flatMap((s) =>
                          s.sets.map((st) => (
                            <tr key={`${s.sessionId}-${st.setNumber}`}>
                              <td className="px-3 py-2 text-[#A5ABA5]">{s.weekNumber}</td>
                              <td className="px-3 py-2">{fmtPtShort(s.date)}</td>
                              <td className="px-2 py-2 text-right text-[#A5ABA5]">
                                {st.setNumber}
                              </td>
                              <td className="px-2 py-2 text-right font-semibold text-[#CCEC7D]">
                                {fmtKg(st.loadKg)}
                              </td>
                              <td className="px-3 py-2 text-right">{st.reps}</td>
                            </tr>
                          )),
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* Modal: Detalhe completo da sessão */}
      {detailSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes da sessão ${detailSession.dayLabel}`}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
          onClick={() => setDetailSession(null)}
        >
          <div
            className="safe-bottom flex max-h-[88dvh] w-full max-w-[520px] flex-col rounded-t-[24px] border border-[#303730] bg-[#141715] sm:rounded-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#303730] px-5 py-4">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase text-[#CCEC7D]">
                  Semana {detailSession.weekNumber} · {fmtPtDate(detailSession.startedAt)}
                </p>
                <h3 className="mt-0.5 truncate text-[17px] font-bold text-[#F4F5F1]">
                  {detailSession.dayLabel}
                </h3>
                <p className="text-[12px] text-[#A5ABA5]">
                  {detailSession.planName} · v{detailSession.planVersion}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailSession(null)}
                aria-label="Fechar detalhes da sessão"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1A1D1A] text-[#F4F5F1]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2.5 overflow-y-auto px-5 py-4">
              {detailSession.exercises.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3 text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#F4F5F1]">{ex.name}</span>
                    <span className="shrink-0 text-[11px] font-semibold text-[#A5ABA5]">
                      {ex.status === "COMPLETED"
                        ? "Concluído"
                        : ex.status === "PARTIAL"
                          ? "Parcial"
                          : ex.status === "SKIPPED"
                            ? "Pulado"
                            : "Pendente"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#A5ABA5]">
                    {ex.equipment} · Prescrito {ex.prescribedSets}×{ex.prescribedReps}
                  </p>
                  {ex.sets.length > 0 ? (
                    <div className="mt-2 space-y-1">
                      {ex.sets.map((st) => (
                        <div
                          key={st.setNumber}
                          className="flex items-center justify-between gap-2 rounded-[8px] bg-[#121513] px-2.5 py-1.5 tabular-nums"
                        >
                          <span className="text-[#A5ABA5]">Série {st.setNumber}</span>
                          <span className="font-semibold text-[#CCEC7D]">
                            {fmtKg(st.loadKg)} × {st.reps} reps
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-[#A5ABA5]">
                      {ex.skippedReason ?? "Nenhuma série registrada."}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
