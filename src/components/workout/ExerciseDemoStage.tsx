"use client";

import React from "react";
import { Play, ShieldCheck, Sparkles } from "lucide-react";
import type { DemoExercise } from "@/data/demo";
import { Badge } from "@/components/ui/primitives";

/**
 * Palco de demonstração biomecânica do exercício.
 * Prioriza a visualização limpa do movimento na execução do treino,
 * preparado para reproduzir as animações WebP/MP4 produzidas na biblioteca visual.
 */
export function ExerciseDemoStage({
  exercise,
  compact = false,
}: {
  exercise: DemoExercise;
  compact?: boolean;
}) {
  const isReady = exercise.mediaStatus === "READY";

  return (
    <div
      className={`relative overflow-hidden rounded-[20px] border border-white/[0.08] bg-[#171717] ${
        compact ? "p-4" : "p-5"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <Badge tone={isReady ? "accent" : "neutral"}>
          {isReady ? (
            <>
              <Play className="h-3 w-3 fill-current" />
              Demonstração em loop
            </>
          ) : (
            <>
              <Sparkles className="h-3 w-3" />
              Aguardando mídia visual
            </>
          )}
        </Badge>
        <span className="text-xs text-[#A1A1AA]">{exercise.equipment}</span>
      </div>

      {/* Palco geométrico / placeholder técnico de demonstração */}
      <div
        className={`mt-3 flex flex-col items-center justify-center rounded-[16px] border border-white/[0.06] bg-[#090909] px-4 text-center ${
          compact ? "h-36" : "h-48 sm:h-56"
        }`}
      >
        <svg
          viewBox="0 0 240 120"
          className="h-24 w-48 text-[#CDFA48]"
          aria-hidden="true"
        >
          {/* Trajetória geométrica do movimento */}
          <rect
            x="24"
            y="84"
            width="192"
            height="8"
            rx="4"
            fill="#242424"
          />
          <line
            x1="60"
            y1="84"
            x2="60"
            y2="34"
            stroke="#3f3f46"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="180"
            y1="84"
            x2="180"
            y2="34"
            stroke="#3f3f46"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="44"
            y1="42"
            x2="196"
            y2="42"
            stroke="#CDFA48"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect x="36" y="28" width="10" height="28" rx="4" fill="#CDFA48" />
          <rect x="194" y="28" width="10" height="28" rx="4" fill="#CDFA48" />
          <circle cx="120" cy="42" r="7" fill="#F5F5F5" />
          <path
            d="M120 56V76M108 64L120 52L132 64"
            stroke="#CDFA48"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
        <p className="mt-2 text-xs font-medium text-[#F5F5F5]">
          {exercise.primaryMuscles.join(" · ")}
        </p>
        <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
          {isReady
            ? "Execução controlada · Postura e amplitude guiadas"
            : "Guia textual ativo enquanto animação 3D é produzida"}
        </p>
      </div>

      {!compact && (
        <div className="mt-3 flex items-start gap-2 rounded-[12px] bg-[#242424] px-3 py-2.5 text-xs text-[#A1A1AA]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
          <p>{exercise.tips}</p>
        </div>
      )}
    </div>
  );
}
