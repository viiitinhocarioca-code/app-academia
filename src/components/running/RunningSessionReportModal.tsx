"use client";

import { useState } from "react";
import { AlertTriangle, EyeOff, Trash2, X } from "lucide-react";
import { RunningRouteMap } from "@/components/running/RunningRouteMap";
import { LinkedWatchDataCard } from "@/components/student/atividades/LinkedWatchDataCard";
import { formatDateHeadingBr, formatKmPtBr } from "@/modules/running/calendar-utils";
import {
  computePaceSecPerKm,
  computeSpeedKmH,
  DATA_SOURCE_LABEL,
  DIFFICULTY_LEVEL_META,
  formatDurationClock,
  formatPace,
  getRunningWorkoutTypeLabel,
  type RunningSessionDTO,
} from "@/modules/running/contracts";

interface RunningSessionReportModalProps {
  session: RunningSessionDTO | null;
  onClose: () => void;
  onRequestFeedback?: (session: RunningSessionDTO) => void;
  onTogglePrivacy?: (session: RunningSessionDTO) => Promise<void> | void;
  onDeleteGps?: (session: RunningSessionDTO) => Promise<void> | void;
}

const COMP_STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  ON_TARGET: { text: "No alvo", cls: "text-[#D0ED83]" },
  FASTER_THAN_TARGET: { text: "Mais rápido", cls: "text-amber-300" },
  SLOWER_THAN_TARGET: { text: "Mais lento", cls: "text-sky-300" },
  PARTIAL: { text: "Parcial", cls: "text-orange-300" },
  SKIPPED: { text: "Pulada", cls: "text-red-300" },
  NOT_EVALUABLE: { text: "Sem registro", cls: "text-[#A6AFA8]" },
};

