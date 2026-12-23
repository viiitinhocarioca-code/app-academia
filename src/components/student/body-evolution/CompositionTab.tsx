"use client";

import React from "react";
import { Info } from "lucide-react";
import {
  formatOriginLabelPt,
  type BodyMetricOrigin,
} from "@/modules/body-evolution/contracts";
import { formatBrDate, type BodyEvolutionOverviewPayload } from "./types";

const ORIGIN_BADGE: Record<BodyMetricOrigin, string> = {
  MEASURED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  ESTIMATED: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  CALCULATED: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  MANUAL: "bg-[#222422] text-[#D4D4D8] border-[#2D302D]",
};

const CATEGORY_LABELS: Record<string, string> = {
  BASICO: "Básico",
  COMPOSICAO: "Composição corporal",
  METABOLISMO: "Metabolismo",
  CARDIO: "Cardiovascular",
};

export function CompositionTab({ data }: { data: BodyEvolutionOverviewPayload }) {
  const { latestAssessment, metricsCatalog } = data;

  const grouped = new Map<string, typeof metricsCatalog>();
  for (const def of metricsCatalog) {
    const list = grouped.get(def.category) ?? [];
    list.push(def);
    grouped.set(def.category, list);
  }

  function resolveValue(code: string): {
    value: number | null;
    unit: string;
    origin: BodyMetricOrigin | null;
    tag: string | null;
  } {
    if (!latestAssessment) {
      const def = metricsCatalog.find((m) => m.code === code);
      return { value: null, unit: def?.unit ?? "", origin: null, tag: null };
    }
    if (code === "weight_kg") {
      return {
        value: latestAssessment.weightKg,
        unit: "kg",
        origin: latestAssessment.measurementOrigin,
        tag: latestAssessment.deviceManufacturer,
      };
    }
    if (code === "height_cm") {
      return {
        value: latestAssessment.heightCm,
        unit: "cm",
        origin: latestAssessment.heightCm !== null ? latestAssessment.measurementOrigin : null,
        tag: latestAssessment.deviceManufacturer,
      };
    }
    if (code === "bmi") {
      const found = latestAssessment.measurements.find((m) => m.metricCode === "bmi");
      return {
        value: found?.value ?? latestAssessment.bmi,
        unit: "kg/m²",
        origin: found?.origin ?? (latestAssessment.bmi !== null ? "CALCULATED" : null),
        tag: null,
      };
    }
    const found = latestAssessment.measurements.find((m) => m.metricCode === code);
    const def = metricsCatalog.find((m) => m.code === code);
    return {
      value: found?.value ?? null,
      unit: found?.unit ?? def?.unit ?? "",
      origin: found?.origin ?? null,
      tag: found?.manufacturerScaleTag ?? null,
    };
  }

  return (
    <div className="space-y-4">
      <div className="rounded-[14px] border border-[#2D302D] bg-[#141615] p-3 text-[11px] leading-relaxed text-[#A1A1AA] flex items-start gap-2">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#CBEA77]" />
        <p>
          Dados de bioimpedância são apresentados como estimativas e não geram diagnósticos clínicos automáticos. Massa magra e massa muscular são tratadas separadamente.
          {latestAssessment
            ? ` Exibindo registro de ${formatBrDate(latestAssessment.localDate)}.`
            : ""}
        </p>
      </div>

      {Array.from(grouped.entries()).map(([cat, items]) => (
        <section key={cat} className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
            {CATEGORY_LABELS[cat] ?? cat}
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {items.map((def) => {
              const info = resolveValue(def.code);
              return (
                <div
                  key={def.code}
                  className="rounded-[14px] border border-[#2D302D] bg-[#181A19] p-3 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F5F5F5]">{def.namePt}</p>
                      <p className="mt-0.5 text-[10px] leading-snug text-[#A1A1AA]">
                        {def.descriptionPt}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold tabular-nums text-[#F5F5F5]">
                      {info.value !== null
                        ? `${info.value.toLocaleString("pt-BR")} ${info.unit}`
                        : "—"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {info.origin && (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${ORIGIN_BADGE[info.origin]}`}
                      >
                        {formatOriginLabelPt(info.origin)}
                      </span>
                    )}
                    {def.isProprietaryIndex && (
                      <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-300">
                        Índice proprietário
                      </span>
                    )}
                    {info.tag && (
                      <span className="truncate text-[10px] text-[#A1A1AA]">
                        {info.tag}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
