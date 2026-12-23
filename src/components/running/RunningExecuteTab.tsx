"use client";

import React, { useState } from "react";
import { ChevronRight, FastForward, Footprints, Pause, Play } from "lucide-react";
import { RunningBottomSheet } from "./RunningBottomSheet";
import {
  RunningMascotCanvas,
  type MascotGender,
  type MascotMotionState,
} from "./RunningMascotCanvas";
import { RunningRouteMap } from "./RunningRouteMap";
import {
  PWA_RUNNING_LIMITATIONS,
  type AudioCueSettings,
} from "@/modules/running/audio-cues";
import { formatKmPtBr } from "@/modules/running/calendar-utils";
import {
  formatDurationClock,
  formatPace,
  RUNNING_STAGE_META,
  type RunningExecutedStageInput,
  type RunningSessionDTO,
  type RunningSessionEnvironment,
} from "@/modules/running/contracts";
import type { FilteredRoutePoint } from "@/modules/running/gps-engine";
import type { ExpandedRunningStage } from "@/modules/running/pro-engine";

interface RunningExecuteTabProps {
  activeSession: RunningSessionDTO | null;
  selectedEnv: RunningSessionEnvironment;
  onEnvChange: (env: RunningSessionEnvironment) => void;
  onStartFreeRun: () => void;
  viewMode: "mascot" | "map" | "indicators";
  onViewModeChange: (m: "mascot" | "map" | "indicators") => void;
  mascotGender: MascotGender;
  onGenderChange: (g: MascotGender) => void;
  mascotState: MascotMotionState;
  batterySaver: boolean;
  onToggleBatterySaver: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  liveSeconds: number;
  /** Distância realmente medida (GPS na rua ou null/não informada na esteira durante execução) */
  measuredDistanceKm: number | null;
  currentPaceSec: number | null;
  avgPaceSec: number | null;
  targetSpeedKmH: number | null;
  gpsPoints: FilteredRoutePoint[];
  gpsStatusMsg: string;
  gpsEnabled: boolean;
  onToggleGps: () => void;
  onRetryGps: () => void;
  autoPauseEnabled: boolean;
  onToggleAutoPause: () => void;
  expandedStages: ExpandedRunningStage[];
  activeStageIdx: number;
  stageRemainingSec: number | null;
  executedStages: RunningExecutedStageInput[];
  onAdvanceStage: (status: "COMPLETED" | "SKIPPED") => void;
  audioSettings: AudioCueSettings;
  onAudioSettingsChange: (updater: (prev: AudioCueSettings) => AudioCueSettings) => void;
  finishDistanceKm: string;
  onFinishDistanceChange: (v: string) => void;
  treadmillSpeed: string;
  onTreadmillSpeedChange: (v: string) => void;
  treadmillIncline: string;
  onTreadmillInclineChange: (v: string) => void;
  finishNotes: string;
  onFinishNotesChange: (v: string) => void;
  onTimerAction: (action: "PAUSE" | "RESUME" | "FINISH" | "CANCEL") => Promise<boolean>;
  busy: boolean;
  error: string | null;
}

type SheetType =
  | null
  | "stages"
  | "audio"
  | "mascot"
  | "treadmill"
  | "gps"
  | "background"
  | "finish";

/**
 * Telas 02 (Mascote), 03 (Mapa/Esteira) e 04 (Indicadores) — V2_03_Mascote.
 * Compartilham exatamente o mesmo cabeçalho, subabas, etapa atual, botões e cronômetro.
 */
