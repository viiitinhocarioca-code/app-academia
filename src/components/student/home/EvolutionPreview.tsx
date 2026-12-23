"use client";

import { useId } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { StudentHomePayload } from "./types";

interface EvolutionPreviewProps {
  /** Série real e comparável do módulo de evolução; null = dados insuficientes. */
  preview: StudentHomePayload["evolutionPreview"];
}

const W = 160;
const H = 64;
const PAD_X = 8;
const PAD_Y = 10;

export function EvolutionPreview({ preview }: EvolutionPreviewProps) {
  const gradId = useId().replace(/:/g, "");
  const points = preview?.points ?? [];
  const hasEnoughData = points.length >= 2;

  let coords: Array<{ x: number; y: number }> = [];
  let areaPath = "";
  if (hasEnoughData) {
    const values = points.map((p) => p.maxLoadKg);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    coords = values.map((v, i) => ({
      x: Number((PAD_X + (i / (values.length - 1)) * (W - PAD_X * 2)).toFixed(1)),
      y: Number((H - PAD_Y - ((v - min) / span) * (H - PAD_Y * 2)).toFixed(1)),
    }));
    areaPath = `M ${coords[0].x} ${H} L ${coords.map((p) => `${p.x} ${p.y}`).join(" L ")} L ${
      coords[coords.length - 1].x
    } ${H} Z`;
  }

  const first = points[0]?.maxLoadKg;
  const last = points[points.length - 1]?.maxLoadKg;
  const chartLabel = hasEnoughData
    ? `Evolução de carga em ${preview?.exerciseName}: de ${first} kg a ${last} kg em ${points.length} sessões`
    : "Dados insuficientes para o gráfico de evolução";

  return (
    <section aria-label="Evolução de cargas">
      <Link
        href="/app/evolucao"
        className="flex min-h-[88px] items-center gap-3 rounded-[16px] border border-[#2C322E] bg-[#191D1B] p-3 transition-colors hover:border-[#495249] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CDEF7F]"
      >
        <div className="w-[46%] max-w-[190px] shrink-0 overflow-hidden rounded-[12px] bg-[#101211]">
          {hasEnoughData ? (
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="block h-auto w-full"
              role="img"
              aria-label={chartLabel}
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#CDEF7F" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#CDEF7F" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75].map((f) => (
                <line
                  key={f}
                  x1="0"
                  x2={W}
                  y1={H * f}
                  y2={H * f}
                  stroke="#2C322E"
                  strokeWidth="1"
                  strokeDasharray="2 4"
                />
              ))}
              <path d={areaPath} fill={`url(#${gradId})`} />
              <polyline
                fill="none"
                stroke="#CDEF7F"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={coords.map((p) => `${p.x},${p.y}`).join(" ")}
              />
              {coords.map((p, i) => (
                <circle key={`${p.x}-${i}`} cx={p.x} cy={p.y} r="2.8" fill="#101211" stroke="#CDEF7F" strokeWidth="1.6" />
              ))}
            </svg>
          ) : (
            <div className="flex h-16 flex-col justify-center gap-1.5 px-3" role="img" aria-label={chartLabel}>
              <div className="border-t border-dashed border-[#3A413C]" />
              <span className="text-[11px] leading-tight text-[#A7ADA7]">
                Dados insuficientes
              </span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold leading-snug text-[#F3F5F1]">Evolução de cargas</p>
          <p className="mt-0.5 text-[13px] text-[#A7ADA7]">Acompanhar progresso</p>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-[#A7ADA7]" aria-hidden="true" />
      </Link>
    </section>
  );
}
