"use client";

import Link from "next/link";
import { Award, ChevronRight } from "lucide-react";
import type { StudentHomePayload } from "./types";

interface AchievementStripProps {
  gamificationSummary?: StudentHomePayload["gamificationSummary"];
}

export function AchievementStrip({ gamificationSummary }: AchievementStripProps) {
  if (!gamificationSummary) return null;

  const progressPct = Math.min(
    100,
    Math.max(0, gamificationSummary.levelProgressPercent)
  );

  return (
    <Link
      href="/app/conquistas"
      className="flex items-center gap-3 rounded-[16px] border border-[#2D302D] bg-[#181A19] px-3.5 py-3 transition-colors hover:bg-[#222422]"
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#CBEA77]/12 text-[#CBEA77]">
        <Award className="h-5 w-5" strokeWidth={1.9} />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold text-[#F5F5F5]">
            Nível {gamificationSummary.level}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-[#A1A1AA]">
            {gamificationSummary.unlockedCount}/{gamificationSummary.totalCount} medalhas
          </span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[#2A2D2A]">
          <div
            className="h-full rounded-full bg-[#CBEA77] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[11px] text-[#A1A1AA]">
            Última conquista:{" "}
            {gamificationSummary.latestAchievement?.title ?? "Em progresso"}
          </p>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" />
        </div>
      </div>
    </Link>
  );
}
