"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, CalendarClock, Plus } from "lucide-react";
import {
  formatDeltaPt,
  type EvolutionPeriodFilter,
} from "@/modules/body-evolution/contracts";
import {
  formatBrDate,
  formatKgPt,
  type BodyEvolutionOverviewPayload,
} from "./types";

const PERIODS: Array<{ value: EvolutionPeriodFilter; label: string }> = [
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
  { value: "90d", label: "90 dias" },
  { value: "6m", label: "6 meses" },
  { value: "1y", label: "1 ano" },
  { value: "all", label: "Tudo" },
  { value: "custom", label: "Personalizado" },
];

interface OverviewTabProps {
  data: BodyEvolutionOverviewPayload;
  period: EvolutionPeriodFilter;
  customStart: string;
  customEnd: string;
  onChangePeriod: (p: EvolutionPeriodFilter) => void;
  onChangeCustomRange: (start: string, end: string) => void;
  onChangeMetric: (code: string) => void;
  onOpenWeighModal: () => void;
  onConfirmPending: (assessmentId: string) => Promise<void>;
}

export function OverviewTab({
  data,
  period,
  customStart,
  customEnd,
  onChangePeriod,
  onChangeCustomRange,
  onChangeMetric,
  onOpenWeighModal,
  onConfirmPending,
}: OverviewTabProps) {
  const { summary, series, metricsCatalog, selectedMetricCode, pendingConfirmations } = data;
  const activeMetric = metricsCatalog.find((m) => m.code === selectedMetricCode) ?? metricsCatalog[0];

  const hasChart = series.length >= 2;
  const chartW = 320;
  const chartH = 128;
  const padX = 24;
  const padY = 20;

  let polyline = "";
  let areaPath = "";
  let coords: Array<{ x: number; y: number; value: number; date: string }> = [];

  if (hasChart) {
    const vals = series.map((s) => s.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(0.4, max - min);
    coords = series.map((p, idx) => ({
      x: padX + (idx / Math.max(1, series.length - 1)) * (chartW - padX * 2),
      y: chartH - padY - ((p.value - min) / span) * (chartH - padY * 2),
      value: p.value,
      date: p.date,
    }));
    polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    areaPath = `M ${coords[0].x.toFixed(1)} ${chartH - padY} L ${coords
      .map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" L ")} L ${coords[coords.length - 1].x.toFixed(1)} ${chartH - padY} Z`;
  }

  return (
    <div className="space-y-4">
      {pendingConfirmations.length > 0 && (
        <div className="rounded-[16px] border border-amber-400/35 bg-amber-500/10 p-3.5 space-y-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="min-w-0 text-xs text-amber-100">
              <p className="font-semibold">
                {pendingConfirmations.length} leitura(s) de balança compartilhada aguardando confirmação
              </p>
              <p className="mt-0.5 text-amber-200/80">
                Elas não entram no gráfico até você confirmar que pertencem a você.
              </p>
            </div>
          </div>
          {pendingConfirmations.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-[#181A19] px-3 py-2 text-xs"
            >
              <span className="tabular-nums text-[#F5F5F5]">
                {formatBrDate(p.localDate)} · <strong>{formatKgPt(p.weightKg)}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onConfirmPending(p.id)}
                  className="rounded-full bg-[#CBEA77] px-3 py-1 text-[11px] font-bold text-[#0D0F0F]"
                >
                  Confirmar
                </button>
                <Link
                  href={`/app/evolucao-corporal/${p.id}`}
                  className="rounded-full border border-[#2D302D] px-2.5 py-1 text-[11px] text-[#D4D4D8]"
                >
                  Detalhes
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5">
          <p className="text-[11px] text-[#A1A1AA]">Peso inicial</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#F5F5F5]">
            {formatKgPt(summary.initialWeightKg)}
          </p>
          <p className="mt-0.5 text-[10px] text-[#A1A1AA]">
            {summary.initialDate ? formatBrDate(summary.initialDate) : "Sem registro"}
          </p>
        </div>

        <div className="rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5">
          <p className="text-[11px] text-[#A1A1AA]">Peso atual</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#CBEA77]">
            {formatKgPt(summary.currentWeightKg)}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-[#A1A1AA]">
            {summary.lastSourceLabel ?? "Sem registro"}
          </p>
        </div>

        <div className="rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5">
          <p className="text-[11px] text-[#A1A1AA]">Variação total</p>
          <p className="mt-1 text-base font-bold tabular-nums text-[#F5F5F5]">
            {formatDeltaPt(summary.totalDeltaKg, "kg")}
          </p>
        </div>

        <div className="rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5">
          <p className="text-[11px] text-[#A1A1AA]">Desde a última</p>
          <p className="mt-1 text-base font-bold tabular-nums text-[#F5F5F5]">
            {formatDeltaPt(summary.deltaFromPreviousKg, "kg")}
          </p>
        </div>
      </div>

      {/* Filtros de período + Indicador + Gráfico */}
      <div className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-3.5">
        <div className="flex flex-wrap gap-1.5">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => onChangePeriod(p.value)}
              className={`min-h-[32px] rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
                period === p.value
                  ? "border-[#CBEA77] bg-[#CBEA77]/15 text-[#CBEA77]"
                  : "border-[#2D302D] bg-[#222422] text-[#A1A1AA]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {period === "custom" && (
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              aria-label="Data inicial"
              value={customStart}
              onChange={(e) => onChangeCustomRange(e.target.value, customEnd)}
              className="min-h-[38px] rounded-[10px] border border-[#2D302D] bg-[#222422] px-2.5 text-xs text-[#F5F5F5]"
            />
            <input
              type="date"
              aria-label="Data final"
              value={customEnd}
              onChange={(e) => onChangeCustomRange(customStart, e.target.value)}
              className="min-h-[38px] rounded-[10px] border border-[#2D302D] bg-[#222422] px-2.5 text-xs text-[#F5F5F5]"
            />
          </div>
        )}

        <label className="block space-y-1 text-xs">
          <span className="text-[#A1A1AA]">Indicador no gráfico</span>
          <select
            aria-label="Indicador no gráfico"
            value={selectedMetricCode}
            onChange={(e) => onChangeMetric(e.target.value)}
            className="min-h-[42px] w-full rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5]"
          >
            {metricsCatalog.map((m) => (
              <option key={m.code} value={m.code}>
                {m.namePt} ({m.unit})
              </option>
            ))}
          </select>
        </label>

        {!hasChart ? (
          <div className="rounded-[14px] border border-dashed border-[#2D302D] bg-[#141615] p-5 text-center space-y-2">
            <p className="text-xs font-semibold text-[#F5F5F5]">
              {series.length === 0
                ? "Nenhum registro real neste período"
                : "Apenas 1 registro encontrado neste período"}
            </p>
            <p className="text-[11px] text-[#A1A1AA]">
              O gráfico exibe exclusivamente medições reais — lacunas não são preenchidas com zeros ou estimativas fictícias.
            </p>
            <button
              type="button"
              onClick={onOpenWeighModal}
              className="mt-1 inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#CBEA77] px-4 text-xs font-bold text-[#0D0F0F]"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar pesagem
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="h-36 w-full overflow-visible"
              role="img"
              aria-label={`Gráfico de evolução: ${activeMetric.namePt}`}
            >
              <defs>
                <linearGradient id="evoBodyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#CBEA77" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#CBEA77" stopOpacity="0" />
                </linearGradient>
              </defs>
              <line
                x1={padX}
                y1={chartH - padY}
                x2={chartW - padX}
                y2={chartH - padY}
                stroke="#2D302D"
                strokeWidth="1"
              />
              <path d={areaPath} fill="url(#evoBodyGrad)" />
              <polyline
                fill="none"
                stroke="#CBEA77"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polyline}
              />
              {coords.map((c, idx) => (
                <g key={`${c.date}-${idx}`}>
                  <circle cx={c.x} cy={c.y} r="3.8" fill="#CBEA77" />
                  {(coords.length <= 7 || idx === 0 || idx === coords.length - 1) && (
                    <text
                      x={c.x}
                      y={c.y - 8}
                      textAnchor="middle"
                      fill="#F5F5F5"
                      fontSize="9"
                      fontWeight="600"
                    >
                      {c.value}
                    </text>
                  )}
                </g>
              ))}
            </svg>
            <div className="flex justify-between text-[10px] tabular-nums text-[#A1A1AA]">
              <span>{formatBrDate(series[0].date)}</span>
              <span>{series.length} medições ({activeMetric.unit})</span>
              <span>{formatBrDate(series[series.length - 1].date)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Última avaliação & Próxima pesagem */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5 text-xs">
          <p className="text-[#A1A1AA]">Última avaliação corporal</p>
          <p className="mt-1 font-semibold text-[#F5F5F5]">
            {summary.lastWeighingDate ? formatBrDate(summary.lastWeighingDate) : "Nenhuma"}
          </p>
          <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
            Origem: {summary.lastSourceLabel ?? "—"}
          </p>
        </div>

        <div className="rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5 text-xs">
          <p className="flex items-center gap-1.5 text-[#A1A1AA]">
            <CalendarClock className="h-3.5 w-3.5 text-[#CBEA77]" />
            Próxima pesagem
          </p>
          <p className="mt-1 font-semibold text-[#F5F5F5]">
            {summary.nextWeighingDate
              ? formatBrDate(summary.nextWeighingDate)
              : "Não agendada"}
          </p>
          <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
            Configure na aba Dispositivos
          </p>
        </div>
      </div>
    </div>
  );
}
