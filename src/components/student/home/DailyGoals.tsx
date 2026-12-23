"use client";

import Link from "next/link";
import { Droplet, Utensils } from "lucide-react";
import { formatMlPt, type StudentHomePayload } from "./types";
import { AchievementStrip } from "./AchievementStrip";

interface DailyGoalsProps {
  routineSummary?: StudentHomePayload["routineSummary"];
  hydrationSummary?: StudentHomePayload["hydrationSummary"];
  nutritionSummary?: StudentHomePayload["nutritionSummary"];
  gamificationSummary?: StudentHomePayload["gamificationSummary"];
  addingWater: boolean;
  onQuickWater250: () => void;
}

export function DailyGoals({
  hydrationSummary,
  nutritionSummary,
  gamificationSummary,
  addingWater,
  onQuickWater250,
}: DailyGoalsProps) {
  const hydroMl = hydrationSummary?.todayTotalMl ?? 0;
  const hydroTarget = hydrationSummary?.dailyTargetMl ?? 2500;
  const hydroPct = Math.min(100, Math.max(0, hydrationSummary?.percent ?? 0));

  const hasMealPlan = Boolean(nutritionSummary?.hasActivePlan && nutritionSummary.totalCount > 0);
  const mealDone = nutritionSummary?.completedCount ?? 0;
  const mealTotal = nutritionSummary?.totalCount ?? 0;
  const mealRemaining = nutritionSummary?.remainingCount ?? Math.max(0, mealTotal - mealDone);
  const mealPct = Math.min(100, Math.max(0, nutritionSummary?.percent ?? 0));

  return (
    <section aria-labelledby="daily-goals-heading" className="space-y-3">
      <h2
        id="daily-goals-heading"
        className="text-[17px] font-bold tracking-tight text-[#F5F5F5]"
      >
        Metas de hoje
      </h2>

      {/* Sempre dois cards equilibrados lado a lado: Água | Refeições */}
      <div className="grid grid-cols-2 gap-3">
        <div className="flex min-w-0 flex-col justify-between rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3 sm:p-3.5">
          <div className="flex items-center justify-between gap-1">
            <Link
              href="/app/hidratacao"
              className="flex shrink-0 items-center gap-1 text-xs font-medium text-[#E4E4E7] hover:text-[#F5F5F5] sm:gap-1.5"
            >
              <Droplet
                className="h-3.5 w-3.5 shrink-0 text-[#D4D4D8] sm:h-4 sm:w-4"
                strokeWidth={1.8}
              />
              <span>Água</span>
            </Link>
            <button
              type="button"
              disabled={addingWater}
              onClick={onQuickWater250}
              aria-label="Adicionar 250 ml de água"
              className="shrink-0 whitespace-nowrap rounded-full bg-[#CBEA77] px-1.5 py-0.5 text-[10px] font-bold leading-tight text-[#0D0F0F] transition-colors hover:bg-[#d6f189] disabled:opacity-60 sm:px-2 sm:text-[11px]"
            >
              {addingWater ? "..." : "+250 ml"}
            </button>
          </div>

          <Link href="/app/hidratacao" className="mt-2.5 block min-w-0">
            <p className="truncate text-[14px] font-bold leading-none tabular-nums text-[#F5F5F5] sm:text-[15px]">
              {formatMlPt(hydroMl)}
              <span className="text-[11px] font-normal text-[#A1A1AA] sm:text-xs">
                /{formatMlPt(hydroTarget)} ml
              </span>
            </p>
          </Link>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#2A2D2A]">
            <div
              className="h-full rounded-full bg-[#CBEA77] transition-all duration-300"
              style={{ width: `${hydroPct}%` }}
            />
          </div>
        </div>

        <Link
          href="/app/alimentacao"
          className="flex min-w-0 flex-col justify-between rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3 transition-colors hover:bg-[#222422] sm:p-3.5"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="flex min-w-0 items-center gap-1 text-xs font-medium text-[#E4E4E7] sm:gap-1.5">
              <Utensils
                className="h-3.5 w-3.5 shrink-0 text-[#D4D4D8] sm:h-4 sm:w-4"
                strokeWidth={1.8}
              />
              <span className="truncate">Refeições</span>
            </span>
            {hasMealPlan && (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-[#222422] px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-[#CBEA77]">
                {mealRemaining > 0 ? `Falta${mealRemaining > 1 ? "m" : ""} ${mealRemaining}` : "OK"}
              </span>
            )}
          </div>

          <div className="mt-2.5 min-w-0">
            {hasMealPlan ? (
              <p className="truncate text-[14px] font-bold leading-none tabular-nums text-[#F5F5F5] sm:text-[15px]">
                {mealDone}
                <span className="text-[11px] font-normal text-[#A1A1AA] sm:text-xs">
                  /{mealTotal} no dia
                </span>
              </p>
            ) : (
              <p className="truncate text-xs font-semibold leading-tight text-[#A1A1AA]">
                Abrir plano
              </p>
            )}
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#2A2D2A]">
            <div
              className="h-full rounded-full bg-[#CBEA77] transition-all duration-300"
              style={{ width: `${hasMealPlan ? mealPct : 0}%` }}
            />
          </div>
        </Link>
      </div>

      <AchievementStrip gamificationSummary={gamificationSummary} />
    </section>
  );
}
