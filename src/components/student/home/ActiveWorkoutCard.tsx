"use client";

import Image from "next/image";
import Link from "next/link";
import { Dumbbell, Loader2, Play } from "lucide-react";
import type { StudentHomePayload } from "./types";

interface ActiveWorkoutCardProps {
  inProgressSession: StudentHomePayload["inProgressSession"];
  suggestedDay: StudentHomePayload["suggestedDay"];
  activePlan: StudentHomePayload["activePlan"];
  trainerName: string;
  starting: boolean;
  onStartSuggested: (dayId: string) => void;
}

export function ActiveWorkoutCard({
  inProgressSession,
  suggestedDay,
  activePlan,
  trainerName,
  starting,
  onStartSuggested,
}: ActiveWorkoutCardProps) {
  if (inProgressSession) {
    const matchedDay = activePlan?.days.find(
      (day) =>
        inProgressSession.dayLabel.toLowerCase().includes(day.label.toLowerCase()) ||
        day.label.toLowerCase() === inProgressSession.dayLabel.toLowerCase()
    );
    const shortLabel = matchedDay?.label ?? inProgressSession.dayLabel;
    const mainTitle = matchedDay?.name ?? inProgressSession.dayLabel;
    const statusText =
      inProgressSession.status === "PAUSED"
        ? `${shortLabel} pausado`
        : `${shortLabel} em andamento`;
    const totalSets = Math.max(1, inProgressSession.prescribedSets);
    const progressPct = Math.min(
      100,
      Math.max(0, Math.round((inProgressSession.completedSets / totalSets) * 100))
    );

    return (
      <section aria-label="Treino em andamento">
        <div className="overflow-hidden rounded-[20px] border border-[#2D302D] bg-[#181A19]">
          <div className="relative min-h-[162px] overflow-hidden px-4 pb-4 pt-4 sm:px-5 sm:pb-4 sm:pt-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 flex justify-end overflow-hidden"
            >
              <Image
                src="/home-assets/active-cable-v3.jpg"
                alt=""
                width={540}
                height={391}
                priority
                loading="eager"
                className="h-full w-auto max-w-none select-none"
                style={{
                  maskImage:
                    "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.4) 12%, black 26%, black 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.4) 12%, black 26%, black 100%)",
                }}
              />
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#181A19] via-[#181A19]/95 via-44% to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-[#181A19] via-[#181A19]/50 to-transparent"
            />

            <div className="relative z-10 max-w-[52%] sm:max-w-[50%]">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#CBEA77]" />
                <span className="truncate text-xs font-semibold text-[#CBEA77]">
                  {statusText}
                </span>
              </div>

              <h2 className="mt-2.5 text-[21px] font-bold leading-[1.16] tracking-tight text-[#F5F5F5] sm:text-2xl">
                {mainTitle}
              </h2>

              <p className="mt-3 text-xs font-medium tabular-nums text-[#D4D4D8]">
                {inProgressSession.completedSets}/{inProgressSession.prescribedSets} séries
              </p>

              <div className="mt-2 h-2 w-full max-w-[180px] overflow-hidden rounded-full bg-[#2A2D2A]">
                <div
                  className="h-full rounded-full bg-[#CBEA77] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="relative z-10 px-4 pb-4 pt-1 sm:px-5 sm:pb-5">
            <Link
              href={`/app/treinos/${inProgressSession.id}/executar`}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEA77] px-5 text-sm font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189] active:scale-[0.99]"
            >
              <Play className="h-4 w-4 fill-current" />
              Retomar treino
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (suggestedDay) {
    return (
      <section aria-label="Treino recomendado">
        <div className="overflow-hidden rounded-[20px] border border-[#2D302D] bg-[#181A19]">
          <div className="relative min-h-[162px] overflow-hidden px-4 pb-4 pt-4 sm:px-5 sm:pb-4 sm:pt-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 flex justify-end overflow-hidden"
            >
              <Image
                src="/home-assets/active-cable-v3.jpg"
                alt=""
                width={540}
                height={391}
                priority
                loading="eager"
                className="h-full w-auto max-w-none select-none"
                style={{
                  maskImage:
                    "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.4) 12%, black 26%, black 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.4) 12%, black 26%, black 100%)",
                }}
              />
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#181A19] via-[#181A19]/95 via-44% to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-[#181A19] via-[#181A19]/50 to-transparent"
            />

            <div className="relative z-10 max-w-[52%] sm:max-w-[50%]">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#CBEA77]" />
                <span className="truncate text-xs font-semibold text-[#CBEA77]">
                  Treino recomendado · {suggestedDay.label}
                </span>
              </div>

              <h2 className="mt-2.5 text-[21px] font-bold leading-[1.16] tracking-tight text-[#F5F5F5] sm:text-2xl">
                {suggestedDay.name}
              </h2>

              <p className="mt-2.5 text-xs font-medium text-[#D4D4D8]">
                {suggestedDay.exerciseCount} exercícios · {suggestedDay.planName}
                {activePlan ? ` (v${activePlan.version})` : ""}
              </p>
            </div>
          </div>

          <div className="relative z-10 px-4 pb-4 pt-1 sm:px-5 sm:pb-5">
            <button
              type="button"
              disabled={starting}
              onClick={() => onStartSuggested(suggestedDay.id)}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEA77] px-5 text-sm font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189] active:scale-[0.99] disabled:opacity-70"
            >
              {starting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              {starting ? "Iniciando treino..." : "Iniciar treino"}
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Status da ficha">
      <div className="rounded-[20px] border border-[#2D302D] bg-[#181A19] p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#222422] text-[#A1A1AA]">
            <Dumbbell className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Nenhuma ficha publicada ainda
            </h2>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Seu treinador ({trainerName}) ainda não publicou uma ficha ativa para você.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
