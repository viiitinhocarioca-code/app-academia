"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Award, History, TrendingUp } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Card } from "@/components/ui/primitives";
import { DEMO_PROGRESS_SERIES } from "@/data/demo";

export default function StudentEvolutionPage() {
  const keys = Object.keys(DEMO_PROGRESS_SERIES);
  const [selectedKey, setSelectedKey] = useState(keys[0]);
  const series = DEMO_PROGRESS_SERIES[selectedKey];

  const values = series.points.map((p) => p.value);
  const minVal = Math.min(...values) - 5;
  const maxVal = Math.max(...values) + 5;
  const width = 320;
  const height = 140;

  const coords = series.points.map((pt, i) => {
    const x = 20 + (i * (width - 40)) / Math.max(1, series.points.length - 1);
    const y =
      height -
      24 -
      ((pt.value - minVal) / Math.max(1, maxVal - minVal)) * (height - 44);
    return { x, y, ...pt };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const delta =
    series.points[series.points.length - 1].value - series.points[0].value;

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#F5F5F5]">
              Evolução
            </h1>
            <p className="text-xs text-[#A1A1AA]">
              Progressão de cargas e recordes pessoais
            </p>
          </div>
          <Link
            href="/app/historico"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] bg-[#171717] px-3 text-xs font-medium text-[#F5F5F5] border border-white/[0.08]"
          >
            <History className="h-3.5 w-3.5 text-[#CDFA48]" />
            Histórico
          </Link>
        </div>
      }
    >
      {/* Seletor de exercício */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setSelectedKey(key)}
            className={`min-h-[40px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors ${
              selectedKey === key
                ? "bg-[#CDFA48] text-[#090909]"
                : "border border-white/[0.08] bg-[#171717] text-[#A1A1AA]"
            }`}
          >
            {DEMO_PROGRESS_SERIES[key].label}
          </button>
        ))}
      </div>

      {/* Gráfico SVG limpo de progressão */}
      <Card padding="lg" className="mt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-[#A1A1AA]">Carga máxima nas últimas 6 semanas</p>
            <h2 className="mt-1 text-lg font-bold text-[#F5F5F5]">
              {series.label}
            </h2>
          </div>
          <Badge tone="accent">
            <TrendingUp className="h-3 w-3" />+{delta} kg
          </Badge>
        </div>

        <div className="mt-4 overflow-hidden rounded-[16px] bg-[#090909] p-3">
          <svg viewBox={`0 0 ${width} ${height}`} className="h-40 w-full">
            <polyline
              fill="none"
              stroke="#CDFA48"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
            {coords.map((pt) => (
              <g key={pt.week}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="4.5"
                  fill="#090909"
                  stroke="#CDFA48"
                  strokeWidth="2.5"
                />
                <text
                  x={pt.x}
                  y={height - 5}
                  textAnchor="middle"
                  fill="#A1A1AA"
                  fontSize="10"
                >
                  {pt.week}
                </text>
                <text
                  x={pt.x}
                  y={pt.y - 10}
                  textAnchor="middle"
                  fill="#F5F5F5"
                  fontSize="10"
                  fontWeight="600"
                >
                  {pt.value}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </Card>

      {/* Recordes Pessoais */}
      <section className="mt-5 space-y-3">
        <h2 className="text-base font-semibold text-[#F5F5F5]">
          Recordes pessoais (PRs)
        </h2>
        {[
          { exercise: "Agachamento Livre com Barra", load: "92,5 kg × 6", date: "09 Dez" },
          { exercise: "Supino Reto com Barra", load: "72,5 kg × 8", date: "11 Dez" },
          { exercise: "Remada Curvada com Barra", load: "60 kg × 8", date: "13 Dez" },
        ].map((pr) => (
          <Card key={pr.exercise} padding="sm">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#242424] text-[#CDFA48]">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">
                    {pr.exercise}
                  </p>
                  <p className="text-xs text-[#A1A1AA]">{pr.date}</p>
                </div>
              </div>
              <span className="tabular-nums text-sm font-bold text-[#CDFA48]">
                {pr.load}
              </span>
            </div>
          </Card>
        ))}
      </section>
    </StudentShell>
  );
}
