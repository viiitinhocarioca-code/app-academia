"use client";

import React from "react";
import { Badge } from "@/components/ui/primitives";

export type MascotMotionState =
  | "WAITING"
  | "RUNNING"
  | "WALKING"
  | "PAUSED"
  | "FINISHED";

const STATE_LABEL: Record<MascotMotionState, string> = {
  WAITING: "Aguardando largada",
  RUNNING: "Em ritmo de corrida",
  WALKING: "Em caminhada / recuperação",
  PAUSED: "Sessão pausada",
  FINISHED: "Treino finalizado",
};

/**
 * Personagem esportivo original (Pantera ApexFit em dark + #CDFA48).
 * A cadência visual reflete exclusivamente o estado da sessão e não simula medições biomecânicas.
 */
export function RunningMascotCanvas({
  state,
  distanceKm,
  clockText,
  paceText,
}: {
  state: MascotMotionState;
  distanceKm: number;
  clockText: string;
  paceText: string;
}) {
  const isMoving = state === "RUNNING" || state === "WALKING";
  const bounceClass =
    state === "RUNNING"
      ? "animate-[bounce_0.85s_ease-in-out_infinite]"
      : state === "WALKING"
        ? "animate-[bounce_1.6s_ease-in-out_infinite]"
        : "";

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#CDFA48]/25 bg-gradient-to-b from-[#12160c] to-[#090909] p-5 text-center">
      <div className="flex w-full items-center justify-between">
        <Badge tone={isMoving ? "accent" : state === "FINISHED" ? "success" : "neutral"}>
          {STATE_LABEL[state]}
        </Badge>
        <span className="text-xs font-semibold tabular-nums text-[#A1A1AA]">
          {paceText}
        </span>
      </div>

      {/* Ilustração vetorial estilizada do mascote pantera com aura verde-limão */}
      <div className="relative my-5 flex h-44 w-44 items-center justify-center">
        <div
          className={`absolute inset-4 rounded-full blur-2xl transition-opacity ${
            isMoving ? "bg-[#CDFA48]/25 opacity-100" : "bg-[#CDFA48]/10 opacity-50"
          }`}
        />
        <svg
          viewBox="0 0 180 180"
          className={`relative h-40 w-40 ${bounceClass}`}
          role="img"
          aria-label={`Mascote esportivo no estado ${STATE_LABEL[state]}`}
        >
          {/* Pista circular */}
          <ellipse cx="90" cy="154" rx="64" ry="10" fill="rgba(205,250,72,0.18)" />
          {/* Cauda energética */}
          <path
            d="M42 112 C22 104, 18 82, 34 72"
            fill="none"
            stroke="#CDFA48"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Corpo atlético escuro */}
          <path
            d="M58 98 C68 84, 108 82, 122 96 L114 128 L66 128 Z"
            fill="#18181b"
            stroke="#CDFA48"
            strokeWidth="2.5"
          />
          {/* Faixas verde-limão esportivas */}
          <path
            d="M72 95 L108 95"
            stroke="#CDFA48"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Pernas */}
          <path
            d={
              state === "RUNNING"
                ? "M72 126 L54 148 M110 126 L132 146"
                : state === "WALKING"
                  ? "M76 126 L66 148 M104 126 L116 148"
                  : "M76 126 L76 148 M104 126 L104 148"
            }
            stroke="#27272a"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d={
              state === "RUNNING"
                ? "M54 148 L62 148 M132 146 L140 146"
                : "M76 148 L84 148 M104 148 L112 148"
            }
            stroke="#CDFA48"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Cabeça de pantera geométrica */}
          <polygon
            points="92,40 124,52 128,78 96,90 74,74"
            fill="#141417"
            stroke="#CDFA48"
            strokeWidth="2.5"
          />
          {/* Orelhas */}
          <polygon points="88,43 78,28 98,38" fill="#141417" stroke="#CDFA48" strokeWidth="2" />
          <polygon points="114,47 118,30 124,50" fill="#141417" stroke="#CDFA48" strokeWidth="2" />
          {/* Olhos luminosos */}
          <polygon points="103,60 115,58 111,64" fill="#CDFA48" />
        </svg>
      </div>

      <div className="grid w-full grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-[#1a1a1a] py-2">
          <p className="text-[11px] text-[#A1A1AA]">Distância</p>
          <p className="text-lg font-bold tabular-nums text-white">
            {distanceKm.toFixed(2)} km
          </p>
        </div>
        <div className="rounded-xl bg-[#1a1a1a] py-2">
          <p className="text-[11px] text-[#A1A1AA]">Tempo ativo</p>
          <p className="text-lg font-bold tabular-nums text-[#CDFA48]">{clockText}</p>
        </div>
      </div>

      <p className="mt-2 text-[10px] text-[#71717A]">
        Modo personagem 2D/SVG estilizado provisório enquanto os ativos 3D animados ficam no roadmap.
      </p>
    </div>
  );
}
