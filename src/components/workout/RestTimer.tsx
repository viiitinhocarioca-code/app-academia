"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronUp,
  Minus,
  Pause,
  Play,
  Plus,
  SkipForward,
  X,
} from "lucide-react";
import {
  formatInstructionStep,
  resolveExerciseCover,
} from "@/components/student/treinos/detalhes-catalog";
import type { RestTimerState } from "@/modules/execution/contracts";
import { computeRemainingRestSeconds } from "@/modules/execution/engine";

const REST_PRESETS = [30, 45, 60, 90, 120, 180] as const;

function triggerCompletionAlert() {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate([150, 80, 150]);
    } catch {
      // Alguns navegadores bloqueiam vibração sem gesto prévio
    }
  }

  if (typeof window !== "undefined") {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch {
      // Áudio pode ser bloqueado por política de reprodução automática (iOS/Safari)
    }
  }
}

export function formatShortRestDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s >= 60) {
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return rem === 0 ? `${mins}:00` : `${mins}:${String(rem).padStart(2, "0")}`;
  }
  return `${s}s`;
}

export function RestTimer({
  rest,
  nextLabel,
  fullscreen = true,
  exerciseId,
  exerciseName,
  muscleGroup,
  equipment,
  mediaUrl,
  instructions = [],
  nextSetLabel,
  prescribedRestSeconds,
  onAdjust,
  onTogglePause,
  onSkip,
  onElapsed,
  onMinimize,
  onSelectManualDefault,
}: {
  rest: RestTimerState;
  nextLabel?: string;
  fullscreen?: boolean;
  exerciseId?: string | null;
  exerciseName?: string;
  muscleGroup?: string;
  equipment?: string;
  mediaUrl?: string | null;
  instructions?: string[];
  nextSetLabel?: string;
  prescribedRestSeconds?: number;
  onAdjust: (deltaSeconds: number) => void;
  onTogglePause: () => void;
  onSkip: () => void;
  onElapsed: () => void;
  onMinimize?: () => void;
  onSelectManualDefault?: (seconds: number | null) => void;
}) {
  const [remaining, setRemaining] = useState<number>(() =>
    computeRemainingRestSeconds(rest),
  );
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [showInstructionsSheet, setShowInstructionsSheet] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const completedFiredRef = useRef(false);
  const touchStartYRef = useRef<number | null>(null);

  const isPaused = rest.pausedRemainingSeconds !== null;

  useEffect(() => {
    completedFiredRef.current = false;

    const syncFromClock = () => {
      const nextRemaining = computeRemainingRestSeconds(rest, Date.now());
      setRemaining(nextRemaining);
      if (nextRemaining <= 0 && !isPaused && !completedFiredRef.current) {
        completedFiredRef.current = true;
        triggerCompletionAlert();
        onElapsed();
      }
    };

    syncFromClock();
    const interval = window.setInterval(syncFromClock, 250);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        syncFromClock();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", syncFromClock);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", syncFromClock);
    };
  }, [rest, isPaused, onElapsed]);

  const displayedRemaining = isPaused
    ? Math.max(0, Math.ceil(rest.pausedRemainingSeconds ?? 0))
    : remaining;

  const minutes = String(Math.floor(displayedRemaining / 60)).padStart(2, "0");
  const seconds = String(displayedRemaining % 60).padStart(2, "0");
  const total = Math.max(1, rest.durationSeconds);
  const progressPct = Math.min(100, Math.max(0, (displayedRemaining / total) * 100));

  const titleText = (exerciseName || rest.exerciseName || "Descanso").trim();
  const coverSlug = resolveExerciseCover({
    exerciseId: exerciseId ?? "",
    name: titleText,
    equipment: equipment ?? "",
  });

  const bgImageSrc =
    coverSlug && !coverFailed
      ? `/detalhes-treino-assets/capas/${coverSlug}-960.webp`
      : mediaUrl && !coverFailed
        ? mediaUrl
        : null;

  const originLabel = isPaused
    ? "Descanso pausado"
    : rest.isManualDuration
      ? `Tempo manual · ${formatShortRestDuration(rest.durationSeconds)}`
      : prescribedRestSeconds !== undefined
        ? `Prescrito pelo personal · ${formatShortRestDuration(prescribedRestSeconds)}`
        : `Descanso · ${formatShortRestDuration(rest.durationSeconds)}`;

  function handleApplyPreset(targetSeconds: number, saveAsManual: boolean) {
    const delta = targetSeconds - displayedRemaining;
    if (delta !== 0) {
      onAdjust(delta);
    }
    if (saveAsManual && onSelectManualDefault) {
      onSelectManualDefault(targetSeconds);
    }
    setShowTimePicker(false);
  }

  function handleUsePrescribed() {
    if (prescribedRestSeconds === undefined) return;
    if (onSelectManualDefault) onSelectManualDefault(null);
    const delta = prescribedRestSeconds - displayedRemaining;
    if (delta !== 0) onAdjust(delta);
    setShowTimePicker(false);
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    if (touchStartYRef.current - endY > 40) {
      setShowInstructionsSheet(true);
    }
    touchStartYRef.current = null;
  };

  const wrapperClass = fullscreen
    ? "fixed inset-0 z-50 mx-auto flex h-dvh w-full max-w-[520px] flex-col overflow-hidden bg-[#0D0F0F] text-[#F5F5F5]"
    : "relative flex min-h-[540px] w-full flex-col overflow-hidden rounded-[24px] border border-[#2D302D] bg-[#0D0F0F] text-[#F5F5F5]";

  return (
    <div
      className={wrapperClass}
      role="dialog"
      aria-modal={fullscreen}
      aria-label={`Descanso — ${titleText}`}
    >
      {/* Foto do exercício ao fundo com vinheta escura para leitura perfeita */}
      {bgImageSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={bgImageSrc}
          alt={titleText}
          onError={() => setCoverFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-center"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#141715]"
        />
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0D0F0F]/85 via-[#0D0F0F]/35 to-[#0D0F0F]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-[#0D0F0F] via-[#0D0F0F]/85 to-transparent"
      />

      {/* Topo: voltar + nome do exercício centralizado */}
      <div className="safe-top relative z-10 flex items-center justify-between gap-3 px-4 pb-2 pt-4">
        {onMinimize ? (
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimizar cronômetro e voltar à série"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/65"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        ) : (
          <span className="h-11 w-11 shrink-0" aria-hidden="true" />
        )}

        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-sm font-black uppercase tracking-[0.06em] text-white">
            {titleText}
          </p>
          <p className="mt-0.5 truncate text-[11px] font-medium text-white/75">
            {nextLabel || (nextSetLabel ? `Próxima: ${nextSetLabel}` : "Descanso entre séries")}
          </p>
        </div>

        <span className="h-11 w-11 shrink-0" aria-hidden="true" />
      </div>

      {/* Área central livre para destacar a imagem do exercício */}
      <div className="relative z-10 flex-1" />

      {/* Bloco inferior: relógio gigante + 3 controles (TEMPO | PAUSE/PLAY | PULAR) */}
      <div className="relative z-10 space-y-5 px-5 pb-4">
        <div className="text-center">
          <span
            data-testid="rest-timer-display"
            className="block text-[72px] font-black leading-none tracking-[-0.03em] tabular-nums text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]"
          >
            {minutes}:{seconds}
          </span>
          <p className="mt-2 text-xs font-medium text-white/75">{originLabel}</p>
          <div className="mx-auto mt-3 h-1 w-44 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[#CBEA77] transition-[width] duration-200 ease-linear"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Seletor rápido de tempo (abre ao tocar na pílula esquerda TEMPO) */}
        {showTimePicker && (
          <div className="space-y-3 rounded-[20px] border border-white/15 bg-[#141715]/95 p-3.5 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#F5F5F5]">Ajustar tempo de descanso</p>
              <button
                type="button"
                onClick={() => setShowTimePicker(false)}
                aria-label="Fechar ajuste de tempo"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onAdjust(-15)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-white/15 bg-[#222422] text-xs font-bold text-white"
              >
                <Minus className="h-3.5 w-3.5" />
                15s agora
              </button>
              <button
                type="button"
                onClick={() => onAdjust(15)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-white/15 bg-[#222422] text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                15s agora
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {REST_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleApplyPreset(preset, true)}
                  className={`min-h-[38px] rounded-full border text-xs font-bold tabular-nums transition-colors ${
                    rest.durationSeconds === preset
                      ? "border-[#CBEA77] bg-[#CBEA77]/20 text-[#CBEA77]"
                      : "border-white/12 bg-[#1D201E] text-white/85 hover:border-[#CBEA77]/50"
                  }`}
                >
                  {formatShortRestDuration(preset)}
                </button>
              ))}
            </div>

            {prescribedRestSeconds !== undefined && (
              <button
                type="button"
                onClick={handleUsePrescribed}
                className="min-h-[36px] w-full rounded-full border border-white/12 text-[11px] font-medium text-[#A1A1AA] hover:text-white"
              >
                Usar tempo do personal ({formatShortRestDuration(prescribedRestSeconds)})
              </button>
            )}
          </div>
        )}

        {/* Linha principal de 3 botões idêntica à referência */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <button
            type="button"
            onClick={() => setShowTimePicker((v) => !v)}
            aria-label="Ajustar tempo de descanso"
            className="flex min-h-[68px] flex-col items-center justify-center rounded-full border border-white/12 bg-black/55 px-3 backdrop-blur-md transition-colors hover:bg-black/75"
          >
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-white/65">
              Tempo
            </span>
            <span className="mt-0.5 text-sm font-black uppercase tabular-nums text-white">
              {formatShortRestDuration(rest.durationSeconds)}
            </span>
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            aria-label={isPaused ? "Retomar cronômetro" : "Pausar cronômetro"}
            className="flex h-[74px] w-[74px] items-center justify-center rounded-full bg-[#CBEA77] text-[#0D0F0F] shadow-[0_10px_28px_rgba(203,234,119,0.28)] transition-transform active:scale-95"
          >
            {isPaused ? (
              <Play className="ml-0.5 h-8 w-8 fill-current" />
            ) : (
              <Pause className="h-8 w-8 fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={onSkip}
            aria-label="Pular descanso"
            className="flex min-h-[68px] flex-col items-center justify-center rounded-full border border-white/12 bg-black/55 px-3 backdrop-blur-md transition-colors hover:bg-black/75"
          >
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-white/65">
              Pular
              <SkipForward className="h-3 w-3" />
            </span>
            <span className="mt-0.5 max-w-full truncate text-xs font-black uppercase text-white">
              {nextSetLabel || "Próxima"}
            </span>
          </button>
        </div>
      </div>

      {/* Barra inferior: arraste ou toque para instruções */}
      <button
        type="button"
        onClick={() => setShowInstructionsSheet(true)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="safe-bottom relative z-10 flex w-full flex-col items-center justify-center gap-1 border-t border-white/10 bg-[#141615]/95 px-4 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3 text-center backdrop-blur-md transition-colors hover:bg-[#1A1D1B]"
      >
        <ChevronUp className="h-4 w-4 text-white/75" />
        <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/80">
          Toque ou arraste para instruções
        </span>
      </button>

      {/* Sheet de instruções mantendo o cronômetro visível no topo */}
      {showInstructionsSheet && (
        <div
          className="absolute inset-0 z-20 flex flex-col justify-end bg-black/65"
          onClick={() => setShowInstructionsSheet(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[78%] overflow-y-auto rounded-t-[26px] border-t border-[#2D302D] bg-[#141615] p-5 pb-[calc(24px+env(safe-area-inset-bottom))]"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#CBEA77]">
                  Descansando · <span className="tabular-nums">{minutes}:{seconds}</span>
                </p>
                <h3 className="mt-0.5 truncate text-lg font-extrabold text-[#F5F5F5]">
                  {titleText}
                </h3>
                {(muscleGroup || equipment) && (
                  <p className="text-xs text-[#A1A1AA]">
                    {[muscleGroup, equipment].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowInstructionsSheet(false)}
                aria-label="Fechar instruções"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#1F2220] text-[#F5F5F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {instructions.length > 0 ? (
              <ol className="space-y-2.5 text-sm leading-relaxed text-[#E4E4E7]">
                {instructions.map((step, idx) => {
                  const parsed = formatInstructionStep(step);
                  return (
                    <li
                      key={idx}
                      className="flex gap-3 rounded-[14px] border border-[#2D302D] bg-[#181A19] p-3"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#CBEA77]/15 text-xs font-bold tabular-nums text-[#CBEA77]">
                        {idx + 1}
                      </span>
                      <span>
                        {parsed.label && (
                          <strong className="mr-1 font-bold text-[#F5F5F5]">
                            {parsed.label}:
                          </strong>
                        )}
                        {parsed.body}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="rounded-[14px] border border-[#2D302D] bg-[#181A19] p-4 text-xs text-[#A1A1AA]">
                Siga as orientações do seu treinador, mantenha postura controlada e respire de forma cadenciada durante a execução.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowInstructionsSheet(false)}
              className="mt-4 min-h-[46px] w-full rounded-full bg-[#CBEA77] text-sm font-bold text-[#0D0F0F]"
            >
              Voltar ao relógio
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
