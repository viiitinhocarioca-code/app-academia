"use client";

import React from "react";
import {
  Award,
  CalendarCheck,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Lock,
  Stethoscope,
} from "lucide-react";
import type {
  AchievementCategory,
  AchievementTier,
} from "@/modules/gamification/contracts";

interface AchievementMedalProps {
  tier: AchievementTier;
  category: AchievementCategory;
  shape?: "shield" | "hexagon" | "circle";
  unlocked: boolean;
  size?: "sm" | "md" | "lg";
}

const TIER_STYLES: Record<
  AchievementTier,
  {
    rim: string;
    inner: string;
    glow: string;
    icon: string;
  }
> = {
  BRONZE: {
    rim: "from-[#d99b66] via-[#8f572b] to-[#c7864f]",
    inner: "from-[#3a2518] via-[#211610] to-[#120c09]",
    glow: "shadow-[0_10px_28px_-6px_rgba(217,155,102,0.45)]",
    icon: "text-[#f0be92]",
  },
  SILVER: {
    rim: "from-[#f4f4f5] via-[#71717a] to-[#e4e4e7]",
    inner: "from-[#2e3136] via-[#1b1d20] to-[#101113]",
    glow: "shadow-[0_10px_28px_-6px_rgba(212,212,216,0.4)]",
    icon: "text-[#f4f4f5]",
  },
  GOLD: {
    rim: "from-[#fde68a] via-[#ca8a04] to-[#fef08a]",
    inner: "from-[#382d0b] via-[#211a08] to-[#110e05]",
    glow: "shadow-[0_12px_32px_-6px_rgba(250,204,21,0.5)]",
    icon: "text-[#fde047]",
  },
  LIME: {
    rim: "from-[#e5ff80] via-[#8cb814] to-[#CDFA48]",
    inner: "from-[#25300b] via-[#151c07] to-[#0b0e04]",
    glow: "shadow-[0_12px_34px_-6px_rgba(205,250,72,0.55)]",
    icon: "text-[#CDFA48]",
  },
  SAPPHIRE: {
    rim: "from-[#bae6fd] via-[#0284c7] to-[#38bdf8]",
    inner: "from-[#0c2740] via-[#081929] to-[#050d17]",
    glow: "shadow-[0_12px_32px_-6px_rgba(56,189,248,0.5)]",
    icon: "text-[#7dd3fc]",
  },
};

function renderCategoryIcon(category: AchievementCategory, className: string) {
  switch (category) {
    case "WORKOUT":
      return <Dumbbell className={className} />;
    case "RUNNING":
      return <Footprints className={className} />;
    case "HYDRATION":
      return <Droplets className={className} />;
    case "ROUTINE":
      return <CalendarCheck className={className} />;
    case "CONSISTENCY":
      return <Flame className={className} />;
    case "ASSESSMENT":
      return <Stethoscope className={className} />;
    default:
      return <Award className={className} />;
  }
}

export function AchievementMedal({
  tier,
  category,
  shape = "shield",
  unlocked,
  size = "md",
}: AchievementMedalProps) {
  const palette = TIER_STYLES[tier];
  const dims =
    size === "lg"
      ? "h-24 w-24"
      : size === "sm"
        ? "h-11 w-11"
        : "h-16 w-16";
  const iconDims =
    size === "lg"
      ? "h-10 w-10"
      : size === "sm"
        ? "h-5 w-5"
        : "h-7 w-7";

  const clipClass =
    shape === "hexagon"
      ? "[clip-path:polygon(50%_0%,95%_25%,95%_75%,50%_100%,5%_75%,5%_25%)]"
      : shape === "shield"
        ? "[clip-path:polygon(50%_0%,94%_16%,90%_64%,50%_100%,10%_64%,6%_16%)]"
        : "rounded-full";

  if (!unlocked) {
    return (
      <div
        className={`relative flex items-center justify-center bg-white/10 p-[2px] opacity-60 ${dims} ${clipClass}`}
      >
        <div
          className={`flex h-full w-full items-center justify-center bg-[#18181b] ${clipClass}`}
        >
          <Lock
            className={`${size === "sm" ? "h-4 w-4" : "h-5 w-5"} text-[#71717a]`}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center bg-gradient-to-br p-[2.5px] transition-transform duration-300 motion-safe:hover:scale-105 ${palette.rim} ${palette.glow} ${dims} ${clipClass}`}
    >
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b ${palette.inner} ${clipClass}`}
      >
        {/* Reflexo metálico diagonal */}
        <div className="pointer-events-none absolute -left-3 -top-3 h-10 w-14 -rotate-35 rounded-full bg-white/20 blur-[2px]" />
        {renderCategoryIcon(category, `${iconDims} relative z-10 ${palette.icon}`)}
      </div>
    </div>
  );
}
