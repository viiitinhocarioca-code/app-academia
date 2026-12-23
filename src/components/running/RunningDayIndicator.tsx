"use client";

import { Moon } from "lucide-react";
import type { CalendarDayVisualStatus } from "@/modules/running/calendar-utils";

interface RunningDayIndicatorProps {
  status: CalendarDayVisualStatus;
  isLocked?: boolean;
  isMissed?: boolean;
  isPartial?: boolean;
}

export function RunningDayIndicator({
  status,
  isLocked = false,
  isMissed = false,
  isPartial = false,
}: RunningDayIndicatorProps) {
  if (status === "COMPLETED") {
    return (
      <span
        aria-label={isPartial ? "Treino parcial" : "Treino realizado"}
        className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border-[1.5px] ${
          isPartial ? "border-amber-400" : "border-[#CBEF6D]"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            isPartial ? "bg-amber-400" : "bg-[#CBEF6D]"
          }`}
        />
      </span>
    );
  }

  if (status === "REST") {
    return (
      <Moon
        className="h-3 w-3 text-[#60A5FA]"
        fill="#60A5FA"
        strokeWidth={1.6}
        aria-label="Descanso programado"
      />
    );
  }

  if (status === "SCHEDULED") {
    if (isMissed) {
      return (
        <span
          aria-label="Treino não registrado"
          className="inline-block h-2 w-2 rounded-full bg-red-400"
        />
      );
    }
    if (isLocked) {
      return (
        <span
          aria-label="Treino bloqueado pela assessoria"
          className="inline-block h-2 w-2 rounded-full border border-[#CBEF6D]/60 bg-[#CBEF6D]/25"
        />
      );
    }
    return (
      <span
        aria-label="Treino programado"
        className="inline-block h-2 w-2 rounded-full bg-[#CBEF6D]"
      />
    );
  }

  return (
    <span
      aria-label="Sem programação"
      className="inline-block h-[2px] w-2 rounded-full bg-white/15"
    />
  );
}
