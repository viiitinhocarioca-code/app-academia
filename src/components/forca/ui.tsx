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
    <section
      id={id}
      className="scroll-mt-20 space-y-4 rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4"
    >
      <div>
        <h2 className="text-base font-bold tracking-tight text-[#F5F5F5]">{title}</h2>
        {hint && <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">{hint}</p>}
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
      ? "border-red-400/70 bg-red-500/15 text-red-100"
      : "border-[#CBEA77] bg-[#CBEA77]/15 text-[#CBEA77]";
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-[44px] rounded-[12px] border px-3 py-2 text-sm font-medium transition-colors ${
        selected
          ? on
          : "border-[#2D302D] bg-[#222422] text-[#D4D4D8] hover:border-[#3c413c] hover:text-[#F5F5F5]"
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
            className={`h-11 min-w-0 flex-1 rounded-[10px] border text-sm font-semibold tabular-nums transition-colors ${
              value === n
                ? "border-[#CBEA77] bg-[#CBEA77] text-[#0D0F0F]"
                : "border-[#2D302D] bg-[#222422] text-[#D4D4D8] hover:border-[#3c413c]"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="flex justify-between text-[11px] text-[#A1A1AA]">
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
