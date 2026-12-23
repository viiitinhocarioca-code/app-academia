"use client";

import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Copy,
  Plus,
  Trash2,
} from "lucide-react";
import { RunningStageBar } from "@/components/running/RunningStageBar";
import {
  formatDurationClock,
  formatPace,
  RUNNING_STAGE_META,
  RUNNING_WORKOUT_TYPE_META,
  type RunningEnvironment,
  type RunningKmTargetSpec,
  type RunningStageSpec,
  type RunningStageType,
  type RunningWorkoutType,
} from "@/modules/running/contracts";
import {
  buildProgressiveKmTargets,
  calculatePrescriptionSummary,
} from "@/modules/running/pro-engine";

export interface RunningBlockEditorValue {
  title: string;
  goal: string;
  workoutType: RunningWorkoutType;
  allowedEnvironment: RunningEnvironment;
  targetDistanceKm: string;
  intensityLabel: string;
  targetRpe: string;
  notes: string;
  stages: RunningStageSpec[];
  kmTargets: RunningKmTargetSpec[];
}

const STAGE_OPTIONS: Array<{ value: RunningStageType; label: string }> = [
  { value: "WARMUP", label: "Aquecimento" },
  { value: "WALK", label: "Caminhada" },
  { value: "RUN", label: "Corrida" },
  { value: "SPRINT", label: "Tiro / Aceleração" },
  { value: "ACTIVE_RECOVERY", label: "Recuperação ativa" },
  { value: "REST", label: "Descanso" },
  { value: "COOLDOWN", label: "Desaquecimento" },
];

let stageSeq = 1;
function nextStageId(): string {
  stageSeq += 1;
  return `stg_${stageSeq}`;
}

