"use client";

import React from "react";
import { Info } from "lucide-react";
import {
  formatOriginLabelPt,
  type BodyMetricOrigin,
} from "@/modules/body-evolution/contracts";
import { formatBrDate, type BodyEvolutionOverviewPayload } from "./types";

const ORIGIN_BADGE: Record<BodyMetricOrigin, string> = {
  MEASURED: "text-emerald-300",
  ESTIMATED: "text-sky-300",
  CALCULATED: "text-violet-300",
  MANUAL: "text-[#A1A1AA]",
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
      <div className="flex items-start gap-2 rounded-[14px] bg-[#141615] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#A1A1AA]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#CBEA77]" />
        <p>
          Bioimpedância é estimativa e não gera diagnóstico clínico. Massa magra e massa muscular ficam separadas.
          {latestAssessment
            ? ` Registro de ${formatBrDate(latestAssessment.localDate)}.`
            : ""}
        </p>
      </div>

      {Array.from(grouped.entries()).map(([cat, items]) => (
        <section key={cat} className="space-y-2">
          <h3 className="px-1 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
            {CATEGORY_LABELS[cat] ?? cat}
          </h3>
          <ul className="divide-y divide-[#2D302D]/60 overflow-hidden rounded-[18px] border border-[#2D302D] bg-[#181A19]">
            {items.map((def) => {
              const info = resolveValue(def.code);
              return (
                <li
                  key={def.code}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#F5F5F5]">
                      {def.namePt}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[#A1A1AA]">
                      {info.origin && (
                        <span className={ORIGIN_BADGE[info.origin]}>
                          {formatOriginLabelPt(info.origin)}
                        </span>
                      )}
                      {def.isProprietaryIndex && (
                        <span className="text-amber-300">Índice próprio</span>
                      )}
                      {info.tag && <span className="truncate">{info.tag}</span>}
                      {!info.origin && !def.isProprietaryIndex && (
                        <span>Sem registro</span>
                      )}
                    </p>
                  </div>

                  <p className="shrink-0 text-sm font-bold tabular-nums text-[#F5F5F5]">
                    {info.value !== null
                      ? `${info.value.toLocaleString("pt-BR")} ${info.unit}`
                      : "—"}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
