"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { resolveEquipmentAsset, type StudentHomePayload } from "./types";

interface WorkoutPlanListProps {
  activePlan: StudentHomePayload["activePlan"];
}

export function WorkoutPlanList({ activePlan }: WorkoutPlanListProps) {
  if (!activePlan || activePlan.days.length === 0) return null;

  return (
    <section aria-labelledby="workout-plan-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="workout-plan-heading"
          className="truncate text-[17px] font-bold tracking-tight text-[#F5F5F5]"
        >
          Minha ficha {activePlan.name}
        </h2>
        <Link
          href="/app/treinos"
          className="shrink-0 text-xs font-medium text-[#CBEA77] hover:underline"
        >
          Ver treinos
        </Link>
      </div>

      <div className="space-y-2.5">
        {activePlan.days.map((day, index) => {
          const equip = resolveEquipmentAsset(day.label, day.name, index);
          return (
            <Link
              key={day.id}
              href={`/app/treinos/${day.id}`}
              className="flex min-h-[62px] items-center gap-3 rounded-[14px] border border-[#2D302D] bg-[#181A19] px-3 py-2 transition-colors hover:bg-[#222422]"
            >
              <div className="flex h-11 w-14 shrink-0 items-center justify-center">
                <Image
                  src={equip.src}
                  alt={equip.alt}
                  width={98}
                  height={54}
                  className="h-11 w-14 object-contain"
                />
              </div>

              <p className="min-w-0 flex-1 truncate text-sm text-[#F5F5F5]">
                <span className="font-bold">{day.label}</span>
                <span className="mx-1.5 text-[#71717A]">·</span>
                <span className="font-medium text-[#E4E4E7]">{day.name}</span>
              </p>

              <ChevronRight className="h-4 w-4 shrink-0 text-[#A1A1AA]" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
