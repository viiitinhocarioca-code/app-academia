"use client";

import { useState } from "react";
import { ArrowLeft, Loader2, Play } from "lucide-react";
import {
  calculateTotalPrescribedSets,
  resolveDetailHeroBackdrop,
  type WorkoutDetailDay,
} from "@/components/student/treinos/detalhes-catalog";

interface DetalhesHeroHeaderProps {
  day: WorkoutDetailDay;
  starting: boolean;
  onBack: () => void;
  onStartOrResume: () => void;
}

export function DetalhesHeroHeader({
  day,
  starting,
  onBack,
  onStartOrResume,
}: DetalhesHeroHeaderProps) {
  const [erroredSources, setErroredSources] = useState<string[]>([]);

  const heroAsset = resolveDetailHeroBackdrop(day);
  const primaryKey = `${heroAsset.basePath}/${heroAsset.name}`;
  const fallbackKey = "/treinos-assets/fundos/academia";
  const activeKey = erroredSources.includes(primaryKey) ? fallbackKey : primaryKey;
  const showBackdrop = !erroredSources.includes(activeKey);

  const totalSets = calculateTotalPrescribedSets(day.exercises);
  const exCount = day.exercises.length;
  const exLabel = exCount === 1 ? "exercício" : "exercícios";
  const setsLabel = totalSets === 1 ? "série" : "séries";
  const isResuming = Boolean(day.activeSessionId);
  const trimmedNotes = day.notes?.trim() || null;

  const srcSet = [640, 960, 1440]
    .map((w) => `${activeKey}-${w}.webp ${w}w`)
    .join(", ");

  return (
    <section className="relative -mx-4 -mt-4 overflow-hidden border-b border-white/[0.08] bg-[#111312] px-4 pb-5 pt-4 sm:px-5 sm:pb-6 sm:pt-5">
      {showBackdrop && (
        <picture className="contents">
          <source
            type="image/webp"
            srcSet={srcSet}
            sizes="(max-width: 767px) 100vw, 820px"
          />
          <img
            src={`${activeKey}-960.webp`}
            srcSet={srcSet}
            sizes="(max-width: 767px) 100vw, 820px"
            alt=""
            loading="eager"
            decoding="async"
            onError={() => {
              setErroredSources((prev) =>
                prev.includes(activeKey) ? prev : [...prev, activeKey],
              );
            }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-85"
          />
        </picture>
      )}

      {/* Gradientes apenas para legibilidade do texto sobre a foto */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(95deg, rgba(11,13,12,0.96) 0%, rgba(11,13,12,0.88) 40%, rgba(11,13,12,0.42) 72%, rgba(11,13,12,0.22) 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(11,13,12,0.18) 0%, rgba(11,13,12,0.34) 55%, rgba(11,13,12,0.96) 100%)",
        }}
      />

      <div className="relative z-10">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#161918]/85 text-[#F5F5F5] backdrop-blur-sm transition-colors hover:border-white/30 hover:bg-[#222523]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="mt-3 max-w-[78%] sm:max-w-[70%]">
          <h1 className="break-words text-[28px] font-black leading-[1.08] tracking-tight text-[#F5F5F5] sm:text-[32px]">
            {day.label}
          </h1>
          <p className="mt-1 break-words text-[16px] font-bold leading-snug text-[#F5F5F5] sm:text-[17px]">
            {day.name}
          </p>
          <p className="mt-1 break-words text-xs text-[#B4B4BC]">
            {day.planName}{" "}
            <span className="whitespace-nowrap">· v{day.planVersion}</span>
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
          <span className="inline-flex items-center rounded-full border border-[#CBEF6D]/50 bg-[#1B2115]/90 px-3 py-1 font-bold tabular-nums text-[#CBEF6D]">
            {exCount} {exLabel} · {totalSets} {setsLabel}
          </span>
          <span
            aria-hidden="true"
            className="hidden h-3.5 w-px bg-white/15 min-[360px]:inline-block"
          />
          <span className="text-[#C4C4CC]">
            Personal:{" "}
            <strong className="font-semibold text-[#F5F5F5]">
              {day.trainerName}
            </strong>
          </span>
        </div>

        {trimmedNotes && (
          <div className="mt-3.5 rounded-[14px] border border-white/[0.08] bg-[#1A1C1B]/92 px-3.5 py-2.5 text-xs leading-relaxed text-[#E4E4E7] backdrop-blur-sm">
            <p className="break-words">{trimmedNotes}</p>
          </div>
        )}

        <button
          type="button"
          disabled={starting}
          onClick={onStartOrResume}
          className="mt-4 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#CBEF6D] px-5 text-[15px] font-extrabold text-[#0B0D0C] transition-all hover:bg-[#d7f587] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {starting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          )}
          <span>{isResuming ? "Retomar treino" : "Iniciar treino"}</span>
        </button>
      </div>
    </section>
  );
}
