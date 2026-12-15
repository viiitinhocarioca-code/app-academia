"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bell, Minus, Pause, Play, Plus, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import type { RestTimerState } from "@/modules/execution/contracts";
import { computeRemainingRestSeconds } from "@/modules/execution/engine";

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

export function RestTimer({
  rest,
  nextLabel,
  onAdjust,
  onTogglePause,
  onSkip,
  onElapsed,
}: {
  rest: RestTimerState;
  nextLabel?: string;
  onAdjust: (deltaSeconds: number) => void;
  onTogglePause: () => void;
  onSkip: () => void;
  onElapsed: () => void;
}) {
  const [remaining, setRemaining] = useState<number>(() =>
    computeRemainingRestSeconds(rest),
  );
  const completedFiredRef = useRef(false);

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
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const total = Math.max(1, rest.durationSeconds);
  const progress = Math.min(1, Math.max(0, displayedRemaining / total));
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div className="flex flex-col items-center rounded-[24px] border border-white/[0.08] bg-[#171717] px-5 py-6 text-center">
      <div className="flex items-center gap-2 text-sm font-medium text-[#A1A1AA]">
        <Bell className="h-4 w-4 text-[#CDFA48]" />
        <span>Descanso entre séries</span>
      </div>

      <div className="relative my-5 flex h-48 w-48 items-center justify-center">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 200 200">
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke="#242424"
            strokeWidth="12"
          />
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke="#CDFA48"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-[stroke-dashoffset] duration-200 ease-linear"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            data-testid="rest-timer-display"
            className="tabular-nums text-4xl font-bold tracking-tight text-[#F5F5F5]"
          >
            {minutes}:{seconds}
          </span>
          <span className="mt-1 text-xs text-[#A1A1AA]">
            {displayedRemaining === 0
              ? "Pronto para a próxima"
              : isPaused
                ? "Descanso pausado"
                : "Recuperando"}
          </span>
        </div>
      </div>

      {nextLabel && (
        <div className="mb-5 w-full rounded-[14px] bg-[#242424] px-4 py-3 text-left">
          <p className="text-xs text-[#A1A1AA]">Próxima etapa</p>
          <p className="mt-0.5 text-sm font-semibold text-[#F5F5F5]">{nextLabel}</p>
        </div>
      )}

      <div className="grid w-full grid-cols-3 gap-2.5">
        <Button
          variant="secondary"
          onClick={() => onAdjust(-15)}
          aria-label="Remover 15 segundos"
        >
          <Minus className="h-4 w-4" />
          15s
        </Button>
        <Button
          variant="secondary"
          onClick={onTogglePause}
          aria-label={isPaused ? "Retomar cronômetro" : "Pausar cronômetro"}
        >
          {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          {isPaused ? "Retomar" : "Pausar"}
        </Button>
        <Button
          variant="secondary"
          onClick={() => onAdjust(15)}
          aria-label="Adicionar 15 segundos"
        >
          <Plus className="h-4 w-4" />
          15s
        </Button>
      </div>

      <Button
        variant="primary"
        size="lg"
        fullWidth
        className="mt-3"
        onClick={onSkip}
      >
        <SkipForward className="h-4 w-4" />
        Pular descanso
      </Button>

      <p className="mt-3 text-[11px] leading-relaxed text-[#A1A1AA]">
        Calculado por horário real. Ao bloquear a tela, alguns sistemas iOS/Android restringem alertas sonoros em segundo plano; ao reabrir o app, o tempo restante é sincronizado automaticamente.
      </p>
    </div>
  );
}