export function RunningSessionReportModal({
  session,
  onClose,
  onRequestFeedback,
  onTogglePrivacy,
  onDeleteGps,
}: RunningSessionReportModalProps) {
  const [confirmDeleteGps, setConfirmDeleteGps] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);

  if (!session) return null;

  const activeSec =
    session.activeDurationSeconds > 0
      ? session.activeDurationSeconds
      : session.durationSeconds;
  const avgPace = computePaceSecPerKm(session.distanceKm, activeSec);
  const avgSpeed = computeSpeedKmH(session.distanceKm, activeSec);
  const diffMeta = session.feedback
    ? DIFFICULTY_LEVEL_META.find((m) => m.value === session.feedback!.difficultyLevel)
    : null;
  const hasGpsPoints = Boolean(session.routePoints && session.routePoints.length > 0);

  async function handleTogglePrivacy() {
    if (!onTogglePrivacy || !session || privacyBusy) return;
    setPrivacyBusy(true);
    try {
      await onTogglePrivacy(session);
    } finally {
      setPrivacyBusy(false);
    }
  }

  async function handleConfirmDeleteGps() {
    if (!onDeleteGps || !session || privacyBusy) return;
    setPrivacyBusy(true);
    try {
      await onDeleteGps(session);
      setConfirmDeleteGps(false);
    } finally {
      setPrivacyBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-report-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="safe-bottom max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-[24px] border border-white/[0.08] bg-[#161C14] p-5 shadow-2xl sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-[#D0ED83]">
              {getRunningWorkoutTypeLabel(session.workoutType)}
            </p>
            <h2
              id="session-report-title"
              className="text-[20px] font-bold leading-tight text-[#F4F5F1]"
            >
              {formatDateHeadingBr(session.localDate)} ·{" "}
              {session.environment === "TREADMILL" ? "Esteira" : "Rua"}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#A6AFA8]">
              Origem: {DATA_SOURCE_LABEL[session.dataSource] ?? session.dataSource}
              {session.importStatus !== "LOCAL" ? ` · ${session.importStatus}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar relatório"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#20281D] text-[#F4F5F1]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {session.dataReliabilityFlag === "ANOMALY_REVIEW" && session.anomalyReason && (
          <div className="mt-3.5 flex items-start gap-2.5 rounded-[14px] bg-red-500/12 p-3 text-[12px] text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <span>{session.anomalyReason}</span>
          </div>
        )}

        {/* Métricas principais */}
        <div className="mt-4 grid grid-cols-2 gap-y-3 border-y border-white/[0.08] py-4 sm:grid-cols-4">
          <div className="pr-2">
            <p className="text-[11px] text-[#A6AFA8]">Distância</p>
            <p className="text-[17px] font-bold tabular-nums text-[#F4F5F1]">
              {formatKmPtBr(session.distanceKm, 2)} km
            </p>
          </div>
          <div className="pr-2">
            <p className="text-[11px] text-[#A6AFA8]">Tempo</p>
            <p className="text-[17px] font-bold tabular-nums text-[#F4F5F1]">
              {formatDurationClock(activeSec)}
            </p>
          </div>
          <div className="pr-2">
            <p className="text-[11px] text-[#A6AFA8]">Pace médio</p>
            <p className="text-[17px] font-bold tabular-nums text-[#D0ED83]">
              {formatPace(avgPace)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#A6AFA8]">Vel. média</p>
            <p className="text-[17px] font-bold tabular-nums text-[#F4F5F1]">
              {avgSpeed ? `${avgSpeed.toFixed(1).replace(".", ",")} km/h` : "—"}
            </p>
          </div>
        </div>

        {/* Métricas fisiológicas/percurso (honestas) */}
        <div className="grid grid-cols-3 gap-2 border-b border-white/[0.08] py-3.5 text-[12px]">
          <div>
            <p className="text-[11px] text-[#A6AFA8]">Desnível</p>
            <p className="font-semibold text-[#F4F5F1]">
              {session.elevationGainM !== null
                ? `+${Math.round(session.elevationGainM)} m`
                : "Não coletado"}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#A6AFA8]">FC média</p>
            <p className="font-semibold text-[#F4F5F1]">
              {session.physiological?.hrAvgBpm
                ? `${session.physiological.hrAvgBpm} bpm`
                : "Não coletado"}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#A6AFA8]">Cadência</p>
            <p className="font-semibold text-[#F4F5F1]">
              {session.biomechanics?.cadenceSpm
                ? `${session.biomechanics.cadenceSpm} spm`
                : "Não coletado"}
            </p>
          </div>
        </div>

        {/* Dados do relógio vinculados a esta corrida (só aparece quando existem) */}
        <div className="py-3 empty:hidden">
          <LinkedWatchDataCard runningSessionId={session.id} />
        </div>

        {/* Dados da esteira */}
        {session.environment === "TREADMILL" &&
          (session.treadmillSpeedKmH !== null || session.treadmillInclinePct !== null) && (
            <div className="border-b border-white/[0.08] py-3.5 text-[12px] text-[#A6AFA8]">
              <p className="font-semibold text-[#F4F5F1]">Dados informados na esteira</p>
              <p className="mt-1 tabular-nums">
                {session.treadmillSpeedKmH !== null
                  ? `Velocidade: ${session.treadmillSpeedKmH.toFixed(1).replace(".", ",")} km/h`
                  : "Velocidade não informada"}
                {" · "}
                {session.treadmillInclinePct !== null
                  ? `Inclinação: ${session.treadmillInclinePct.toFixed(1).replace(".", ",")}%`
                  : "Inclinação não informada"}
              </p>
            </div>
          )}

        {/* Tempo por modalidade */}
        {session.stageTimes && (
          <div className="border-b border-white/[0.08] py-3.5 text-[12px]">
            <p className="font-semibold text-[#F4F5F1]">Tempo por modalidade</p>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[#A6AFA8]">
              <span>Aquec.: {formatDurationClock(session.stageTimes.warmupSec)}</span>
              <span>Caminhada: {formatDurationClock(session.stageTimes.walkSec)}</span>
              <span>Corrida: {formatDurationClock(session.stageTimes.runSec)}</span>
              <span>Tiro: {formatDurationClock(session.stageTimes.sprintSec)}</span>
              <span>Recup.: {formatDurationClock(session.stageTimes.recoverySec)}</span>
            </div>
          </div>
        )}

        {/* Planejado vs Realizado */}
        {session.plannedVsActual && session.plannedVsActual.length > 0 && (
          <div className="border-b border-white/[0.08] py-3.5">
            <p className="mb-2 text-[12px] font-semibold text-[#F4F5F1]">
              Planejado vs Realizado
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="border-b border-white/[0.07] text-[#A6AFA8]">
                  <tr>
                    <th className="py-2 pr-2 font-medium">Etapa</th>
                    <th className="py-2 pr-2 font-medium">Meta</th>
                    <th className="py-2 pr-2 font-medium">Real</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {session.plannedVsActual.map((row) => {
                    const st =
                      COMP_STATUS_LABEL[row.status] ?? COMP_STATUS_LABEL.NOT_EVALUABLE;
                    return (
                      <tr key={row.stageIndex}>
                        <td className="py-2 pr-2 text-[#F4F5F1]">{row.label}</td>
                        <td className="py-2 pr-2 tabular-nums text-[#A6AFA8]">
                          {row.plannedPaceSecPerKm
                            ? formatPace(row.plannedPaceSecPerKm)
                            : row.plannedDurationSeconds
                              ? formatDurationClock(row.plannedDurationSeconds)
                              : "—"}
                        </td>
                        <td className="py-2 pr-2 tabular-nums text-[#F4F5F1]">
                          {row.actualPaceSecPerKm
                            ? formatPace(row.actualPaceSecPerKm)
                            : row.actualDurationSeconds
                              ? formatDurationClock(row.actualDurationSeconds)
                              : "—"}
                        </td>
                        <td className={`py-2 font-semibold ${st.cls}`}>{st.text}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Mapa de rota quando GPS */}
        {session.routePoints && session.routePoints.length > 1 && (
          <div className="py-4">
            <RunningRouteMap
              points={session.routePoints}
              hideStartEndOnPreview={session.hideStartEndOnShare}
            />
          </div>
        )}

        {/* Privacidade & exclusão apenas do GPS */}
        {hasGpsPoints && (onTogglePrivacy || onDeleteGps) && (
          <div className="border-t border-white/[0.08] py-3.5">
            <p className="text-[12px] font-semibold text-[#F4F5F1]">
              Privacidade da localização
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {onTogglePrivacy && (
                <button
                  type="button"
                  disabled={privacyBusy}
                  onClick={() => void handleTogglePrivacy()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#20281D] px-4 text-[12px] font-semibold text-[#F4F5F1]"
                >
                  <EyeOff className="h-4 w-4 text-[#D0ED83]" aria-hidden="true" />
                  {session.hideStartEndOnShare
                    ? "Início/fim ocultos"
                    : "Ocultar início/fim"}
                </button>
              )}
              {onDeleteGps && !confirmDeleteGps && (
                <button
                  type="button"
                  disabled={privacyBusy}
                  onClick={() => setConfirmDeleteGps(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-red-500/12 px-4 text-[12px] font-semibold text-red-300"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Apagar coordenadas GPS
                </button>
              )}
            </div>

            {confirmDeleteGps && (
              <div className="mt-3 rounded-[14px] bg-red-500/12 p-3 text-[12px] text-red-200">
                <p>
                  Confirmar exclusão apenas do trajeto GPS? A distância total, duração e
                  histórico da corrida serão preservados.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    disabled={privacyBusy}
                    onClick={() => void handleConfirmDeleteGps()}
                    className="min-h-[44px] flex-1 rounded-full bg-red-500 px-3 text-[12px] font-semibold text-white"
                  >
                    Confirmar exclusão
                  </button>
                  <button
                    type="button"
                    disabled={privacyBusy}
                    onClick={() => setConfirmDeleteGps(false)}
                    className="min-h-[44px] flex-1 rounded-full bg-[#20281D] px-3 text-[12px] font-semibold text-[#F4F5F1]"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Feedback */}
        <div className="border-t border-white/[0.08] pt-4 text-[13px]">
          {diffMeta && session.feedback ? (
            <div className="space-y-2">
              <p className={`font-semibold ${diffMeta.textClass}`}>
                Avaliação: {diffMeta.label}
                {session.feedback.rpe !== null ? ` · RPE ${session.feedback.rpe}/10` : ""}
              </p>
              {session.feedback.comment && (
                <p className="text-[#F4F5F1]">{session.feedback.comment}</p>
              )}
              {session.feedback.trainerReply && (
                <p className="rounded-[12px] bg-[#20281D] px-3.5 py-2.5 text-[#D0ED83]">
                  <strong>Treinador: </strong>
                  {session.feedback.trainerReply}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#A6AFA8]">Feedback ainda não enviado.</span>
              {onRequestFeedback && (
                <button
                  type="button"
                  onClick={() => onRequestFeedback(session)}
                  className="min-h-[44px] rounded-full bg-[#D0ED83] px-4 text-[13px] font-semibold text-[#111510]"
                >
                  Avaliar agora
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
