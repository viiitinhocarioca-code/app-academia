"use client";

import { ArrowLeft, Footprints, Play, Trees } from "lucide-react";
import {
  formatDurationClock,
  formatPace,
  getRunningWorkoutTypeLabel,
  type RunningScheduledWorkoutDTO,
  type RunningSessionEnvironment,
} from "@/modules/running/contracts";
import { calculatePrescriptionSummary, paceToSpeedKmH } from "@/modules/running/pro-engine";
import { RunningStageBar } from "./RunningStageBar";

interface RunningPrepScreenProps {
  workout: RunningScheduledWorkoutDTO;
  selectedEnv: RunningSessionEnvironment;
  onEnvChange: (env: RunningSessionEnvironment) => void;
  onBack: () => void;
  onStart: () => void;
  busy: boolean;
}

export function RunningPrepScreen({
  workout,
  selectedEnv,
  onEnvChange,
  onBack,
  onStart,
  busy,
}: RunningPrepScreenProps) {
  const summary = calculatePrescriptionSummary({
    stages: workout.stages,
    kmTargets: workout.kmTargets,
    targetDistanceKm: workout.targetDistanceKm,
    targetPaceSecPerKm: workout.targetPaceSecPerKm,
  });

  const canStreet =
    workout.allowedEnvironment === "BOTH" || workout.allowedEnvironment === "STREET";
  const canTreadmill =
    workout.allowedEnvironment === "BOTH" || workout.allowedEnvironment === "TREADMILL";

  const avgPace = summary.weightedAvgPaceSecPerKm ?? workout.targetPaceSecPerKm;
  const speedKmH = paceToSpeedKmH(avgPace);

  return (
    <section className="space-y-4 rounded-[20px] border border-[#CBEF6D]/30 bg-[#141715] p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar ao calendário"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/12 bg-[#1B1E1C] text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#CBEF6D]">
            Preparação · {getRunningWorkoutTypeLabel(workout.workoutType)}
          </p>
          <h2 className="truncate text-lg font-extrabold text-[#F5F5F5]">
            {workout.title}
          </h2>
        </div>
      </div>

      {workout.goal && (
        <p className="text-xs leading-relaxed text-[#D4D4D8]">{workout.goal}</p>
      )}

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-[12px] border border-white/[0.07] bg-[#191C1A] p-2.5">
          <p className="text-[10px] text-[#A1A1AA]">Distância</p>
          <p className="text-sm font-extrabold tabular-nums text-[#F5F5F5]">
            {workout.targetDistanceKm
              ? `${workout.targetDistanceKm.toFixed(1)} km`
              : summary.totalDistanceKm
                ? `~${summary.totalDistanceKm.toFixed(1)} km`
                : "Por tempo"}
          </p>
        </div>
        <div className="rounded-[12px] border border-white/[0.07] bg-[#191C1A] p-2.5">
          <p className="text-[10px] text-[#A1A1AA]">Tempo est.</p>
          <p className="text-sm font-extrabold tabular-nums text-[#F5F5F5]">
            {workout.estimatedDurationSec
              ? formatDurationClock(workout.estimatedDurationSec)
              : summary.totalDurationSec
                ? formatDurationClock(summary.totalDurationSec)
                : "—"}
          </p>
        </div>
        <div className="rounded-[12px] border border-white/[0.07] bg-[#191C1A] p-2.5">
          <p className="text-[10px] text-[#A1A1AA]">Pace médio</p>
          <p className="text-sm font-extrabold tabular-nums text-[#CBEF6D]">
            {formatPace(avgPace)}
          </p>
        </div>
      </div>

      {speedKmH && (
        <p className="text-center text-xs text-[#A1A1AA]">
          Equivalente na esteira:{" "}
          <strong className="font-bold text-[#F5F5F5]">
            {speedKmH.toFixed(1)} km/h
          </strong>
        </p>
      )}

      <RunningStageBar stages={workout.stages} kmTargets={workout.kmTargets} />

      {summary.expandedStages.length > 0 && (
        <div className="space-y-1.5 rounded-[14px] border border-white/[0.07] bg-[#181B19] p-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#A1A1AA]">
            Etapas ({summary.expandedStages.length})
          </p>
          <ol className="max-h-48 space-y-1.5 overflow-y-auto text-xs">
            {summary.expandedStages.map((st, idx) => (
              <li
                key={`${st.stageId}-${idx}`}
                className="flex items-center justify-between gap-2 text-[#D4D4D8]"
              >
                <span className="truncate">
                  {idx + 1}. {st.label}
                  {st.totalRepetitions > 1
                    ? ` (${st.repetitionNumber}/${st.totalRepetitions})`
                    : ""}
                </span>
                <span className="shrink-0 tabular-nums text-[#A1A1AA]">
                  {st.durationSeconds ? formatDurationClock(st.durationSeconds) : ""}
                  {st.durationSeconds && st.distanceKm ? " · " : ""}
                  {st.distanceKm ? `${st.distanceKm.toFixed(2)} km` : ""}
                  {st.targetPaceSecPerKm ? ` @ ${formatPace(st.targetPaceSecPerKm)}` : ""}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {workout.notes && (
        <div className="rounded-[12px] border border-white/[0.07] bg-[#181B19] px-3 py-2 text-xs text-[#D4D4D8]">
          <strong className="text-[#F5F5F5]">Orientações do treinador: </strong>
          {workout.notes}
        </div>
      )}

      {/* Escolha Rua / Esteira quando autorizada */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!canStreet}
          onClick={() => onEnvChange("STREET")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-full border text-xs font-bold transition-colors disabled:opacity-35 ${
            selectedEnv === "STREET"
              ? "border-[#CBEF6D] bg-[#CBEF6D]/15 text-[#CBEF6D]"
              : "border-white/10 bg-[#181B19] text-[#A1A1AA]"
          }`}
        >
          <Trees className="h-4 w-4" aria-hidden="true" />
          Corrida na Rua
        </button>
        <button
          type="button"
          disabled={!canTreadmill}
          onClick={() => onEnvChange("TREADMILL")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-full border text-xs font-bold transition-colors disabled:opacity-35 ${
            selectedEnv === "TREADMILL"
              ? "border-[#CBEF6D] bg-[#CBEF6D]/15 text-[#CBEF6D]"
              : "border-white/10 bg-[#181B19] text-[#A1A1AA]"
          }`}
        >
          <Footprints className="h-4 w-4" aria-hidden="true" />
          Esteira Indoor
        </button>
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={onStart}
        className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEF6D] text-sm font-extrabold text-[#0B0D0C] transition-colors hover:bg-[#d7f587] disabled:opacity-60"
      >
        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
        Iniciar treino guiado
      </button>
    </section>
  );
}
