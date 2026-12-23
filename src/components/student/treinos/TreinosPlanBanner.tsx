"use client";

import { Target } from "lucide-react";
import { TreinosResponsiveImage } from "@/components/student/treinos/TreinosResponsiveImage";

interface TreinosPlanBannerProps {
  name: string;
  isActive: boolean;
  trainerName: string;
  version: number;
  goal: string | null;
}

export function TreinosPlanBanner({
  name,
  isActive,
  trainerName,
  version,
  goal,
}: TreinosPlanBannerProps) {
  const trimmedGoal = goal?.trim() || null;

  return (
    <section aria-label="Resumo da ficha atual" className="relative">
      <div className="relative overflow-hidden rounded-[20px] border border-white/[0.09] bg-[#171918]">
        <TreinosResponsiveImage
          kind="fundo"
          name="academia"
          eager
          sizes="(max-width: 767px) 100vw, 880px"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 12% 10%, rgba(203,239,109,0.09), transparent 50%), linear-gradient(95deg, rgba(16,19,16,0.94) 0%, rgba(19,23,18,0.82) 56%, rgba(14,17,15,0.52) 100%)",
          }}
        />

        <div className="relative z-10 w-full px-5 py-5 sm:px-6 sm:py-6">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[23px] font-extrabold leading-[1.12] tracking-tight text-[#F5F5F5] min-[375px]:text-[26px] sm:text-[28px]">
              Sua ficha, seu ritmo.
            </p>
            {isActive && (
              <span className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#CBEF6D] px-2.5 py-0.5 text-[11px] font-bold text-[#0B0D0C]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[#3A520B]"
                />
                Ativa
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4">
            <h2 className="break-words text-[15px] font-bold leading-snug text-[#F5F5F5] min-[375px]:text-[16px]">
              {name}
            </h2>
            <p className="text-xs text-[#B4B4BC]">
              Personal {trainerName}{" "}
              <span className="whitespace-nowrap">· Versão {version}</span>
            </p>
          </div>

          {trimmedGoal && (
            <p className="mt-3.5 flex items-start gap-2 border-t border-white/[0.08] pt-3 text-xs leading-relaxed text-[#D4D4D8]">
              <Target
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-[#CBEF6D]"
              />
              <span className="break-words">
                <strong className="font-semibold text-[#F5F5F5]">Objetivo:</strong>{" "}
                {trimmedGoal}
              </span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
