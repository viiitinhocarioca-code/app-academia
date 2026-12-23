"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus, Scale } from "lucide-react";
import { formatDeltaPt } from "@/modules/body-evolution/contracts";
import { WeighingFormModal } from "@/components/student/body-evolution/WeighingFormModal";
import { formatBrDate, formatKgPt } from "@/components/student/body-evolution/types";
import type { StudentHomePayload } from "./types";

interface BodyProgressHomeCardProps {
  summary: StudentHomePayload["bodyProgressSummary"];
  onUpdated: () => Promise<void> | void;
}

export function BodyProgressHomeCard({
  summary,
  onUpdated,
}: BodyProgressHomeCardProps) {
  const [modalOpen, setModalOpen] = useState(false);

  if (summary && !summary.showHomeCard) {
    return null;
  }

  const points = summary?.sparklinePoints ?? [];
  const hasSpark = points.length >= 2;

  let polyline = "";
  let areaPath = "";
  let coords: Array<{ x: number; y: number }> = [];

  if (hasSpark) {
    const w = 160;
    const h = 38;
    const padX = 6;
    const padY = 6;
    const vals = points.map((p) => p.weightKg);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(0.4, max - min);

    coords = points.map((p, idx) => ({
      x: padX + (idx / Math.max(1, points.length - 1)) * (w - padX * 2),
      y: h - padY - ((p.weightKg - min) / span) * (h - padY * 2),
    }));
    polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    areaPath = `M ${coords[0].x.toFixed(1)} ${h} L ${coords
      .map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" L ")} L ${coords[coords.length - 1].x.toFixed(1)} ${h} Z`;
  }

  return (
    <section aria-label="Meu progresso corporal">
      <div className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#222422] text-[#CBEA77]">
              <Scale className="h-4 w-4" />
            </span>
            <h2 className="truncate text-sm font-bold text-[#F5F5F5]">
              Meu progresso corporal
            </h2>
          </div>

          {summary && summary.pendingConfirmCount > 0 && (
            <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              {summary.pendingConfirmCount} pendente
            </span>
          )}
        </div>

        {!summary || !summary.hasRecords ? (
          <div className="mt-3 space-y-3">
            <p className="text-xs leading-relaxed text-[#A1A1AA]">
              Acompanhe peso e composição corporal ao longo dos treinos. Registre sua primeira pesagem para iniciar seu histórico.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#CBEA77] px-3 text-xs font-bold text-[#0D0F0F]"
              >
                <Plus className="h-3.5 w-3.5" />
                Registrar peso
              </button>
              <Link
                href="/app/evolucao-corporal"
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-[#2D302D] bg-[#222422] px-3 text-xs font-semibold text-[#F5F5F5]"
              >
                Ver evolução
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-[12px] bg-[#222422] px-2 py-2">
                <p className="text-[10px] text-[#A1A1AA]">Inicial</p>
                <p className="mt-0.5 text-xs font-bold tabular-nums text-[#F5F5F5]">
                  {formatKgPt(summary.initialWeightKg)}
                </p>
              </div>
              <div className="rounded-[12px] bg-[#222422] px-2 py-2">
                <p className="text-[10px] text-[#A1A1AA]">Atual</p>
                <p className="mt-0.5 text-xs font-bold tabular-nums text-[#CBEA77]">
                  {formatKgPt(summary.currentWeightKg)}
                </p>
              </div>
              <div className="rounded-[12px] bg-[#222422] px-2 py-2">
                <p className="text-[10px] text-[#A1A1AA]">Variação</p>
                <p className="mt-0.5 text-xs font-bold tabular-nums text-[#F5F5F5]">
                  {formatDeltaPt(summary.weightDeltaKg, "kg")}
                </p>
              </div>
            </div>

            {hasSpark && (
              <svg
                viewBox="0 0 160 38"
                className="h-9 w-full"
                role="img"
                aria-label="Minigráfico de evolução corporal"
              >
                <defs>
                  <linearGradient id="bodyHomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#CBEA77" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#CBEA77" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={areaPath} fill="url(#bodyHomeGrad)" />
                <polyline
                  fill="none"
                  stroke="#CBEA77"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polyline}
                />
                {coords.map((c, i) => (
                  <circle key={i} cx={c.x} cy={c.y} r="2.4" fill="#CBEA77" />
                ))}
              </svg>
            )}

            {summary.extraMetrics.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {summary.extraMetrics.map((m) => (
                  <span
                    key={m.code}
                    className="rounded-full border border-[#2D302D] bg-[#222422] px-2.5 py-1 text-[10px] tabular-nums text-[#D4D4D8]"
                  >
                    {m.namePt}: <strong className="text-[#F5F5F5]">{m.value} {m.unit}</strong>
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A1A1AA]">
              <span>Última: {formatBrDate(summary.lastWeighingDate)}</span>
              {summary.nextWeighingDate && (
                <span>Próxima: {formatBrDate(summary.nextWeighingDate)}</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#CBEA77] px-3 text-xs font-bold text-[#0D0F0F]"
              >
                <Plus className="h-3.5 w-3.5" />
                Registrar peso
              </button>
              <Link
                href="/app/evolucao-corporal"
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-[#2D302D] bg-[#222422] px-3 text-xs font-semibold text-[#F5F5F5]"
              >
                Ver evolução
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>

      <WeighingFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={onUpdated}
      />
    </section>
  );
}
