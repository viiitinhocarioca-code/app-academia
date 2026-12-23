"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { StudentHomePayload } from "./types";

interface NextWorkoutCardProps {
  suggestedDay: StudentHomePayload["suggestedDay"];
}

export function NextWorkoutCard({ suggestedDay }: NextWorkoutCardProps) {
  if (!suggestedDay) return null;

  return (
    <section aria-label="Próximo treino">
      <div className="relative min-h-[116px] overflow-hidden rounded-[16px] border border-[#2D302D] bg-[#181A19]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 flex justify-end overflow-hidden"
        >
          <Image
            src="/home-assets/next-dumbbells-v2.jpg"
            alt=""
            width={820}
            height={379}
            className="h-full w-auto max-w-none select-none"
            style={{
              maskImage:
                "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.12) 16%, rgba(0,0,0,0.7) 36%, black 58%, black 100%)",
              WebkitMaskImage:
                "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.12) 16%, rgba(0,0,0,0.7) 36%, black 58%, black 100%)",
            }}
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#181A19] via-[#181A19]/80 via-44% to-transparent"
        />

        <div className="relative z-10 max-w-[60%] px-4 py-4">
          <p className="text-xs font-medium text-[#A1A1AA]">Próximo treino</p>
          <h2 className="mt-0.5 truncate text-[17px] font-bold tracking-tight text-[#F5F5F5] sm:text-lg">
            {suggestedDay.label} · {suggestedDay.name}
          </h2>

          <Link
            href={`/app/treinos/${suggestedDay.id}`}
            className="mt-3 inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[#CBEA77] px-3.5 text-xs font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189]"
          >
            Ver treino
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
