"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Download } from "lucide-react";
import {
  computeBodyComparison,
  formatDeltaPt,
  type BodyComparisonResult,
} from "@/modules/body-evolution/contracts";
import { formatBrDate, type BodyEvolutionOverviewPayload } from "./types";

interface ComparisonTabProps {
  data: BodyEvolutionOverviewPayload;
  reportEndpoint?: string;
}

export function ComparisonTab({
  data,
  reportEndpoint = "/api/student/body-evolution/report",
}: ComparisonTabProps) {
  const { assessments, workoutPlans, mealPlans } = data;
  const chronological = useMemo(
    () => [...assessments].reverse(),
    [assessments],
  );

  const [baselineId, setBaselineId] = useState<string>(
    () => chronological[0]?.id ?? "",
  );
  const [currentId, setCurrentId] = useState<string>(
    () => chronological[chronological.length - 1]?.id ?? "",
  );
  const [scopeLabel, setScopeLabel] = useState<string | null>(null);
  const [remoteComparison, setRemoteComparison] = useState<BodyComparisonResult | null>(null);
  const [remoteMsg, setRemoteMsg] = useState<string | null>(null);

  const activeComparison = useMemo(() => {
    if (remoteComparison) return remoteComparison;
    const a = assessments.find((x) => x.id === baselineId) ?? chronological[0];
    const b =
      assessments.find((x) => x.id === currentId) ??
      chronological[chronological.length - 1];
    if (!a || !b || a.id === b.id) return null;
    return computeBodyComparison(a, b);
  }, [remoteComparison, assessments, baselineId, currentId, chronological]);

  async function applyProtocolCompare(kind: "workout" | "meal", id: string) {
    setRemoteMsg(null);
    setRemoteComparison(null);
    if (!id) {
      setScopeLabel(null);
      return;
    }
    const qs =
      kind === "workout"
        ? `workoutPlanId=${encodeURIComponent(id)}`
        : `mealPlanId=${encodeURIComponent(id)}`;
    const res = await fetch(`/api/student/body-evolution/compare?${qs}`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const json = (await res.json()) as {
      scopeLabel: string;
      count: number;
      comparison: BodyComparisonResult | null;
    };
    setScopeLabel(json.scopeLabel);
    if (json.comparison) {
      setRemoteComparison(json.comparison);
    } else {
      setRemoteMsg(
        `Este período possui apenas ${json.count} avaliação registrada. São necessárias pelo menos 2 para gerar comparativo.`,
      );
    }
  }

  function selectFirstVsLast() {
    setRemoteComparison(null);
    setScopeLabel(null);
    setRemoteMsg(null);
    if (chronological.length >= 2) {
      setBaselineId(chronological[0].id);
      setCurrentId(chronological[chronological.length - 1].id);
    }
  }

  function selectLastConsecutive() {
    setRemoteComparison(null);
    setScopeLabel(null);
    setRemoteMsg(null);
    if (chronological.length >= 2) {
      setBaselineId(chronological[chronological.length - 2].id);
      setCurrentId(chronological[chronological.length - 1].id);
    }
  }

  const pdfHref = activeComparison
    ? `${reportEndpoint}?format=pdf&baselineId=${encodeURIComponent(activeComparison.baselineId)}&currentId=${encodeURIComponent(activeComparison.currentId)}`
    : `${reportEndpoint}?format=pdf`;

  if (chronological.length < 2) {
    return (
      <div className="rounded-[18px] border border-dashed border-[#2D302D] bg-[#181A19] p-6 text-center space-y-2">
        <p className="text-sm font-semibold text-[#F5F5F5]">
          Registre pelo menos 2 avaliações para comparar
        </p>
        <p className="text-xs text-[#A1A1AA]">
          O comparativo utiliza apenas medições reais e não classifica aumentos ou reduções automaticamente como bons ou ruins.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={selectFirstVsLast}
            className="min-h-[34px] rounded-full border border-[#2D302D] bg-[#222422] px-3 text-[11px] font-medium text-[#F5F5F5] hover:border-[#CBEA77]"
          >
            Primeira × Última
          </button>
          <button
            type="button"
            onClick={selectLastConsecutive}
            className="min-h-[34px] rounded-full border border-[#2D302D] bg-[#222422] px-3 text-[11px] font-medium text-[#F5F5F5] hover:border-[#CBEA77]"
          >
            Consecutivas
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="space-y-1 text-[11px]">
            <span className="text-[#A1A1AA]">Avaliação inicial</span>
            <select
              aria-label="Avaliação inicial"
              value={baselineId}
              onChange={(e) => {
                setRemoteComparison(null);
                setScopeLabel(null);
                setRemoteMsg(null);
                setBaselineId(e.target.value);
              }}
              className="min-h-[40px] w-full rounded-[10px] border border-[#2D302D] bg-[#222422] px-2.5 text-xs text-[#F5F5F5]"
            >
              {chronological.map((a) => (
                <option key={a.id} value={a.id}>
                  {formatBrDate(a.localDate)} · {a.weightKg} kg
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-[11px]">
            <span className="text-[#A1A1AA]">Avaliação comparada</span>
            <select
              aria-label="Avaliação comparada"
              value={currentId}
              onChange={(e) => {
                setRemoteComparison(null);
                setScopeLabel(null);
                setRemoteMsg(null);
                setCurrentId(e.target.value);
              }}
              className="min-h-[40px] w-full rounded-[10px] border border-[#2D302D] bg-[#222422] px-2.5 text-xs text-[#F5F5F5]"
            >
              {chronological.map((a) => (
                <option key={a.id} value={a.id}>
                  {formatBrDate(a.localDate)} · {a.weightKg} kg
                </option>
              ))}
            </select>
          </label>
        </div>

        {(workoutPlans.length > 0 || mealPlans.length > 0) && (
          <div className="grid grid-cols-1 gap-2 border-t border-[#2D302D] pt-3 sm:grid-cols-2">
            {workoutPlans.length > 0 && (
              <label className="space-y-1 text-[11px]">
                <span className="text-[#A1A1AA]">Por protocolo de treino</span>
                <select
                  aria-label="Comparar por protocolo de treino"
                  defaultValue=""
                  onChange={(e) => void applyProtocolCompare("workout", e.target.value)}
                  className="min-h-[38px] w-full rounded-[10px] border border-[#2D302D] bg-[#222422] px-2.5 text-xs text-[#F5F5F5]"
                >
                  <option value="">Selecionar protocolo...</option>
                  {workoutPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {mealPlans.length > 0 && (
              <label className="space-y-1 text-[11px]">
                <span className="text-[#A1A1AA]">Por plano alimentar</span>
                <select
                  aria-label="Comparar por plano alimentar"
                  defaultValue=""
                  onChange={(e) => void applyProtocolCompare("meal", e.target.value)}
                  className="min-h-[38px] w-full rounded-[10px] border border-[#2D302D] bg-[#222422] px-2.5 text-xs text-[#F5F5F5]"
                >
                  <option value="">Selecionar plano...</option>
                  {mealPlans.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (v{m.version})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        {scopeLabel && (
          <p className="text-[11px] font-medium text-[#CBEA77]">{scopeLabel}</p>
        )}
        {remoteMsg && (
          <p className="text-xs text-[#A1A1AA]">{remoteMsg}</p>
        )}
      </div>

      {activeComparison && (
        <div className="space-y-3">
          {activeComparison.hasIncompatibleProprietaryMetrics && (
            <div className="flex items-start gap-2 rounded-[14px] border border-amber-400/35 bg-amber-500/10 p-3 text-[11px] text-amber-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <p>
                Índices proprietários vindos de fabricantes distintos não são subtraídos diretamente para evitar comparações imprecisas.
              </p>
            </div>
          )}

          <div className="overflow-hidden rounded-[18px] border border-[#2D302D] bg-[#181A19]">
            <div className="grid grid-cols-[1.3fr_0.8fr_0.8fr_0.9fr] gap-1.5 border-b border-[#2D302D] bg-[#1F2220] px-3 py-2.5 text-[10px] font-semibold uppercase text-[#A1A1AA]">
              <span>Indicador</span>
              <span className="text-right">
                {formatBrDate(activeComparison.baselineDate)}
              </span>
              <span className="text-right">
                {formatBrDate(activeComparison.currentDate)}
              </span>
              <span className="text-right">Diferença</span>
            </div>

            <ul className="divide-y divide-[#2D302D]/70 text-xs">
              {activeComparison.rows.map((r) => (
                <li
                  key={r.metricCode}
                  className="grid grid-cols-[1.3fr_0.8fr_0.8fr_0.9fr] items-center gap-1.5 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#F5F5F5]">{r.namePt}</p>
                    {!r.comparable && r.incompatibilityReason && (
                      <p className="text-[9px] leading-tight text-amber-300">
                        Não comparável entre marcas
                      </p>
                    )}
                  </div>
                  <span className="text-right tabular-nums text-[#D4D4D8]">
                    {r.baselineValue !== null ? `${r.baselineValue}` : "—"}
                  </span>
                  <span className="text-right tabular-nums text-[#F5F5F5]">
                    {r.currentValue !== null ? `${r.currentValue}` : "—"}
                  </span>
                  <span className="text-right font-semibold tabular-nums text-[#CBEA77]">
                    {r.comparable ? formatDeltaPt(r.delta, r.deltaUnit) : "—"}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <a
            href={pdfHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEA77] px-4 text-xs font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189]"
          >
            <Download className="h-4 w-4" />
            Exportar relatório em PDF
          </a>

          <p className="text-center text-[10px] leading-relaxed text-[#A1A1AA]">
            Variações exibidas de forma neutra conforme valores armazenados. Não há classificação automática de ganho ou perda como positivo ou negativo.
          </p>
        </div>
      )}
    </div>
  );
}
