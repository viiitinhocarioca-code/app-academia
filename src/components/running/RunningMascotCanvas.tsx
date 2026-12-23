"use client";

import React from "react";
import { RunningMascotImage, type MascotGender } from "./RunningMascotImage";

export type { MascotGender };

export type MascotMotionState =
  | "WAITING"
  | "WALKING"
  | "RUNNING"
  | "SPRINTING"
  | "RECOVERY"
  | "PAUSED"
  | "FINISHED"
  | "CELEBRATING";

const STATE_LABEL: Record<MascotMotionState, string> = {
  WAITING: "Aguardando",
  WALKING: "Caminhada",
  RUNNING: "Em andamento",
  SPRINTING: "Tiro",
  RECOVERY: "Recuperação",
  PAUSED: "Pausado",
  FINISHED: "Finalizado",
  CELEBRATING: "Concluído",
};

interface RunningMascotCanvasProps {
  state: MascotMotionState;
  clockText: string;
  distanceLabel: string;
  paceLabel: string;
  gender: MascotGender;
  onGenderChange: (g: MascotGender) => void;
  batterySaver: boolean;
  reducedMotion: boolean;
}

/**
 * Tela 02 — Cartão protagonista do Mascote (V2_03_Mascote).
 * - Círculo verde-oliva feito em CSS atrás do personagem transparente.
 * - Sem animação falsa baseada em velocidade não medida.
 * - Cronômetro grande com números tabulares; distância e pace exibem "—" quando não medidos.
 */
export function RunningMascotCanvas({
  state,
  clockText,
  distanceLabel,
  paceLabel,
  gender,
  onGenderChange,
  batterySaver,
  reducedMotion,
}: RunningMascotCanvasProps) {
  const isPausedOrIdle =
    state === "PAUSED" || state === "WAITING" || state === "FINISHED";
  const pose = isPausedOrIdle ? "pausado" : "correndo";
  const allowSubtleMotion = !isPausedOrIdle && !batterySaver && !reducedMotion;

  return (
    <section
      aria-label="Execução com mascote"
      className="rounded-[24px] bg-[#20281D] px-5 pb-5 pt-4"
    >
      {/* Linha superior: Estado + Seletor M / F */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[#A6AFA8]">
          {STATE_LABEL[state]}
        </span>

        <div
          role="group"
          aria-label="Selecionar mascote"
          className="flex items-center gap-1 text-[13px] font-semibold"
        >
          <button
            type="button"
            onClick={() => onGenderChange("male")}
            aria-pressed={gender === "male"}
            aria-label="Mascote masculino"
            className={`inline-flex min-h-[44px] min-w-[36px] items-center justify-center rounded-full px-1 transition-colors ${
              gender === "male" ? "text-[#D0ED83]" : "text-[#A6AFA8]"
            }`}
          >
            M
          </button>
          <span className="text-[#A6AFA8]/60" aria-hidden="true">
            /
          </span>
          <button
            type="button"
            onClick={() => onGenderChange("female")}
            aria-pressed={gender === "female"}
            aria-label="Mascote feminino"
            className={`inline-flex min-h-[44px] min-w-[36px] items-center justify-center rounded-full px-1 transition-colors ${
              gender === "female" ? "text-[#D0ED83]" : "text-[#A6AFA8]"
            }`}
          >
            F
          </button>
        </div>
      </div>

      {/* Palco do mascote com círculo CSS */}
      <div className="relative mx-auto -mt-1 flex h-[232px] w-[232px] items-end justify-center min-[375px]:h-[252px] min-[375px]:w-[252px]">
        <div
          aria-hidden="true"
          className={`absolute left-1/2 top-1/2 h-[190px] w-[190px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#364430]/80 min-[375px]:h-[206px] min-[375px]:w-[206px] ${
            allowSubtleMotion ? "transition-transform duration-700" : ""
          }`}
        />
        <div
          className={`relative z-10 h-full w-full ${
            allowSubtleMotion ? "transition-opacity duration-300" : ""
          }`}
        >
          <RunningMascotImage
            gender={gender}
            pose={pose}
            priority
            sizes="(max-width: 375px) 232px, 252px"
            alt={`Mascote oficial ApexFit (${gender === "female" ? "feminino" : "masculino"}) — ${STATE_LABEL[state]}`}
            className="h-full w-full object-contain object-bottom"
          />
        </div>
      </div>

      {/* Cronômetro principal */}
      <p
        aria-live="off"
        className="mt-1 text-center text-[44px] font-bold leading-none tracking-tight tabular-nums text-[#F4F5F1] min-[360px]:text-[48px]"
      >
        {clockText}
      </p>

      {/* Distância e Pace honestos */}
      <p className="mt-3 text-center text-[13px] tabular-nums text-[#A6AFA8]">
        Distância <strong className="font-semibold text-[#F4F5F1]">{distanceLabel}</strong>
        <span className="mx-3 text-white/15" aria-hidden="true">
          ·
        </span>
        Pace <strong className="font-semibold text-[#F4F5F1]">{paceLabel}</strong>
      </p>
    </section>
  );
}
