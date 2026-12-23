"use client";

import React from "react";

export function Section({
  id,
  title,
  hint,
  children,
}: {
  id?: string;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 space-y-4 border-t border-white/10 pt-6">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-[#F5F5F5]">{title}</h2>
        {hint && <p className="mt-1 text-sm text-[#A1A1AA]">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function Choice({
  selected,
  onClick,
  children,
  tone = "default",
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  tone?: "default" | "alert";
}) {
  const on =
    tone === "alert"
      ? "border-red-400 bg-red-500/15 text-red-100"
      : "border-[#CBEA77] bg-[#CBEA77]/15 text-[#CBEA77]";
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-[44px] rounded-[12px] border px-3 text-sm font-medium ${
        selected ? on : "border-white/15 text-[#D4D4D8] hover:bg-white/5"
      }`}
    >
      {children}
    </button>
  );
}

export function Scale({
  label,
  low,
  high,
  min = 1,
  max = 5,
  value,
  onChange,
}: {
  label: string;
  low: string;
  high: string;
  min?: number;
  max?: number;
  value: number | null;
  onChange: (value: number) => void;
}) {
  const options = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-[#F5F5F5]">{label}</legend>
      <div className="flex gap-1.5">
        {options.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            onClick={() => onChange(n)}
            className={`h-11 min-w-0 flex-1 rounded-[10px] border text-sm font-semibold tabular-nums ${
              value === n
                ? "border-[#CBEA77] bg-[#CBEA77] text-[#0D0F0F]"
                : "border-white/15 text-[#D4D4D8]"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="flex justify-between text-xs text-[#A1A1AA]">
        <span>{low}</span>
        <span>{high}</span>
      </p>
    </fieldset>
  );
}

export const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export function brDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}
export function toNumber(raw: string): number | null {
  const n = Number(raw.replace(",", "."));
  return raw.trim() && Number.isFinite(n) ? n : null;
}
