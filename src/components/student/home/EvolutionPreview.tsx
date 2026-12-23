"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { StudentHomePayload } from "./types";

interface EvolutionPreviewProps {
  recentSessions: StudentHomePayload["recentSessions"];
}

export function EvolutionPreview({ recentSessions }: EvolutionPreviewProps) {
  const chronological = [...recentSessions]
    .slice(0, 6)
    .reverse()
    .map((s) => (s.totalVolumeKg > 0 ? s.totalVolumeKg : s.completedSets));

  const hasEnoughData = chronological.length >= 2;

  let linePoints = "";
  let areaPath = "";
  let coords: Array<{ x: number; y: number }> = [];

  if (hasEnoughData) {
    const width = 180;
    const height = 42;
    const padX = 8;
    const padY = 8;
    const min = Math.min(...chronological);
    const max = Math.max(...chronological);
    const span = max - min || 1;

    coords = chronological.map((val, idx) => {
      const x =
        padX + (idx / Math.max(1, chronological.length - 1)) * (width - padX * 2);
      const y = height - padY - ((val - min) / span) * (height - padY * 2);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    });

    linePoints = coords.map((p) => `${p.x},${p.y}`).join(" ");
    const first = coords[0];
    const last = coords[coords.length - 1];
    areaPath = `M ${first.x} ${height} L ${coords
      .map((p) => `${p.x} ${p.y}`)
      .join(" L ")} L ${last.x} ${height} Z`;
  }

  return (
    <section aria-label="Evolução">
      <Link
        href="/app/evolucao"
        className="flex min-h-[68px] items-center justify-between gap-3 rounded-[16px] border border-[#2D302D] bg-[#181A19] px-4 py-3 transition-colors hover:bg-[#222422]"
      >
        <div className="min-w-0 flex-1">
          {hasEnoughData ? (
            <svg
              viewBox="0 0 180 42"
              className="h-10 w-full max-w-[190px]"
              role="img"
              aria-label="Minigráfico real dos últimos treinos"
            >
              <defs>
                <linearGradient id="evoPreviewGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#CBEA77" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#CBEA77" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#evoPreviewGrad)" />
              <polyline
                fill="none"
                stroke="#CBEA77"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={linePoints}
              />
              {coords.map((p, idx) => (
                <circle
                  key={`${p.x}-${p.y}-${idx}`}
                  cx={p.x}
                  cy={p.y}
                  r="3"
                  fill="#CBEA77"
                />
              ))}
            </svg>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="h-px w-full max-w-[150px] border-t border-dashed border-[#3F433F]" />
              <span className="truncate text-[11px] text-[#A1A1AA]">
                Sem histórico suficiente
              </span>
            </div>
          )}
        </div>

        <span className="h-8 w-px shrink-0 bg-[#2D302D]" aria-hidden="true" />

        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-[#F5F5F5]">
          Ver evolução
          <ChevronRight className="h-4 w-4 text-[#A1A1AA]" />
        </span>
      </Link>
    </section>
  );
}
