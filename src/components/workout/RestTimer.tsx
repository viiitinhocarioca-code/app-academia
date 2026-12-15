"use client";

import React, { useEffect, useState } from "react";
import { Minus, Pause, Play, Plus, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export function RestTimer({
  initialSeconds = 90,
  nextLabel,
  onSkip,
  onComplete,
}: {
  initialSeconds?: number;
  nextLabel?: string;
  onSkip?: () => void;
  onComplete?: () => void;
}) {
  const [total, setTotal] = useState(initialSeconds);
  const [remaining, setRemaining] = useState(initialSeconds);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || remaining <= 0) return;
    const timer = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          onComplete?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [paused, remaining, onComplete]);

  const adjust = (delta: number) => {
    setRemaining((prev) => {
      const next = Math.max(0, prev + delta);
      if (next > total) setTotal(next);
      return next;
    });
  };

  const minutes = String(Math.floor(remaining / 60)).padStart(2, "0");
  const seconds = String(remaining % 60).padStart(2, "0");
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const progress = total > 0 ? remaining / total : 0;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div className="flex flex-col items-center rounded-[24px] border border-white/[0.08] bg-[#171717] px-5 py-6 text-center">
      <p className="text-sm font-medium text-[#A1A1AA]">Descanso entre séries</p>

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
            className="transition-[stroke-dashoffset] duration-300 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular-nums text-4xl font-bold tracking-tight text-[#F5F5F5]">
            {minutes}:{seconds}
          </span>
          <span className="mt-1 text-xs text-[#A1A1AA]">
            {remaining === 0 ? "Pronto para a próxima" : paused ? "Pausado" : "Recuperando"}
          </span>
        </div>
      </div>

      {nextLabel && (
        <div className="mb-5 w-full rounded-[14px] bg-[#242424] px-4 py-3 text-left">
          <p className="text-xs text-[#A1A1AA]">Próxima série</p>
          <p className="mt-0.5 text-sm font-semibold text-[#F5F5F5]">{nextLabel}</p>
        </div>
      )}

      <div className="grid w-full grid-cols-3 gap-2.5">
        <Button variant="secondary" onClick={() => adjust(-15)} aria-label="Remover 15 segundos">
          <Minus className="h-4 w-4" />
          15s
        </Button>
        <Button
          variant="secondary"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? "Retomar cronômetro" : "Pausar cronômetro"}
        >
          {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          {paused ? "Retomar" : "Pausar"}
        </Button>
        <Button variant="secondary" onClick={() => adjust(15)} aria-label="Adicionar 15 segundos">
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
        {remaining === 0 ? "Ir para próxima série" : "Pular descanso"}
      </Button>
    </div>
  );
}