export function RunningBlockEditor({
  value,
  onChange,
}: {
  value: RunningBlockEditorValue;
  onChange: (next: RunningBlockEditorValue) => void;
}) {
  const summary = calculatePrescriptionSummary({
    stages: value.stages,
    kmTargets: value.kmTargets,
    targetDistanceKm: value.targetDistanceKm
      ? Number(value.targetDistanceKm.replace(",", "."))
      : null,
  });

  function updateStage(index: number, patch: Partial<RunningStageSpec>) {
    const nextStages = value.stages.map((s, i) =>
      i === index ? { ...s, ...patch } : s,
    );
    onChange({ ...value, stages: nextStages });
  }

  function addStage(type: RunningStageType) {
    const defaults: Record<RunningStageType, Partial<RunningStageSpec>> = {
      WARMUP: { label: "Aquecimento leve", durationSeconds: 300 },
      WALK: { label: "Caminhada", durationSeconds: 180 },
      RUN: { label: "Corrida contínua", durationSeconds: 600, targetPaceSecPerKm: 360 },
      SPRINT: {
        label: "Tiro forte",
        distanceMeters: 400,
        targetPaceSecPerKm: 270,
        repetitions: 4,
        recoverySeconds: 90,
      },
      INTERVAL: {
        label: "Intervalo forte",
        durationSeconds: 120,
        targetPaceSecPerKm: 285,
        repetitions: 4,
        recoverySeconds: 60,
      },
      ACTIVE_RECOVERY: { label: "Recuperação ativa", durationSeconds: 90 },
      RECOVERY: { label: "Recuperação", durationSeconds: 90 },
      REST: { label: "Descanso parado", durationSeconds: 60 },
      COOLDOWN: { label: "Desaquecimento", durationSeconds: 300 },
    };

    const next: RunningStageSpec = {
      id: nextStageId(),
      type,
      label: defaults[type].label ?? RUNNING_STAGE_META[type].label,
      durationSeconds: defaults[type].durationSeconds ?? null,
      distanceMeters: defaults[type].distanceMeters ?? null,
      targetPaceSecPerKm: defaults[type].targetPaceSecPerKm ?? null,
      repetitions: defaults[type].repetitions ?? 1,
      recoverySeconds: defaults[type].recoverySeconds ?? null,
    };
    onChange({ ...value, stages: [...value.stages, next] });
  }

  function duplicateStage(index: number) {
    const src = value.stages[index];
    const clone: RunningStageSpec = {
      ...src,
      id: nextStageId(),
      label: `${src.label} (cópia)`,
    };
    const next = [...value.stages];
    next.splice(index + 1, 0, clone);
    onChange({ ...value, stages: next });
  }

  function moveStage(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= value.stages.length) return;
    const next = [...value.stages];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange({ ...value, stages: next });
  }

  function removeStage(index: number) {
    onChange({
      ...value,
      stages: value.stages.filter((_, i) => i !== index),
    });
  }

  function generateProgressiveKm() {
    const total = Math.max(
      1,
      Math.round(
        (value.targetDistanceKm
          ? Number(value.targetDistanceKm.replace(",", "."))
          : summary.totalDistanceKm) || 5,
      ),
    );
    const kmTargets = buildProgressiveKmTargets(total, 375, 315, 10);
    onChange({ ...value, kmTargets });
  }

  return (
    <div className="space-y-4">
      {/* Metadados principais */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span className="text-[#A1A1AA]">Nome do treino</span>
          <input
            value={value.title}
            onChange={(e) => onChange({ ...value, title: e.target.value })}
            placeholder="Ex.: Intervalado 6×400m + Rodagem"
            className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2.5 text-sm text-[#F5F5F5]"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="text-[#A1A1AA]">Modalidade</span>
          <select
            value={value.workoutType}
            onChange={(e) =>
              onChange({
                ...value,
                workoutType: e.target.value as RunningWorkoutType,
              })
            }
            className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2.5 text-sm text-[#F5F5F5]"
          >
            {RUNNING_WORKOUT_TYPE_META.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="text-[#A1A1AA]">Ambiente autorizado</span>
          <select
            value={value.allowedEnvironment}
            onChange={(e) =>
              onChange({
                ...value,
                allowedEnvironment: e.target.value as RunningEnvironment,
              })
            }
            className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2.5 text-sm text-[#F5F5F5]"
          >
            <option value="BOTH">Rua ou Esteira</option>
            <option value="STREET">Apenas Rua</option>
            <option value="TREADMILL">Apenas Esteira</option>
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="text-[#A1A1AA]">Meta de distância obrigatória (km, opcional)</span>
          <input
            value={value.targetDistanceKm}
            onChange={(e) =>
              onChange({ ...value, targetDistanceKm: e.target.value })
            }
            placeholder="Ex.: 8.0"
            className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2.5 text-sm text-[#F5F5F5]"
          />
        </label>
        <label className="space-y-1 text-xs sm:col-span-2">
          <span className="text-[#A1A1AA]">Objetivo e orientações gerais</span>
          <input
            value={value.goal}
            onChange={(e) => onChange({ ...value, goal: e.target.value })}
            placeholder="Ex.: Desenvolvimento aeróbico com controle de ritmo"
            className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2.5 text-sm text-[#F5F5F5]"
          />
        </label>
      </div>

      {/* Botões rápidos para adicionar blocos */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-[#D4D4D8]">Adicionar etapa</p>
        <div className="flex flex-wrap gap-1.5">
          {STAGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => addStage(opt.value)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-white/12 bg-[#1A1D1B] px-3 text-xs font-medium text-[#F5F5F5] hover:border-[#CBEF6D]/60"
            >
              <Plus className="h-3.5 w-3.5 text-[#CBEF6D]" aria-hidden="true" />
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista editável de blocos */}
      <div className="space-y-2.5">
        {value.stages.map((st, idx) => {
          const meta = RUNNING_STAGE_META[st.type];
          return (
            <div
              key={st.id}
              className="space-y-2.5 rounded-[16px] border border-white/[0.09] bg-[#161817] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: meta.colorHex }}
                  />
                  <span className="text-xs font-bold text-[#F5F5F5]">
                    Bloco {idx + 1} · {meta.label}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveStage(idx, -1)}
                    aria-label="Mover para cima"
                    className="rounded-lg bg-[#202321] p-1.5 text-[#A1A1AA] hover:text-[#F5F5F5]"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveStage(idx, 1)}
                    aria-label="Mover para baixo"
                    className="rounded-lg bg-[#202321] p-1.5 text-[#A1A1AA] hover:text-[#F5F5F5]"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateStage(idx)}
                    aria-label="Duplicar bloco"
                    className="rounded-lg bg-[#202321] p-1.5 text-[#A1A1AA] hover:text-[#CBEF6D]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeStage(idx)}
                    aria-label="Remover bloco"
                    className="rounded-lg bg-[#202321] p-1.5 text-red-300 hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <label className="col-span-2 space-y-1">
                  <span className="text-[#A1A1AA]">Nome</span>
                  <input
                    value={st.label}
                    onChange={(e) => updateStage(idx, { label: e.target.value })}
                    className="w-full rounded-[10px] border border-white/10 bg-[#111312] px-2.5 py-1.5 text-[#F5F5F5]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A1A1AA]">Duração (seg)</span>
                  <input
                    type="number"
                    min={0}
                    value={st.durationSeconds ?? ""}
                    onChange={(e) =>
                      updateStage(idx, {
                        durationSeconds: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded-[10px] border border-white/10 bg-[#111312] px-2.5 py-1.5 text-[#F5F5F5]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A1A1AA]">Distância (m)</span>
                  <input
                    type="number"
                    min={0}
                    value={st.distanceMeters ?? ""}
                    onChange={(e) =>
                      updateStage(idx, {
                        distanceMeters: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded-[10px] border border-white/10 bg-[#111312] px-2.5 py-1.5 text-[#F5F5F5]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A1A1AA]">Pace alvo (s/km)</span>
                  <input
                    type="number"
                    min={120}
                    value={st.targetPaceSecPerKm ?? ""}
                    onChange={(e) =>
                      updateStage(idx, {
                        targetPaceSecPerKm: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder="360 = 6:00"
                    className="w-full rounded-[10px] border border-white/10 bg-[#111312] px-2.5 py-1.5 text-[#F5F5F5]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A1A1AA]">Repetições</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={st.repetitions ?? 1}
                    onChange={(e) =>
                      updateStage(idx, {
                        repetitions: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full rounded-[10px] border border-white/10 bg-[#111312] px-2.5 py-1.5 text-[#F5F5F5]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A1A1AA]">Recup. entre reps (s)</span>
                  <input
                    type="number"
                    min={0}
                    value={st.recoverySeconds ?? ""}
                    onChange={(e) =>
                      updateStage(idx, {
                        recoverySeconds: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded-[10px] border border-white/10 bg-[#111312] px-2.5 py-1.5 text-[#F5F5F5]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A1A1AA]">Inclinação esteira (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    step={0.5}
                    value={st.inclinePct ?? ""}
                    onChange={(e) =>
                      updateStage(idx, {
                        inclinePct: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded-[10px] border border-white/10 bg-[#111312] px-2.5 py-1.5 text-[#F5F5F5]"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {/* Prescrição por km */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-white/[0.08] bg-[#161817] p-3 text-xs">
        <span className="text-[#D4D4D8]">
          Estratégia por km ({value.kmTargets.length} km configurados)
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={generateProgressiveKm}
            className="rounded-full border border-[#CBEF6D]/50 px-3 py-1.5 font-semibold text-[#CBEF6D]"
          >
            Gerar progressiva
          </button>
          {value.kmTargets.length > 0 && (
            <button
              type="button"
              onClick={() => onChange({ ...value, kmTargets: [] })}
              className="rounded-full border border-white/12 px-3 py-1.5 text-[#A1A1AA]"
            >
              Limpar
            </button>
          )}
        </div>
      </div>

      {/* Resumo calculado automaticamente (Motor determinístico) */}
      <div className="space-y-3 rounded-[18px] border border-[#CBEF6D]/25 bg-[#141812] p-4">
        <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#CBEF6D]">
          Resumo calculado (pace médio ponderado)
        </p>

        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-[12px] bg-[#111312] p-2.5">
            <p className="text-[#A1A1AA]">Distância prevista</p>
            <p className="font-bold tabular-nums text-[#F5F5F5]">
              {summary.totalDistanceKm !== null
                ? `${summary.totalDistanceKm.toFixed(2)} km`
                : "Indefinida"}
            </p>
          </div>
          <div className="rounded-[12px] bg-[#111312] p-2.5">
            <p className="text-[#A1A1AA]">Tempo previsto</p>
            <p className="font-bold tabular-nums text-[#F5F5F5]">
              {summary.totalDurationSec !== null
                ? formatDurationClock(summary.totalDurationSec)
                : "Indefinido"}
            </p>
          </div>
          <div className="rounded-[12px] bg-[#111312] p-2.5">
            <p className="text-[#A1A1AA]">Pace médio est.</p>
            <p className="font-bold tabular-nums text-[#CBEF6D]">
              {formatPace(summary.weightedAvgPaceSecPerKm)}
            </p>
          </div>
          <div className="rounded-[12px] bg-[#111312] p-2.5">
            <p className="text-[#A1A1AA]">Esteira equiv.</p>
            <p className="font-bold tabular-nums text-[#F5F5F5]">
              {summary.equivalentTreadmillSpeedKmH !== null
                ? `${summary.equivalentTreadmillSpeedKmH.toFixed(1)} km/h`
                : "—"}
            </p>
          </div>
        </div>

        <RunningStageBar stages={value.stages} kmTargets={value.kmTargets} />

        {summary.warnings.length > 0 && (
          <div className="space-y-1 rounded-[12px] border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            {summary.warnings.map((w) => (
              <p key={w} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{w}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