export function RunningExecuteTab({
  activeSession,
  selectedEnv,
  onEnvChange,
  onStartFreeRun,
  viewMode,
  onViewModeChange,
  mascotGender,
  onGenderChange,
  mascotState,
  batterySaver,
  onToggleBatterySaver,
  reducedMotion,
  onToggleReducedMotion,
  liveSeconds,
  measuredDistanceKm,
  currentPaceSec,
  avgPaceSec,
  targetSpeedKmH,
  gpsPoints,
  gpsStatusMsg,
  gpsEnabled,
  onToggleGps,
  onRetryGps,
  autoPauseEnabled,
  onToggleAutoPause,
  expandedStages,
  activeStageIdx,
  stageRemainingSec,
  executedStages,
  onAdvanceStage,
  audioSettings,
  onAudioSettingsChange,
  finishDistanceKm,
  onFinishDistanceChange,
  treadmillSpeed,
  onTreadmillSpeedChange,
  treadmillIncline,
  onTreadmillInclineChange,
  finishNotes,
  onFinishNotesChange,
  onTimerAction,
  busy,
  error,
}: RunningExecuteTabProps) {
  const [openSheet, setOpenSheet] = useState<SheetType>(null);
  const [confirmSkipStage, setConfirmSkipStage] = useState(false);
  const [confirmDiscardRun, setConfirmDiscardRun] = useState(false);

  const currentStage = expandedStages[activeStageIdx] ?? null;
  const nextStage = expandedStages[activeStageIdx + 1] ?? null;

  const isTreadmill = activeSession
    ? activeSession.environment === "TREADMILL"
    : selectedEnv === "TREADMILL";

  const clockText = formatDurationClock(liveSeconds);
  const distanceLabel =
    measuredDistanceKm !== null && measuredDistanceKm > 0
      ? `${formatKmPtBr(measuredDistanceKm, 2)} km`
      : "—";
  const currentPaceLabel = currentPaceSec !== null ? formatPace(currentPaceSec) : "—";
  const avgPaceLabel = avgPaceSec !== null ? formatPace(avgPaceSec) : "—";
  const statusText = !activeSession
    ? "Aguardando"
    : activeSession.status === "PAUSED"
      ? "Pausado"
      : "Em andamento";

  if (!activeSession) {
    return (
      <div className="space-y-5">
        <section className="rounded-[24px] bg-[#20281D] p-6 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#D0ED83]">
            CORRIDA LIVRE
          </p>
          <h2 className="mt-1.5 text-[20px] font-bold text-[#F4F5F1]">
            Escolha o ambiente
          </h2>
          <p className="mt-1 text-[13px] text-[#A6AFA8]">
            Na esteira o GPS permanece desativado para não simular deslocamento.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onEnvChange("STREET")}
              className={`min-h-[48px] rounded-full text-[14px] font-semibold transition-colors ${
                selectedEnv === "STREET"
                  ? "bg-[#D0ED83] text-[#111510]"
                  : "bg-[#161C14] text-[#A6AFA8]"
              }`}
            >
              Rua (GPS)
            </button>
            <button
              type="button"
              onClick={() => onEnvChange("TREADMILL")}
              className={`min-h-[48px] rounded-full text-[14px] font-semibold transition-colors ${
                selectedEnv === "TREADMILL"
                  ? "bg-[#D0ED83] text-[#111510]"
                  : "bg-[#161C14] text-[#A6AFA8]"
              }`}
            >
              Esteira
            </button>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onStartFreeRun}
            className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#D0ED83] text-[15px] font-semibold text-[#111510]"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            Iniciar corrida
          </button>
        </section>

        <button
          type="button"
          onClick={() => setOpenSheet("background")}
          className="flex min-h-[56px] w-full items-center justify-between border-y border-white/[0.08] py-3 text-left"
        >
          <div>
            <p className="text-[15px] font-semibold text-[#F4F5F1]">
              Uso em segundo plano
            </p>
            <p className="text-[12px] text-[#A6AFA8]">Permissões e limitações</p>
          </div>
          <ChevronRight className="h-5 w-5 text-[#D0ED83]" aria-hidden="true" />
        </button>

        <RunningBottomSheet
          open={openSheet === "background"}
          onClose={() => setOpenSheet(null)}
          title="Uso em segundo plano"
          subtitle="Comportamento real em navegadores e PWAs"
        >
          <ul className="list-disc space-y-2 pl-4 text-[13px] leading-relaxed text-[#A6AFA8]">
            {PWA_RUNNING_LIMITATIONS.map((lim) => (
              <li key={lim}>{lim}</li>
            ))}
          </ul>
        </RunningBottomSheet>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Subabas Mascote / Mapa / Indicadores (sublinhado curto) */}
      <div
        role="tablist"
        aria-label="Visão da execução"
        className="grid grid-cols-3 border-b border-white/[0.07]"
      >
        {[
          { id: "mascot", label: "Mascote" },
          { id: "map", label: "Mapa" },
          { id: "indicators", label: "Indicadores" },
        ].map((tab) => {
          const active = viewMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onViewModeChange(tab.id as typeof viewMode)}
              className={`relative flex min-h-[44px] items-center justify-center text-[14px] transition-colors ${
                active ? "font-semibold text-[#D0ED83]" : "font-medium text-[#A6AFA8]"
              }`}
            >
              <span>{tab.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 h-[3px] w-11 rounded-full bg-[#D0ED83]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Área central alternável (preserva mesma sessão e cronômetro) */}
      {viewMode === "mascot" ? (
        <RunningMascotCanvas
          state={mascotState}
          clockText={clockText}
          distanceLabel={distanceLabel}
          paceLabel={avgPaceLabel}
          gender={mascotGender}
          onGenderChange={onGenderChange}
          batterySaver={batterySaver}
          reducedMotion={reducedMotion}
        />
      ) : viewMode === "map" ? (
        isTreadmill ? (
          <section
            aria-label="Modo esteira indoor"
            className="flex min-h-[260px] flex-col items-center justify-center rounded-[24px] bg-[#20281D] px-6 py-10 text-center"
          >
            <h2 className="text-[22px] font-bold text-[#F4F5F1]">Esteira indoor</h2>
            <p className="mt-1 text-[14px] text-[#A6AFA8]">GPS desativado</p>
            {targetSpeedKmH !== null ? (
              <>
                <p className="mt-6 text-[56px] font-bold leading-none tabular-nums text-[#F4F5F1]">
                  {targetSpeedKmH.toFixed(1).replace(".", ",")}
                </p>
                <p className="mt-2 text-[13px] text-[#A6AFA8]">
                  km/h · velocidade alvo
                </p>
              </>
            ) : (
              <p className="mt-6 max-w-xs text-[13px] text-[#A6AFA8]">
                <Footprints className="mx-auto mb-2 h-5 w-5 text-[#D0ED83]" aria-hidden="true" />
                Nenhuma velocidade alvo prescrita para esta etapa. Registre os dados reais em
                &ldquo;Dados da esteira&rdquo;.
              </p>
            )}
          </section>
        ) : (
          <RunningRouteMap
            points={gpsPoints}
            hideStartEndOnPreview={activeSession.hideStartEndOnShare}
            gpsStatusMessage={gpsStatusMsg}
            onRetryGps={onRetryGps}
          />
        )
      ) : (
        <section aria-label="Indicadores da corrida" className="py-2 text-center">
          <p className="text-[13px] text-[#A6AFA8]">Tempo total</p>
          <p className="mt-1 text-[52px] font-bold leading-none tabular-nums text-[#F4F5F1]">
            {clockText}
          </p>
          <p className="mt-2 text-[13px] text-[#A6AFA8]">{statusText}</p>

          <div className="mt-6 grid grid-cols-1 gap-y-4 min-[340px]:grid-cols-3 min-[340px]:gap-y-0">
            <div className="min-[340px]:border-r min-[340px]:border-white/10 min-[340px]:pr-2">
              <p className="text-[12px] text-[#A6AFA8]">Distância</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums text-[#F4F5F1]">
                {distanceLabel}
              </p>
            </div>
            <div className="min-[340px]:border-r min-[340px]:border-white/10 min-[340px]:px-2">
              <p className="text-[12px] text-[#A6AFA8]">Pace atual</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums text-[#F4F5F1]">
                {currentPaceLabel}
              </p>
            </div>
            <div className="min-[340px]:pl-2">
              <p className="text-[12px] text-[#A6AFA8]">Pace médio</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums text-[#F4F5F1]">
                {avgPaceLabel}
              </p>
            </div>
          </div>

          {measuredDistanceKm === null && (
            <p className="mt-5 text-[12px] text-[#A6AFA8]">
              {isTreadmill
                ? "Distância e pace disponíveis após registro na esteira."
                : "Aguardando distância válida do GPS para calcular o pace."}
            </p>
          )}
        </section>
      )}

      {/* Etapa atual (fora do cartão protagonista) */}
      {currentStage && (
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[12px] text-[#A6AFA8]">
                Etapa {activeStageIdx + 1} de {expandedStages.length}
              </p>
              <p className="mt-0.5 break-words text-[18px] font-bold leading-snug text-[#F4F5F1]">
                {currentStage.label}
              </p>
            </div>
            {stageRemainingSec !== null && (
              <div className="shrink-0 text-right">
                <p className="text-[12px] text-[#A6AFA8]">Restante</p>
                <p className="mt-0.5 text-[24px] font-bold leading-none tabular-nums text-[#D0ED83]">
                  {formatDurationClock(stageRemainingSec)}
                </p>
              </div>
            )}
          </div>

          {/* Barra segmentada compacta */}
          <div className="flex gap-1" aria-hidden="true">
            {expandedStages.map((st, idx) => {
              const color =
                idx < activeStageIdx
                  ? "#D0ED83"
                  : idx === activeStageIdx
                    ? RUNNING_STAGE_META[st.type].colorHex
                    : "rgba(255,255,255,0.12)";
              return (
                <div
                  key={`${st.stageId}-${idx}`}
                  className="h-2 flex-1 rounded-full transition-colors"
                  style={{ backgroundColor: color }}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-[13px]">
            <span className="truncate text-[#A6AFA8]">
              {nextStage ? `Próxima: ${nextStage.label}` : "Última etapa do treino"}
            </span>
            <button
              type="button"
              onClick={() => {
                setConfirmSkipStage(false);
                setOpenSheet("stages");
              }}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-0.5 font-semibold text-[#D0ED83]"
            >
              Ver etapas
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {viewMode !== "mascot" && measuredDistanceKm === null && (
            <p className="text-[12px] text-[#A6AFA8]">
              {isTreadmill
                ? "Distância e pace disponíveis após registro."
                : "Distância e pace disponíveis com sinal GPS válido."}
            </p>
          )}
        </div>
      )}

      {/* Botões principais Pausar/Retomar e Finalizar */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void onTimerAction(
              activeSession.status === "IN_PROGRESS" ? "PAUSE" : "RESUME",
            )
          }
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#D0ED83] px-4 text-[15px] font-semibold text-[#111510] disabled:opacity-60"
        >
          {activeSession.status === "IN_PROGRESS" ? (
            <>
              <Pause className="h-4 w-4" aria-hidden="true" />
              Pausar
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Retomar
            </>
          )}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setConfirmDiscardRun(false);
            setOpenSheet("finish");
          }}
          className="inline-flex min-h-[52px] items-center justify-center rounded-full border border-white/15 bg-[#20281D] px-4 text-[15px] font-semibold text-[#F4F5F1] disabled:opacity-60"
        >
          Finalizar
        </button>
      </div>

      {/* Lista de configurações (separadores finos) */}
      <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
        <button
          type="button"
          onClick={() => setOpenSheet("audio")}
          className="flex min-h-[60px] w-full items-center justify-between gap-3 py-3 text-left"
        >
          <div>
            <p className="text-[15px] font-semibold text-[#F4F5F1]">
              Voz e vibração
            </p>
            <p className="text-[12px] text-[#A6AFA8]">Configurações da sessão</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[#D0ED83]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setOpenSheet("mascot")}
          className="flex min-h-[60px] w-full items-center justify-between gap-3 py-3 text-left"
        >
          <div>
            <p className="text-[15px] font-semibold text-[#F4F5F1]">
              Mascote e economia
            </p>
            <p className="text-[12px] text-[#A6AFA8]">Reduzir movimento · bateria</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[#D0ED83]" aria-hidden="true" />
        </button>

        {isTreadmill ? (
          <button
            type="button"
            onClick={() => setOpenSheet("treadmill")}
            className="flex min-h-[60px] w-full items-center justify-between gap-3 py-3 text-left"
          >
            <div>
              <p className="text-[15px] font-semibold text-[#F4F5F1]">
                Dados da esteira
              </p>
              <p className="text-[12px] text-[#A6AFA8]">
                Distância, velocidade e inclinação
              </p>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#D0ED83]" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpenSheet("gps")}
            className="flex min-h-[60px] w-full items-center justify-between gap-3 py-3 text-left"
          >
            <div>
              <p className="text-[15px] font-semibold text-[#F4F5F1]">
                GPS e Auto-Pause
              </p>
              <p className="text-[12px] text-[#A6AFA8]">{gpsStatusMsg}</p>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#D0ED83]" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setOpenSheet("background")}
          className="flex min-h-[60px] w-full items-center justify-between gap-3 py-3 text-left"
        >
          <div>
            <p className="text-[15px] font-semibold text-[#F4F5F1]">
              Uso em segundo plano
            </p>
            <p className="text-[12px] text-[#A6AFA8]">Permissões e limitações</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[#D0ED83]" aria-hidden="true" />
        </button>
      </div>

      {/* Bottom Sheet: Ver etapas */}
      <RunningBottomSheet
        open={openSheet === "stages"}
        onClose={() => setOpenSheet(null)}
        title="Etapas do treino"
        subtitle={`${expandedStages.length} etapas prescritas`}
      >
        <div className="space-y-4">
          {expandedStages.length === 0 ? (
            <p className="text-[13px] text-[#A6AFA8]">
              Esta é uma corrida livre sem etapas fixas.
            </p>
          ) : (
            <ol className="divide-y divide-white/[0.07]">
              {expandedStages.map((st, idx) => {
                const exec = executedStages.find((e) => e.stageIndex === idx);
                const isCurrent = idx === activeStageIdx;
                return (
                  <li
                    key={`${st.stageId}-${idx}`}
                    className={`flex items-center justify-between gap-3 py-3 ${
                      isCurrent ? "text-[#F4F5F1]" : "text-[#A6AFA8]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: RUNNING_STAGE_META[st.type].colorHex }}
                      />
                      <div className="min-w-0">
                        <p
                          className={`truncate text-[14px] ${
                            isCurrent ? "font-bold text-[#F4F5F1]" : "font-medium"
                          }`}
                        >
                          {idx + 1}. {st.label}
                        </p>
                        <p className="text-[12px] tabular-nums text-[#A6AFA8]">
                          {RUNNING_STAGE_META[st.type].label}
                          {st.durationSeconds
                            ? ` · ${formatDurationClock(st.durationSeconds)}`
                            : ""}
                          {st.distanceKm ? ` · ${formatKmPtBr(st.distanceKm)} km` : ""}
                          {st.targetPaceSecPerKm
                            ? ` · ${formatPace(st.targetPaceSecPerKm)}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold">
                      {exec?.status === "COMPLETED" ? (
                        <span className="text-[#D0ED83]">Feita</span>
                      ) : exec?.status === "SKIPPED" ? (
                        <span className="text-amber-300">Pulada</span>
                      ) : isCurrent ? (
                        <span className="text-[#D0ED83]">Atual</span>
                      ) : (
                        ""
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {nextStage && (
            <div className="space-y-2 border-t border-white/[0.08] pt-3">
              {confirmSkipStage ? (
                <div className="space-y-2 rounded-[14px] bg-[#20281D] p-3 text-[13px]">
                  <p className="text-[#F4F5F1]">
                    Confirmar pular a etapa atual? Ela ficará registrada como pulada.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onAdvanceStage("SKIPPED");
                        setConfirmSkipStage(false);
                      }}
                      className="min-h-[44px] rounded-full bg-amber-400 text-[13px] font-semibold text-[#111510]"
                    >
                      Confirmar pular
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmSkipStage(false)}
                      className="min-h-[44px] rounded-full bg-[#161C14] text-[13px] font-semibold text-[#F4F5F1]"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmSkipStage(true)}
                    className="min-h-[46px] rounded-full border border-white/15 bg-[#20281D] text-[13px] font-semibold text-[#F4F5F1]"
                  >
                    Pular etapa
                  </button>
                  <button
                    type="button"
                    onClick={() => onAdvanceStage("COMPLETED")}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full bg-[#D0ED83] text-[13px] font-semibold text-[#111510]"
                  >
                    <FastForward className="h-4 w-4" aria-hidden="true" />
                    Avançar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </RunningBottomSheet>

      {/* Bottom Sheet: Voz e vibração */}
      <RunningBottomSheet
        open={openSheet === "audio"}
        onClose={() => setOpenSheet(null)}
        title="Voz e vibração"
        subtitle="Alertas determinísticos de etapa e ritmo"
      >
        <div className="space-y-3">
          <label className="flex min-h-[52px] items-center justify-between gap-3 border-b border-white/[0.07] text-[14px] text-[#F4F5F1]">
            <span>Alertas por voz (PT-BR)</span>
            <input
              type="checkbox"
              checked={audioSettings.enabled}
              onChange={(e) =>
                onAudioSettingsChange((prev) => ({ ...prev, enabled: e.target.checked }))
              }
              className="h-5 w-5 accent-[#D0ED83]"
            />
          </label>
          <label className="flex min-h-[52px] items-center justify-between gap-3 text-[14px] text-[#F4F5F1]">
            <span>Vibração ao mudar etapa</span>
            <input
              type="checkbox"
              checked={audioSettings.vibrateEnabled}
              onChange={(e) =>
                onAudioSettingsChange((prev) => ({
                  ...prev,
                  vibrateEnabled: e.target.checked,
                }))
              }
              className="h-5 w-5 accent-[#D0ED83]"
            />
          </label>
          <p className="text-[12px] leading-relaxed text-[#A6AFA8]">
            Navegadores móveis podem silenciar síntese de voz ou vibração com a tela
            bloqueada.
          </p>
        </div>
      </RunningBottomSheet>

      {/* Bottom Sheet: Mascote e economia */}
      <RunningBottomSheet
        open={openSheet === "mascot"}
        onClose={() => setOpenSheet(null)}
        title="Mascote e economia"
        subtitle="Preferências visuais salvas neste dispositivo"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
            <span className="text-[14px] text-[#F4F5F1]">Personagem</span>
            <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[#20281D] p-1">
              <button
                type="button"
                onClick={() => onGenderChange("male")}
                className={`min-h-[36px] rounded-full px-3 text-[13px] font-semibold ${
                  mascotGender === "male"
                    ? "bg-[#D0ED83] text-[#111510]"
                    : "text-[#A6AFA8]"
                }`}
              >
                Masculino
              </button>
              <button
                type="button"
                onClick={() => onGenderChange("female")}
                className={`min-h-[36px] rounded-full px-3 text-[13px] font-semibold ${
                  mascotGender === "female"
                    ? "bg-[#D0ED83] text-[#111510]"
                    : "text-[#A6AFA8]"
                }`}
              >
                Feminino
              </button>
            </div>
          </div>

          <label className="flex min-h-[52px] items-center justify-between gap-3 border-b border-white/[0.07] text-[14px] text-[#F4F5F1]">
            <span>Economia de bateria</span>
            <input
              type="checkbox"
              checked={batterySaver}
              onChange={onToggleBatterySaver}
              className="h-5 w-5 accent-[#D0ED83]"
            />
          </label>

          <label className="flex min-h-[52px] items-center justify-between gap-3 text-[14px] text-[#F4F5F1]">
            <span>Reduzir movimento</span>
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={onToggleReducedMotion}
              className="h-5 w-5 accent-[#D0ED83]"
            />
          </label>
        </div>
      </RunningBottomSheet>

      {/* Bottom Sheet: Dados da esteira */}
      <RunningBottomSheet
        open={openSheet === "treadmill"}
        onClose={() => setOpenSheet(null)}
        title="Dados da esteira"
        subtitle="Preencha os valores reais exibidos no painel da esteira"
      >
        <div className="space-y-3 text-[13px]">
          <label className="block space-y-1">
            <span className="text-[#A6AFA8]">Distância percorrida (km)</span>
            <input
              inputMode="decimal"
              value={finishDistanceKm}
              onChange={(e) => onFinishDistanceChange(e.target.value)}
              placeholder="Ex.: 5.0"
              className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[#A6AFA8]">Velocidade (km/h)</span>
              <input
                inputMode="decimal"
                value={treadmillSpeed}
                onChange={(e) => onTreadmillSpeedChange(e.target.value)}
                placeholder={targetSpeedKmH ? targetSpeedKmH.toFixed(1) : "10.0"}
                className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#A6AFA8]">Inclinação (%)</span>
              <input
                inputMode="decimal"
                value={treadmillIncline}
                onChange={(e) => onTreadmillInclineChange(e.target.value)}
                placeholder="1.0"
                className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
              />
            </label>
          </div>
          <p className="text-[12px] text-[#A6AFA8]">
            A velocidade alvo prescrita não é convertida automaticamente em resultado medido.
          </p>
        </div>
      </RunningBottomSheet>

      {/* Bottom Sheet: GPS e Auto-Pause (Rua) */}
      <RunningBottomSheet
        open={openSheet === "gps"}
        onClose={() => setOpenSheet(null)}
        title="GPS e Auto-Pause"
        subtitle={gpsStatusMsg}
      >
        <div className="space-y-3">
          <label className="flex min-h-[52px] items-center justify-between gap-3 border-b border-white/[0.07] text-[14px] text-[#F4F5F1]">
            <span>Rastreamento GPS ativo</span>
            <input
              type="checkbox"
              checked={gpsEnabled}
              onChange={onToggleGps}
              className="h-5 w-5 accent-[#D0ED83]"
            />
          </label>
          <label className="flex min-h-[52px] items-center justify-between gap-3 text-[14px] text-[#F4F5F1]">
            <span>Auto-Pause ao parar</span>
            <input
              type="checkbox"
              checked={autoPauseEnabled}
              onChange={onToggleAutoPause}
              className="h-5 w-5 accent-[#D0ED83]"
            />
          </label>
        </div>
      </RunningBottomSheet>

      {/* Bottom Sheet: Uso em segundo plano */}
      <RunningBottomSheet
        open={openSheet === "background"}
        onClose={() => setOpenSheet(null)}
        title="Uso em segundo plano"
        subtitle="Limitações reais de navegadores e PWA"
      >
        <ul className="list-disc space-y-2 pl-4 text-[13px] leading-relaxed text-[#A6AFA8]">
          {PWA_RUNNING_LIMITATIONS.map((lim) => (
            <li key={lim}>{lim}</li>
          ))}
        </ul>
      </RunningBottomSheet>

      {/* Bottom Sheet: Finalizar e salvar corrida */}
      <RunningBottomSheet
        open={openSheet === "finish"}
        onClose={() => setOpenSheet(null)}
        title="Finalizar corrida"
        subtitle="Confira os dados reais antes de salvar no histórico"
      >
        <div className="space-y-3.5 text-[13px]">
          <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
            <span className="text-[#A6AFA8]">Tempo ativo</span>
            <strong className="text-[18px] font-bold tabular-nums text-[#D0ED83]">
              {clockText}
            </strong>
          </div>

          <label className="block space-y-1">
            <span className="text-[#A6AFA8]">Distância final (km)</span>
            <input
              inputMode="decimal"
              value={finishDistanceKm}
              onChange={(e) => onFinishDistanceChange(e.target.value)}
              className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
            />
          </label>

          {isTreadmill && (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[#A6AFA8]">Velocidade (km/h)</span>
                <input
                  inputMode="decimal"
                  value={treadmillSpeed}
                  onChange={(e) => onTreadmillSpeedChange(e.target.value)}
                  placeholder="Ex.: 10.0"
                  className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#A6AFA8]">Inclinação (%)</span>
                <input
                  inputMode="decimal"
                  value={treadmillIncline}
                  onChange={(e) => onTreadmillInclineChange(e.target.value)}
                  placeholder="Ex.: 1.0"
                  className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
                />
              </label>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-[#A6AFA8]">Observações (opcional)</span>
            <input
              value={finishNotes}
              onChange={(e) => onFinishNotesChange(e.target.value)}
              placeholder="Como foi o treino?"
              className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
            />
          </label>

          {error && (
            <p className="rounded-[12px] bg-red-500/12 p-2.5 text-[12px] text-red-200">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void onTimerAction("FINISH").then((ok) => {
                if (ok) setOpenSheet(null);
              });
            }}
            className="min-h-[50px] w-full rounded-full bg-[#D0ED83] text-[15px] font-semibold text-[#111510] disabled:opacity-60"
          >
            {busy ? "Salvando..." : "Confirmar e salvar corrida"}
          </button>

          {!confirmDiscardRun ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmDiscardRun(true)}
              className="min-h-[44px] w-full text-center text-[13px] text-red-300"
            >
              Descartar sessão aberta
            </button>
          ) : (
            <div className="space-y-2 rounded-[14px] bg-red-500/12 p-3 text-[12px] text-red-200">
              <p>Tem certeza? Esta sessão não será salva no histórico.</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void onTimerAction("CANCEL").then((ok) => {
                      if (ok) {
                        setConfirmDiscardRun(false);
                        setOpenSheet(null);
                      }
                    });
                  }}
                  className="min-h-[44px] rounded-full bg-red-500 font-semibold text-white"
                >
                  Descartar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDiscardRun(false)}
                  className="min-h-[44px] rounded-full bg-[#20281D] font-semibold text-[#F4F5F1]"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </RunningBottomSheet>
    </div>
  );
}
