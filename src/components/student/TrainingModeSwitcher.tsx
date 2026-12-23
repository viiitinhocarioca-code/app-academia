"use client";

import React from "react";
import Link from "next/link";
import { Dumbbell, Footprints } from "lucide-react";

export function TrainingModeSwitcher({
  active,
  variant = "default",
}: {
  active: "strength" | "running";
  variant?: "default" | "v2";
}) {
  if (variant === "v2") {
    return (
      <div
        role="tablist"
        aria-label="Modalidade de treino"
        className="grid grid-cols-2 rounded-full bg-[#1C231A] p-1"
      >
        <Link
          href="/app/treinos"
          role="tab"
          aria-selected={active === "strength"}
          className={`flex min-h-[44px] items-center justify-center rounded-full px-3 text-[14px] transition-colors ${
            active === "strength"
              ? "bg-[#D0ED83] font-semibold text-[#111510]"
              : "font-medium text-[#A6AFA8] hover:text-[#F4F5F1]"
          }`}
        >
          Musculação
        </Link>
        <Link
          href="/app/corrida"
          role="tab"
          aria-selected={active === "running"}
          className={`flex min-h-[44px] items-center justify-center rounded-full px-3 text-[14px] transition-colors ${
            active === "running"
              ? "bg-[#D0ED83] font-semibold text-[#111510]"
              : "font-medium text-[#A6AFA8] hover:text-[#F4F5F1]"
          }`}
        >
          Corrida
        </Link>
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label="Modalidade de treino"
      className="grid grid-cols-2 gap-1 rounded-full border border-white/[0.09] bg-[#161817] p-1"
    >
      <Link
        href="/app/treinos"
        role="tab"
        aria-selected={active === "strength"}
        className={`flex min-h-[44px] items-center justify-center gap-2 rounded-full px-3 text-sm transition-colors ${
          active === "strength"
            ? "bg-[#CBEF6D] font-bold text-[#0B0D0C] shadow-[0_2px_10px_rgba(203,239,109,0.16)]"
            : "font-medium text-[#D4D4D8] hover:bg-white/[0.05] hover:text-[#F5F5F5]"
        }`}
      >
        <Dumbbell className="h-4 w-4" strokeWidth={active === "strength" ? 2.4 : 1.9} aria-hidden="true" />
        <span>Musculação</span>
      </Link>
      <Link
        href="/app/corrida"
        role="tab"
        aria-selected={active === "running"}
        className={`flex min-h-[44px] items-center justify-center gap-2 rounded-full px-3 text-sm transition-colors ${
          active === "running"
            ? "bg-[#CBEF6D] font-bold text-[#0B0D0C] shadow-[0_2px_10px_rgba(203,239,109,0.16)]"
            : "font-medium text-[#D4D4D8] hover:bg-white/[0.05] hover:text-[#F5F5F5]"
        }`}
      >
        <Footprints className="h-4 w-4" strokeWidth={active === "running" ? 2.4 : 1.9} aria-hidden="true" />
        <span>Corrida</span>
      </Link>
    </div>
  );
}
