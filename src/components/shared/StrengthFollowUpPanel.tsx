"use client";

import React from "react";
import { Hourglass, Minus, TrendingDown, TrendingUp } from "lucide-react";
import type { RaioXFollowUpDTO } from "@/modules/raio-x/service";

const STATUS: Record<
  RaioXFollowUpDTO["status"],
  { title: string; icon: typeof TrendingUp; cls: string }
> = {
  IMPROVED: { title: "A força voltou a subir", icon: TrendingUp, cls: "text-[#CDFA48]" },
  STABLE: { title: "Força estável depois do ajuste", icon: Minus, cls: "text-[#A1A1AA]" },
  DECLINED: { title: "A força continua caindo", icon: TrendingDown, cls: "text-amber-300" },
  WAITING: { title: "Ajuste em acompanhamento", icon: Hourglass, cls: "text-[#A1A1AA]" },
  INSUFFICIENT: { title: "Ajuste em acompanhamento", icon: Hourglass, cls: "text-[#A1A1AA]" },
};
const ROLE = { TRAINER: "personal", NUTRITIONIST: "nutricionista" } as const;

const W = 320;
const H = 132;
const PAD = { left: 8, right: 44, top: 22, bottom: 22 };

function weekLabel(week: number) {
  return week < 0 ? `${-week} sem. antes` : `semana ${week + 1} depois`;
}

function change(index: number) {
  const pct = Math.round(index - 100);
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

function Chart({ weeks }: { weeks: RaioXFollowUpDTO["weeks"] }) {
  const first = weeks[0].week;
  const last = weeks[weeks.length - 1].week;
  const values = weeks.map((w) => w.index);
  const min = Math.min(100, ...values) - 2;
  const max = Math.max(100, ...values) + 2;
  const x = (week: number) =>
    PAD.left + ((week - first) / Math.max(1, last - first)) * (W - PAD.left - PAD.right);
  const y = (index: number) =>
    PAD.top + ((max - index) / (max - min)) * (H - PAD.top - PAD.bottom);
  // O ajuste acontece entre a última semana de antes e a primeira de depois.
  const adjustX = x(-0.5);
  const end = weeks[weeks.length - 1];

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[480px]" aria-hidden="true">
        <line x1={PAD.left} x2={W - PAD.right} y1={y(100)} y2={y(100)} stroke="#3F3F46" />
        <line
          x1={adjustX}
          x2={adjustX}
          y1={PAD.top - 6}
          y2={H - PAD.bottom}
          stroke="#A1A1AA"
          strokeWidth="1.5"
          strokeDasharray="6 4"
        />
        <text x={adjustX} y={11} textAnchor="middle" fontSize="11" fill="#D4D4D8">
          ajuste
        </text>
        <polyline
          points={weeks.map((w) => `${x(w.week)},${y(w.index)}`).join(" ")}
          fill="none"
          stroke="#CDFA48"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {weeks.map((w) => (
          <g key={w.week}>
            <circle cx={x(w.week)} cy={y(w.index)} r="4" fill="#CDFA48" stroke="#171717" strokeWidth="2" />
            <circle cx={x(w.week)} cy={y(w.index)} r="13" fill="transparent">
              <title>{`${weekLabel(w.week)}: ${change(w.index)}`}</title>
            </circle>
          </g>
        ))}
        <text x={x(end.week) + 9} y={y(end.index) + 4} fontSize="12" fontWeight="600" fill="#F5F5F5">
          {change(end.index)}
        </text>
        <text x={PAD.left} y={H - 5} fontSize="11" fill="#A1A1AA">
          {weekLabel(first)}
        </text>
        <text x={W - PAD.right} y={H - 5} textAnchor="end" fontSize="11" fill="#A1A1AA">
          {weekLabel(last)}
        </text>
      </svg>
      <table className="sr-only">
        <caption>Força por semana, em relação à média antes do ajuste</caption>
        <tbody>
          {weeks.map((w) => (
            <tr key={w.week}>
              <th scope="row">{weekLabel(w.week)}</th>
              <td>{change(w.index)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function StrengthFollowUpPanel({ followUp }: { followUp: RaioXFollowUpDTO }) {
  const meta = STATUS[followUp.status];
  const Icon = meta.icon;
  const [, month, day] = followUp.adjustedOn.split("-");
  return (
    <section className="space-y-2 rounded-xl bg-[#202020] p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
        <Icon className={`h-4 w-4 ${meta.cls}`} aria-hidden="true" />
        {meta.title}
      </h3>
      <p className="text-sm text-[#D4D4D8]">{followUp.detail}</p>
      <p className="text-xs text-[#A1A1AA]">
        Ajuste de {day}/{month}:{" "}
        {followUp.adjustments.map((a) => `${a.title} (${ROLE[a.byRole]})`).join(", ")}
      </p>
      {followUp.weeks.length > 1 && (
        <>
          <Chart weeks={followUp.weeks} />
          <p className="text-xs text-[#A1A1AA]">
            Força estimada por semana, comparada à média das 4 semanas antes do ajuste.
          </p>
        </>
      )}
    </section>
  );
}
