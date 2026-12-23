"use client";

import { useId, useState } from "react";

export interface ChartPoint {
  date: string;
  value: number | null;
  label?: string;
}

/**
 * Gráfico de linha leve e interativo (toque/teclado mostram data e valor).
 * Pontos nulos interrompem a linha: lacunas ficam visíveis, nunca interpoladas.
 */
export function LineChart({
  points,
  unit,
  height = 140,
  min,
  max,
  ariaLabel,
  formatValue = (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }),
}: {
  points: ChartPoint[];
  unit?: string;
  height?: number;
  min?: number;
  max?: number;
  ariaLabel: string;
  formatValue?: (v: number) => string;
}) {
  const gradId = useId().replace(/:/g, "");
  const [sel, setSel] = useState<number | null>(null);
  const W = 320;
  const H = height;
  const PX = 14;
  const PY = 14;
  const values = points.map((p) => p.value).filter((v): v is number => v !== null);
  if (values.length === 0) {
    return (
      <div className="flex h-24 items-center justify-center rounded-xl bg-[#101211] text-[13px] text-[#A7ADA7]" role="img" aria-label={`${ariaLabel}: sem dados`}>
        Sem dados no período
      </div>
    );
  }
  const lo = min ?? Math.min(...values);
  const hi = max ?? Math.max(...values);
  const span = hi - lo || 1;
  const x = (i: number) => (points.length === 1 ? W / 2 : PX + (i / (points.length - 1)) * (W - PX * 2));
  const y = (v: number) => H - PY - ((v - lo) / span) * (H - PY * 2);

  const segments: string[] = [];
  let current: string[] = [];
  points.forEach((p, i) => {
    if (p.value === null) {
      if (current.length) segments.push(current.join(" "));
      current = [];
    } else current.push(`${x(i).toFixed(1)},${y(p.value).toFixed(1)}`);
  });
  if (current.length) segments.push(current.join(" "));

  const selected = sel !== null ? points[sel] : null;

  return (
    <div className="space-y-2">
      <div className="min-h-[22px] text-[13px] text-[#A7ADA7]" aria-live="polite">
        {selected && selected.value !== null
          ? `${selected.label ?? selected.date}: ${formatValue(selected.value)}${unit ? ` ${unit}` : ""}`
          : "Toque em um ponto para ver o valor"}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full rounded-xl bg-[#101211]" role="img" aria-label={ariaLabel}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#CDEF7F" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#CDEF7F" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="#2C322E" strokeDasharray="2 4" />
        ))}
        {segments.map((seg, i) => {
          const pts = seg.split(" ");
          const first = pts[0].split(",")[0];
          const last = pts[pts.length - 1].split(",")[0];
          return (
            <g key={i}>
              {pts.length > 1 && <path d={`M ${first} ${H} L ${pts.join(" L ")} L ${last} ${H} Z`} fill={`url(#${gradId})`} />}
              <polyline points={seg} fill="none" stroke="#CDEF7F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
        })}
        {points.map((p, i) =>
          p.value === null ? null : (
            <circle
              key={`${p.date}-${i}`}
              cx={x(i)}
              cy={y(p.value)}
              r={sel === i ? 5 : 3.2}
              fill={sel === i ? "#CDEF7F" : "#101211"}
              stroke="#CDEF7F"
              strokeWidth="1.8"
            />
          ),
        )}
      </svg>
      <div className="flex gap-1 overflow-x-auto pb-1" role="listbox" aria-label={`Pontos de ${ariaLabel}`}>
        {points.map((p, i) =>
          p.value === null ? null : (
            <button
              key={`b-${p.date}-${i}`}
              type="button"
              role="option"
              aria-selected={sel === i}
              onClick={() => setSel(sel === i ? null : i)}
              className={`min-h-[36px] shrink-0 rounded-full border px-2.5 text-[12px] ${
                sel === i ? "border-[#CDEF7F] text-[#CDEF7F]" : "border-[#2C322E] text-[#A7ADA7]"
              }`}
            >
              {p.label ?? p.date.slice(8, 10) + "/" + p.date.slice(5, 7)}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

/** Barras diárias; dia sem dado mostra traço, não barra zero. */
export function DayBars({
  days,
  ariaLabel,
  unit,
}: {
  days: Array<{ date: string; value: number | null }>;
  ariaLabel: string;
  unit?: string;
}) {
  const max = Math.max(1, ...days.map((d) => d.value ?? 0));
  return (
    <div role="img" aria-label={ariaLabel} className="flex h-24 items-end gap-1 rounded-xl bg-[#101211] p-2">
      {days.map((d) => (
        <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${d.date}: ${d.value ?? "sem registro"}${unit ? ` ${unit}` : ""}`}>
          {d.value === null ? (
            <span className="h-px w-full bg-[#2C322E]" />
          ) : (
            <span className="w-full rounded-sm bg-[#CDEF7F]" style={{ height: `${Math.max(4, (d.value / max) * 72)}px` }} />
          )}
        </div>
      ))}
    </div>
  );
}
