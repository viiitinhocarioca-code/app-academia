"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  Download,
  Dumbbell,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import {
  buildProtocolHistoryCsv,
  type ExerciseProgressionDTO,
  type ProtocolHistoryReport,
} from "@/modules/workouts/protocol-history";
import {
  formatDayTitle,
  formatKgPt,
  formatLocalDatePt,
  getSessionStatusMeta,
  groupSessionsByMonth,
  limitTimelineGroups,
  sessionDurationMinutes,
  sessionPlanKey,
  sessionVolumeKg,
  type SessionTone,
} from "@/modules/workouts/history-view";
import {
  GENERIC_BACKGROUND_ID,
  resolveSessionBackground,
} from "@/modules/workouts/session-backgrounds";
import { TimelineRow } from "@/components/student/treinos/history/TimelineRow";
import { SessionBackground } from "@/components/student/treinos/history/SessionBackground";

const PAGE_SIZE = 30;
const ALL = "ALL";
const KEY_SEP = "\u0001";

const TONE_PILL: Record<SessionTone, string> = {
  lime: "bg-[#CEF07B]/15 text-[#CEF07B]",
  blue: "bg-sky-400/15 text-sky-300",
  green: "bg-emerald-400/15 text-emerald-300",
  amber: "bg-amber-400/15 text-amber-300",
  neutral: "bg-white/10 text-[#A7ADA6]",
};

const TONE_DOT: Record<SessionTone, string> = {
  lime: "bg-[#CEF07B]",
  blue: "bg-sky-400",
  green: "bg-emerald-400",
  amber: "bg-amber-400",
  neutral: "bg-[#A7ADA6]",
};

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

function slugify(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "historico"
  );
}

const URL_KEYS = { plan: "hp", week: "hw", day: "hd", view: "hv" } as const;

interface UrlState {
  plan: string;
  week: number | typeof ALL;
  day: string;
  view: "sessions" | "exercise";
}

function readUrlState(): UrlState {
  const qs = new URLSearchParams(window.location.search);
  const rawWeek = Number(qs.get(URL_KEYS.week));
  return {
    plan: qs.get(URL_KEYS.plan) ?? "",
    week: Number.isInteger(rawWeek) && rawWeek > 0 ? rawWeek : ALL,
    day: qs.get(URL_KEYS.day) ?? ALL,
    view: qs.get(URL_KEYS.view) === "exercise" ? "exercise" : "sessions",
  };
}

function writeUrlState(state: UrlState) {
  const url = new URL(window.location.href);
  const set = (key: string, value: string | null) => {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  };
  set(URL_KEYS.plan, state.plan || null);
  set(URL_KEYS.week, state.week === ALL ? null : String(state.week));
  set(URL_KEYS.day, state.day === ALL ? null : state.day);
  set(URL_KEYS.view, state.view === "exercise" ? "exercise" : null);
  window.history.replaceState(window.history.state, "", url.toString());
}

const SCROLL_KEY = "apexfit:historico:scroll";

/**
 * Histórico de Treinos: protocolo, filtros por semana/divisão, linha do tempo por mês
 * e evolução por exercício (usado em /app/historico e /app/treinos?tab=historico).
 * Filtros ficam na URL (hp/hw/hd/hv) para voltar do detalhe sem perder o contexto.
 */
