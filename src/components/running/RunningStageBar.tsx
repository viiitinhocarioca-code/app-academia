"use client";

import {
  formatDurationClock,
  formatPace,
  RUNNING_STAGE_META,
  type RunningKmTargetSpec,
  type RunningStageSpec,
} from "@/modules/running/contracts";
import { expandStages } from "@/modules/running/pro-engine";

interface RunningStageBarProps {
  stages: RunningStageSpec[];
  kmTargets?: RunningKmTargetSpec[];
  activeStageIndex?: number;
}

export function RunningStageBar({
  stages,
  kmTargets = [],
  activeStageIndex,
}: RunningStageBarProps) {
  const expanded = expandStages(stages);

  if (expanded.length === 0 && kmTargets.length === 0) {
    return null;
  }

  // Peso proporcional pela duração prevista (ou distância em metros quando duração não existe)
  const weights = expanded.map((step) => {
    if (step.durationSeconds && step.durationSeconds > 0) return step.durationSeconds;
    if (step.distanceKm && step.distanceKm > 0) return step.distanceKm * 360;
    return 120;
  });
  const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;

  return (
    <div className="space-y-3">
      {expanded.length > 0 && (
        <div className="space-y-2">
          <div
            className="flex h-6 w-full gap-0.5 overflow-hidden rounded-full bg-[#111312] p-0.5"
            role="img"
            aria-label={`Estrutura visual da sessão com ${expanded.length} etapas`}
          >
            {expanded.map((step, i) => {
              const meta = RUNNING_STAGE_META[step.type];
              const pct = Math.max(4, (weights[i] / totalWeight) * 100);
              const isCurrent = activeStageIndex === i;
              return (
                <div
                  key={`${step.stageId}-${i}`}
                  title={`${step.label}${step.durationSeconds ? ` · ${formatDurationClock(step.durationSeconds)}` : ""}${step.distanceKm ? ` · ${step.distanceKm.toFixed(2)} km` : ""}`}
                  style={{
                    width: `${pct}%`,
                    backgroundColor: meta.colorHex,
                  }}
                  className={`h-full rounded-[4px] transition-opacity ${
                    activeStageIndex !== undefined
                      ? isCurrent
                        ? "opacity-100 ring-2 ring-white"
                        : i < activeStageIndex
                          ? "opacity-45"
                          : "opacity-75"
                      : "opacity-90"
                  }`}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#A1A1AA]">
            {Array.from(new Set(expanded.map((e) => e.type))).map((type) => {
              const meta = RUNNING_STAGE_META[type];
              return (
                <span key={type} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: meta.colorHex }}
                    aria-hidden="true"
                  />
                  {meta.label}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {kmTargets.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A1A1AA]">
            Estratégia por quilômetro
          </p>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {kmTargets.map((kt) => (
              <div
                key={kt.kmNumber}
                className="shrink-0 rounded-[10px] border border-white/[0.08] bg-[#181B19] px-2.5 py-1.5 text-center"
              >
                <p className="text-[10px] font-bold text-[#CBEF6D]">
                  KM {kt.kmNumber}
                </p>
                <p className="text-xs font-semibold tabular-nums text-[#F5F5F5]">
                  {formatPace(kt.targetPaceSecPerKm)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
