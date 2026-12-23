"use client";

import React, { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { RunningBottomSheet } from "./RunningBottomSheet";
import { formatDateHeadingBr, formatKmPtBr } from "@/modules/running/calendar-utils";
import {
  DATA_SOURCE_LABEL,
  DIFFICULTY_LEVEL_META,
  formatDurationClock,
  getRunningWorkoutTypeLabel,
  type RunningSessionDTO,
} from "@/modules/running/contracts";

interface RunningHistoryTabProps {
  history: RunningSessionDTO[];
  onOpenManualForm: () => void;
  onOpenReport: (s: RunningSessionDTO) => void;
}

const EXTERNAL_PROVIDERS = [
  "Strava",
  "Garmin",
  "Apple Watch",
  "Apple HealthKit",
  "Wear OS",
  "Health Connect",
] as const;

/**
 * Tela 06 — Histórico (V2_03_Mascote).
 * - Ação compacta Registro manual (+ Adicionar) acima da lista.
 * - Atividades agrupadas por data decrescente com separadores finos.
 * - Detalhes, mapa, privacidade e exclusão de GPS ficam dentro do relatório.
 * - Dispositivos externos honestos (Não conectado · Fase 5).
 */
export function RunningHistoryTab({
  history,
  onOpenManualForm,
  onOpenReport,
}: RunningHistoryTabProps) {
  const [devicesOpen, setDevicesOpen] = useState(false);

  const grouped = useMemo(() => {
    const map = new Map<string, RunningSessionDTO[]>();
    const sorted = [...history].sort((a, b) =>
      b.localDate !== a.localDate
        ? b.localDate.localeCompare(a.localDate)
        : b.startedAt.localeCompare(a.startedAt),
    );
    for (const s of sorted) {
      const list = map.get(s.localDate) ?? [];
      list.push(s);
      map.set(s.localDate, list);
    }
    return Array.from(map.entries());
  }, [history]);

  return (
    <div className="space-y-5">
      {/* Linha compacta Registro manual */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <p className="text-[15px] font-semibold text-[#F4F5F1]">
            Registro manual
          </p>
          <p className="text-[12px] text-[#A6AFA8]">Rua ou esteira</p>
        </div>
        <button
          type="button"
          onClick={onOpenManualForm}
          className="min-h-[44px] shrink-0 rounded-full px-3 text-[13px] font-semibold text-[#D0ED83] hover:bg-[#20281D]"
        >
          + Adicionar
        </button>
      </div>

      {/* Cabeçalho Atividades */}
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[20px] font-bold tracking-tight text-[#F4F5F1]">
          Atividades
        </h2>
        <span className="text-[12px] font-semibold tabular-nums text-[#D0ED83]">
          {history.length} {history.length === 1 ? "registro" : "registros"}
        </span>
      </div>

      {grouped.length === 0 ? (
        <div className="rounded-[20px] bg-[#20281D]/60 p-6 text-center text-[14px] text-[#A6AFA8]">
          Nenhuma corrida registrada ainda.
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([date, sessions]) => (
            <section key={date} aria-label={`Atividades de ${formatDateHeadingBr(date)}`}>
              <h3 className="pb-1.5 text-[12px] font-medium tabular-nums text-[#A6AFA8]">
                {formatDateHeadingBr(date)}
              </h3>
              <ul className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                {sessions.map((s) => {
                  const diffMeta = s.feedback
                    ? DIFFICULTY_LEVEL_META.find(
                        (m) => m.value === s.feedback!.difficultyLevel,
                      )
                    : null;
                  const activeSec =
                    s.activeDurationSeconds > 0
                      ? s.activeDurationSeconds
                      : s.durationSeconds;
                  const sourceLabel = DATA_SOURCE_LABEL[s.dataSource] ?? s.dataSource;
                  const statusTone =
                    s.dataReliabilityFlag === "ANOMALY_REVIEW"
                      ? "text-amber-300"
                      : !diffMeta
                        ? "text-[#D9B978]"
                        : "text-[#A6AFA8]";
                  const statusText =
                    s.dataReliabilityFlag === "ANOMALY_REVIEW"
                      ? "Duração em revisão"
                      : !diffMeta
                        ? "Avaliar treino"
                        : `${sourceLabel} · ${diffMeta.label}`;

                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => onOpenReport(s)}
                        className="flex min-h-[72px] w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-white/[0.02]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold text-[#F4F5F1]">
                            {getRunningWorkoutTypeLabel(s.workoutType)}
                          </p>
                          <p className="mt-0.5 text-[17px] font-bold tabular-nums text-[#F4F5F1]">
                            {formatKmPtBr(s.distanceKm, 2)} km ·{" "}
                            {formatDurationClock(activeSec)}
                          </p>
                          <p className={`mt-0.5 truncate text-[12px] ${statusTone}`}>
                            {statusText}
                          </p>
                        </div>
                        <ChevronRight
                          className="h-5 w-5 shrink-0 text-[#D0ED83]"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {/* Dispositivos externos */}
      <button
        type="button"
        onClick={() => setDevicesOpen(true)}
        className="flex min-h-[60px] w-full items-center justify-between gap-3 border-t border-white/[0.08] pt-3 text-left"
      >
        <div>
          <p className="text-[15px] font-semibold text-[#F4F5F1]">
            Dispositivos externos
          </p>
          <p className="text-[12px] text-[#A6AFA8]">Nenhum dispositivo conectado</p>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-[#D0ED83]" aria-hidden="true" />
      </button>

      <RunningBottomSheet
        open={devicesOpen}
        onClose={() => setDevicesOpen(false)}
        title="Dispositivos externos"
        subtitle="Integrações planejadas para a Fase 5 (após hospedagem)"
      >
        <div className="space-y-3">
          <ul className="divide-y divide-white/[0.08] text-[14px]">
            {EXTERNAL_PROVIDERS.map((provider) => (
              <li key={provider} className="flex items-center justify-between py-3">
                <span className="text-[#F4F5F1]">{provider}</span>
                <span className="text-[12px] text-[#A6AFA8]">Não conectado · Em breve</span>
              </li>
            ))}
          </ul>
          <p className="text-[12px] leading-relaxed text-[#A6AFA8]">
            Nenhum provedor externo está conectado nesta versão. Seus dados de localização e
            frequência cardíaca nunca são compartilhados com lojistas.
          </p>
        </div>
      </RunningBottomSheet>
    </div>
  );
}