export function WorkoutHistoryPanel() {
  const [report, setReport] = useState<ProtocolHistoryReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [selectedWeek, setSelectedWeek] = useState<number | typeof ALL>(ALL);
  const [selectedDay, setSelectedDay] = useState<string>(ALL);
  const [viewMode, setViewMode] = useState<"sessions" | "exercise">("sessions");
  const [urlReady, setUrlReady] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedExerciseKey, setSelectedExerciseKey] = useState<string>("");
  const [chartMode, setChartMode] = useState<"max" | "set">("max");

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/history", { cache: "no-store" });
      if (!res.ok) {
        setError("Não foi possível carregar o histórico de treinos.");
        return;
      }
      setReport((await res.json()) as ProtocolHistoryReport);
    } catch {
      setError("Sem conexão para consultar seu histórico.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      const initial = readUrlState();
      setSelectedPlanId(initial.plan);
      setSelectedWeek(initial.week);
      setSelectedDay(initial.day);
      setViewMode(initial.view);
      setUrlReady(true);
      void loadReport();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadReport]);

  useEffect(() => {
    if (!urlReady) return;
    writeUrlState({ plan: selectedPlanId, week: selectedWeek, day: selectedDay, view: viewMode });
  }, [urlReady, selectedPlanId, selectedWeek, selectedDay, viewMode]);

  // Restaura a rolagem ao voltar do detalhe da sessão.
  useEffect(() => {
    if (!report) return;
    try {
      const saved = sessionStorage.getItem(SCROLL_KEY);
      if (saved) {
        sessionStorage.removeItem(SCROLL_KEY);
        const y = Number(saved);
        if (Number.isFinite(y)) window.setTimeout(() => window.scrollTo(0, y), 50);
      }
    } catch {
      /* sessionStorage indisponível: sem restauração */
    }
  }, [report]);

  const scopeAll = selectedPlanId === ALL;

  const activeProtocol = useMemo(() => {
    if (!report || scopeAll) return null;
    return (
      report.protocols.find((p) => p.id === selectedPlanId) ??
      report.protocols.find((p) => p.id === report.activeProtocolId) ??
      report.protocols[0] ??
      null
    );
  }, [report, selectedPlanId, scopeAll]);

  const scopedProtocols = useMemo(() => {
    if (!report) return [];
    return scopeAll ? report.protocols : activeProtocol ? [activeProtocol] : [];
  }, [report, scopeAll, activeProtocol]);

  /** Divisões do escopo; homônimas de protocolos/versões diferentes ganham sufixo. */
  const dayOptions = useMemo(() => {
    const raw: Array<{ value: string; label: string; planName: string; version: number }> = [];
    for (const p of scopedProtocols) {
      for (const label of p.dayLabels) {
        raw.push({
          value: `${p.id}${KEY_SEP}${label}`,
          label: formatDayTitle(label),
          planName: p.name,
          version: p.version,
        });
      }
    }
    const counts = new Map<string, number>();
    for (const o of raw) counts.set(o.label, (counts.get(o.label) ?? 0) + 1);
    return raw.map((o) => ({
      value: o.value,
      text: (counts.get(o.label) ?? 0) > 1 ? `${o.label} (${o.planName} v${o.version})` : o.label,
    }));
  }, [scopedProtocols]);

  const dayFilterValid = selectedDay === ALL || dayOptions.some((o) => o.value === selectedDay);
  const effectiveDay = dayFilterValid ? selectedDay : ALL;

  const scopeSessions = useMemo(() => {
    if (!report) return [];
    if (scopeAll) return report.sessions;
    if (!activeProtocol) return report.sessions;
    return report.sessions.filter((s) => sessionPlanKey(s) === activeProtocol.id);
  }, [report, scopeAll, activeProtocol]);

  const filteredSessions = useMemo(() => {
    return scopeSessions.filter((s) => {
      if (selectedWeek !== ALL && !scopeAll && s.weekNumber !== selectedWeek) return false;
      if (effectiveDay !== ALL) {
        const [planKey, label] = effectiveDay.split(KEY_SEP);
        if (sessionPlanKey(s) !== planKey || s.dayLabel !== label) return false;
      }
      return true;
    });
  }, [scopeSessions, selectedWeek, scopeAll, effectiveDay]);

  const timeZone = report?.timeZone ?? "America/Sao_Paulo";

  const timelineGroups = useMemo(
    () => limitTimelineGroups(groupSessionsByMonth(filteredSessions, timeZone), visibleCount),
    [filteredSessions, timeZone, visibleCount],
  );

  const availableProgressions: ExerciseProgressionDTO[] = useMemo(() => {
    if (!report) return [];
    const allowed = new Set(filteredSessions.map((s) => s.id));
    return report.exerciseProgressions
      .map((prog) => ({
        ...prog,
        sessions: prog.sessions.filter((s) => allowed.has(s.sessionId)),
      }))
      .filter((p) => p.sessions.length > 0);
  }, [report, filteredSessions]);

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
          label: `S${s.weekNumber} ${formatLocalDatePt(s.startedAt, timeZone).slice(0, 5)}`,
          value: s.maxLoadKg as number,
        }));
    }
    return currentProgression.sessions.flatMap((s) =>
      s.sets.map((st) => ({
        label: `S${s.weekNumber}·#${st.setNumber}`,
        value: st.loadKg,
      })),
    );
  }, [currentProgression, chartMode, timeZone]);

  const hasActiveFilter = selectedWeek !== ALL || effectiveDay !== ALL;
  const exportScope = scopeAll
    ? hasActiveFilter
      ? "filtros atuais"
      : "todos os protocolos"
    : hasActiveFilter
      ? "filtros atuais"
      : "protocolo completo";

  const handleExportCsv = () => {
    if (!report) return;
    const csv = buildProtocolHistoryCsv({ ...report, sessions: filteredSessions });
    const name = scopeAll ? "todos-os-protocolos" : (activeProtocol?.name ?? "historico");
    const suffix = hasActiveFilter ? "-filtrado" : "-completo";
    downloadCsvFile(csv, `historico-${slugify(name)}${suffix}.csv`);
  };

  const rememberScroll = () => {
    try {
      sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
    } catch {
      /* ignorar */
    }
  };

  const changePlan = (value: string) => {
    setSelectedPlanId(value);
    setSelectedWeek(ALL);
    setSelectedDay(ALL);
    setVisibleCount(PAGE_SIZE);
  };

  if (loading && !report) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Carregando histórico">
        <div className="h-28 animate-pulse rounded-2xl bg-[#1B1E1B]" />
        <div className="h-11 animate-pulse rounded-full bg-[#1B1E1B]" />
        <div className="h-12 animate-pulse rounded-2xl bg-[#1B1E1B]" />
        <div className="h-24 animate-pulse rounded-2xl bg-[#1B1E1B]" />
        <div className="h-24 animate-pulse rounded-2xl bg-[#1B1E1B]" />
      </div>
    );
  }

  if (error && !report) {
    return (
      <div
        role="alert"
        className="space-y-3 rounded-2xl border border-red-500/25 bg-[#1A1515] p-4 text-[13px] text-red-200"
      >
        <p>{error}</p>
        <button
          type="button"
          onClick={() => void loadReport()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-red-400/40 px-4 font-semibold text-red-100"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!report || (report.protocols.length === 0 && report.sessions.length === 0)) {
    return (
      <div className="rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-6 text-center">
        <Dumbbell className="mx-auto mb-2 h-6 w-6 text-[#A7ADA6]" aria-hidden="true" />
        <p className="text-[15px] font-bold text-[#F4F5F0]">Nenhum treino registrado ainda</p>
        <p className="mt-1 text-[13px] text-[#A7ADA6]">
          Quando você concluir séries, todo o histórico por semana e exercício ficará disponível aqui.
        </p>
      </div>
    );
  }

  const weekNumbers = activeProtocol
    ? Array.from({ length: activeProtocol.totalWeeks }, (_, i) => i + 1)
    : [];
  const weeksWithData = new Set(activeProtocol?.weekNumbersWithSessions ?? []);
  const headerBackground = resolveSessionBackground({ explicitAssetId: GENERIC_BACKGROUND_ID });
  const protocolForHeader = activeProtocol ?? report.protocols[0] ?? null;

  const minChart = chartPoints.length > 0 ? Math.min(...chartPoints.map((p) => p.value)) : 0;
  const maxChart = chartPoints.length > 0 ? Math.max(...chartPoints.map((p) => p.value)) : 1;
  const chartRange = Math.max(1, maxChart - minChart);

  return (
    <div className="space-y-4">
      {/* Card do protocolo */}
      {protocolForHeader && (
        <section
          aria-label="Protocolo"
          className="relative overflow-hidden rounded-2xl border border-[#30352E] bg-[#1B1E1B]"
        >
          <SessionBackground background={headerBackground} eager />
          <div className="relative flex items-start justify-between gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#CEF07B]">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#CEF07B]" />
                {scopeAll
                  ? "Todos os protocolos"
                  : `${protocolForHeader.isActive ? "Protocolo ativo" : "Protocolo anterior"} · v${protocolForHeader.version}`}
              </p>
              <h2 className="mt-1 break-words text-[22px] font-bold leading-tight text-[#F4F5F0]">
                {scopeAll ? `${report.protocols.length} protocolos` : protocolForHeader.name}
              </h2>
              {!scopeAll && (
                <p className="mt-1 text-[13px] text-[#A7ADA6]">
                  Início {formatLocalDatePt(protocolForHeader.startsAt, timeZone)}
                  {protocolForHeader.currentWeek
                    ? ` · Semana ${protocolForHeader.currentWeek} de ${protocolForHeader.totalWeeks}`
                    : ` · ${protocolForHeader.totalWeeks} ${protocolForHeader.totalWeeks === 1 ? "semana" : "semanas"}`}
                </p>
              )}
              <p className="mt-2 text-[11px] text-[#A7ADA6]">
                {!scopeAll && protocolForHeader.goal ? `${protocolForHeader.goal} · ` : ""}
                CSV exporta {exportScope}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              aria-label={`Exportar CSV (${exportScope})`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#30352E] bg-[#101211]/85 px-3.5 text-[13px] font-semibold text-[#F4F5F0] backdrop-blur-sm hover:border-[#CEF07B]/50"
            >
              <Download className="h-4 w-4 text-[#CEF07B]" aria-hidden="true" />
              CSV
            </button>
          </div>
        </section>
      )}

      {/* Versões anteriores / todos os protocolos */}
      {report.protocols.length > 1 && (
        <label className="block space-y-1 text-[12px] text-[#A7ADA6]">
          <span>Consultar protocolo</span>
          <span className="relative block">
            <select
              value={scopeAll ? ALL : (activeProtocol?.id ?? "")}
              onChange={(e) => changePlan(e.target.value)}
              className="min-h-[44px] w-full appearance-none rounded-xl border border-[#30352E] bg-[#1B1E1B] pl-3 pr-10 text-[14px] text-[#F4F5F0]"
            >
              <option value={ALL}>Todos os protocolos</option>
              {report.protocols.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (v{p.version}){p.isActive ? " — Ativo" : ""}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#A7ADA6]"
            />
          </span>
        </label>
      )}

      {/* Semanas (rolagem horizontal) + contador que respeita os filtros */}
      <div className="flex items-center gap-3">
        <div
          className="-mx-1 flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 pb-1"
          role="tablist"
          aria-label="Filtrar por semana do protocolo"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedWeek === ALL || scopeAll}
            onClick={() => {
              setSelectedWeek(ALL);
              setVisibleCount(PAGE_SIZE);
            }}
            className={`min-h-[44px] shrink-0 rounded-full border px-5 text-[14px] font-semibold transition-colors ${
              selectedWeek === ALL || scopeAll
                ? "border-[#CEF07B] bg-[#CEF07B] text-[#101211]"
                : "border-[#30352E] bg-[#1B1E1B] text-[#F4F5F0]"
            }`}
          >
            Todos
          </button>
          {!scopeAll &&
            weekNumbers.map((w) => {
              const active = selectedWeek === w;
              return (
                <button
                  key={w}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Semana ${w}${weeksWithData.has(w) ? ", com treinos registrados" : ""}`}
                  onClick={() => {
                    setSelectedWeek(w);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-5 text-[14px] font-semibold transition-colors ${
                    active
                      ? "border-[#CEF07B] bg-[#CEF07B] text-[#101211]"
                      : "border-[#30352E] bg-[#1B1E1B] text-[#F4F5F0]"
                  }`}
                >
                  Sem. {w}
                </button>
              );
            })}
        </div>
        <p className="shrink-0 text-[13px] tabular-nums text-[#A7ADA6]" aria-live="polite">
          {filteredSessions.length} {filteredSessions.length === 1 ? "sessão" : "sessões"}
        </p>
      </div>

      {/* Sessões / Por exercício */}
      <div
        role="tablist"
        aria-label="Modo de visualização"
        className="grid grid-cols-2 rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-1"
      >
        {(
          [
            ["sessions", "Sessões"],
            ["exercise", "Por exercício"],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={viewMode === mode}
            onClick={() => setViewMode(mode)}
            className={`min-h-[44px] rounded-xl px-3 text-[15px] font-bold transition-colors ${
              viewMode === mode ? "bg-[#CEF07B] text-[#101211]" : "text-[#A7ADA6]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {dayOptions.length > 0 && (
        <span className="relative block">
          <select
            aria-label="Filtrar por treino"
            value={effectiveDay}
            onChange={(e) => {
              setSelectedDay(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="min-h-[48px] w-full appearance-none rounded-2xl border border-[#30352E] bg-[#1B1E1B] pl-4 pr-11 text-[15px] text-[#F4F5F0]"
          >
            <option value={ALL}>Todos os treinos</option>
            {dayOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.text}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#A7ADA6]"
          />
        </span>
      )}

      {viewMode === "sessions" ? (
        filteredSessions.length === 0 ? (
          <div className="rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-5 text-center text-[13px] text-[#A7ADA6]">
            Nenhuma sessão registrada para o filtro selecionado.
          </div>
        ) : (
          <div className="space-y-4">
            {timelineGroups.map((group) => (
              <section key={group.key} aria-labelledby={`mes-${group.key}`}>
                <h3
                  id={`mes-${group.key}`}
                  className="mb-3 text-[18px] font-bold text-[#F4F5F0]"
                >
                  {group.label}
                </h3>
                <ol className="list-none">
                  {group.entries.map((entry, idx) => {
                    const s = entry.session;
                    const meta = getSessionStatusMeta(s.status);
                    const mins = sessionDurationMinutes(s.durationSeconds);
                    const vol = sessionVolumeKg(s);
                    const isFirst = idx === 0;
                    const isLast = idx === group.entries.length - 1;
                    const weekText = s.weekKnown ? `Sem. ${s.weekNumber}` : "Semana não informada";
                    const stats = [
                      `${s.completedSetsTotal}/${s.prescribedSetsTotal} séries`,
                      mins !== null ? `${mins} min` : null,
                      vol !== null ? `${vol.toLocaleString("pt-BR")} kg` : null,
                    ].filter(Boolean) as string[];
                    return (
                      <TimelineRow
                        key={s.id}
                        day={entry.day}
                        monthShort={entry.monthShort}
                        dotClassName={TONE_DOT[meta.tone]}
                        isFirst={isFirst}
                        isLast={isLast}
                      >
                          <Link
                            href={`/app/historico/${s.id}?from=${encodeURIComponent(
                              typeof window !== "undefined"
                                ? window.location.pathname + window.location.search
                                : "/app/historico",
                            )}`}
                            onClick={rememberScroll}
                            aria-label={`${formatDayTitle(s.dayLabel)}, ${meta.label}, ${weekText}, ${stats.join(", ")}. Abrir detalhes`}
                            className="relative block min-h-[44px] rounded-2xl border border-[#30352E] bg-[#1B1E1B] py-3 pl-3.5 pr-10 transition-colors hover:border-[#495249] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CEF07B]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={`rounded-md px-2 py-0.5 text-[12px] font-semibold ${TONE_PILL[meta.tone]}`}
                              >
                                {meta.label}
                              </span>
                              <span className="text-right text-[12px] text-[#A7ADA6]">
                                {weekText}
                              </span>
                            </div>
                            <p className="mt-2 break-words text-[16px] font-bold leading-snug text-[#F4F5F0]">
                              {formatDayTitle(s.dayLabel)}
                            </p>
                            <p className="mt-1.5 text-[13px] tabular-nums text-[#A7ADA6]">
                              {stats.join(" · ")}
                            </p>
                            <ChevronRight
                              className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#A7ADA6]"
                              aria-hidden="true"
                            />
                          </Link>
                      </TimelineRow>
                    );
                  })}
                </ol>
              </section>
            ))}
            {visibleCount < filteredSessions.length && (
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="min-h-[48px] w-full rounded-2xl border border-[#30352E] bg-[#1B1E1B] text-[14px] font-semibold text-[#F4F5F0]"
              >
                Carregar mais ({filteredSessions.length - visibleCount} restantes)
              </button>
            )}
          </div>
        )
      ) : (
        <ExerciseProgressionView
          progressions={availableProgressions}
          current={currentProgression}
          onSelect={setSelectedExerciseKey}
          chartMode={chartMode}
          onChartMode={setChartMode}
          chartPoints={chartPoints}
          minChart={minChart}
          chartRange={chartRange}
          timeZone={timeZone}
        />
      )}
    </div>
  );
}

function ExerciseProgressionView({
  progressions,
  current,
  onSelect,
  chartMode,
  onChartMode,
  chartPoints,
  minChart,
  chartRange,
  timeZone,
}: {
  progressions: ExerciseProgressionDTO[];
  current: ExerciseProgressionDTO | null;
  onSelect: (key: string) => void;
  chartMode: "max" | "set";
  onChartMode: (mode: "max" | "set") => void;
  chartPoints: Array<{ label: string; value: number }>;
  minChart: number;
  chartRange: number;
  timeZone: string;
}) {
  if (progressions.length === 0) {
    return (
      <div className="rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-5 text-center text-[13px] text-[#A7ADA6]">
        Nenhum exercício com séries registradas neste filtro.
      </div>
    );
  }
  const xAt = (i: number) =>
    chartPoints.length === 1 ? 160 : 14 + (i / (chartPoints.length - 1)) * 292;
  const yAt = (v: number) => 90 - ((v - minChart) / chartRange) * 68;
  return (
    <div className="space-y-3">
      <label className="block space-y-1 text-[12px] text-[#A7ADA6]">
        <span>Exercício</span>
        <span className="relative block">
          <select
            value={current?.exerciseKey ?? ""}
            onChange={(e) => onSelect(e.target.value)}
            className="min-h-[48px] w-full appearance-none rounded-2xl border border-[#30352E] bg-[#1B1E1B] pl-4 pr-11 text-[14px] font-medium text-[#F4F5F0]"
          >
            {progressions.map((prog) => (
              <option key={prog.exerciseKey} value={prog.exerciseKey}>
                {prog.exerciseName} ({prog.equipment})
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#A7ADA6]"
          />
        </span>
      </label>

      {current && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-3">
              <p className="text-[11px] text-[#A7ADA6]">Última carga</p>
              <p className="mt-0.5 text-[14px] font-bold tabular-nums text-[#CEF07B]">
                {current.latestLoadKg !== null ? formatKgPt(current.latestLoadKg) : "—"}
              </p>
              {current.latestSetContext && (
                <p className="text-[10px] text-[#A7ADA6]">
                  S{current.latestSetContext.setNumber} · {current.latestSetContext.reps} reps
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-3">
              <p className="text-[11px] text-[#A7ADA6]">Sessões</p>
              <p className="mt-0.5 text-[15px] font-bold tabular-nums text-[#F4F5F0]">
                {current.sessions.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-3">
              <p className="text-[11px] text-[#A7ADA6]">Variação</p>
              <p className="mt-0.5 text-[14px] font-bold tabular-nums text-[#F4F5F0]">
                {current.deltaLoadKg !== null
                  ? `${current.deltaLoadKg > 0 ? "+" : ""}${formatKgPt(current.deltaLoadKg)}`
                  : "—"}
              </p>
            </div>
          </div>

          {!current.volumeComparable && (
            <p className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
              Exercício de peso corporal/assistido sem carga externa comparável — séries exibidas
              separadamente.
            </p>
          )}

          {chartPoints.length >= 2 && current.volumeComparable && (
            <div className="space-y-2 rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#F4F5F0]">
                  <TrendingUp className="h-4 w-4 text-[#CEF07B]" aria-hidden="true" />
                  Evolução de carga (kg)
                </p>
                <div className="inline-flex rounded-xl border border-[#30352E] bg-[#101211] p-0.5 text-[12px]">
                  {(
                    [
                      ["max", "Máx./sessão"],
                      ["set", "Série a série"],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onChartMode(mode)}
                      aria-pressed={chartMode === mode}
                      className={`min-h-[36px] rounded-lg px-2.5 font-semibold ${
                        chartMode === mode ? "bg-[#CEF07B] text-[#101211]" : "text-[#A7ADA6]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <svg
                viewBox="0 0 320 110"
                className="h-28 w-full overflow-visible"
                role="img"
                aria-label={`Gráfico de evolução de cargas: ${chartPoints.length} pontos, de ${formatKgPt(chartPoints[0].value)} a ${formatKgPt(chartPoints[chartPoints.length - 1].value)}`}
              >
                <polyline
                  fill="none"
                  stroke="#CEF07B"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={chartPoints.map((p, i) => `${xAt(i)},${yAt(p.value)}`).join(" ")}
                />
                {chartPoints.map((p, i) => (
                  <circle key={`${p.label}-${i}`} cx={xAt(i)} cy={yAt(p.value)} r="3.5" fill="#CEF07B" />
                ))}
              </svg>
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-[#30352E] bg-[#1B1E1B]">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-[#30352E] text-[11px] text-[#A7ADA6]">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Semana</th>
                  <th className="px-3 py-2.5 font-medium">Data</th>
                  <th className="px-2 py-2.5 text-right font-medium">Série</th>
                  <th className="px-2 py-2.5 text-right font-medium">Carga</th>
                  <th className="px-3 py-2.5 text-right font-medium">Repetições</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums text-[#F4F5F0]">
                {current.sessions.flatMap((s) =>
                  s.sets.map((st) => (
                    <tr key={`${s.sessionId}-${st.setNumber}-${st.id ?? ""}`}>
                      <td className="px-3 py-2 text-[#A7ADA6]">{s.weekNumber}</td>
                      <td className="px-3 py-2">
                        <Link
                          href={`/app/historico/${s.sessionId}`}
                          className="underline-offset-2 hover:underline"
                        >
                          {formatLocalDatePt(s.startedAt, timeZone).slice(0, 5)}
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-right text-[#A7ADA6]">{st.setNumber}</td>
                      <td className="px-2 py-2 text-right font-semibold text-[#CEF07B]">
                        {formatKgPt(st.loadKg)}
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
    </div>
  );
}

