"use client";

import Link from "next/link";
import { Bell, Dumbbell, Play } from "lucide-react";
import type { RoutineActivityStatus, RoutineWorkoutCardDTO } from "@/modules/routine/service";
import { RoutineResponsiveImage } from "./RoutineResponsiveImage";

function statusLabel(status: RoutineActivityStatus): { text: string; dotClass: string } {
  switch (status) {
    case "COMPLETED":
      return { text: "Concluído", dotClass: "bg-[#CBEA77]" };
    case "IN_PROGRESS":
      return { text: "Em andamento", dotClass: "bg-sky-400" };
    case "PARTIALLY_COMPLETED":
      return { text: "Parcial", dotClass: "bg-amber-400" };
    case "MISSED":
      return { text: "Não realizado", dotClass: "bg-rose-400" };
    default:
      return { text: "Pendente", dotClass: "bg-[#A1A1AA]" };
  }
}

interface RoutineWorkoutCardProps {
  card: RoutineWorkoutCardDTO;
  isToday: boolean;
  onConfigureReminder: () => void;
}

export function RoutineWorkoutCard({
  card,
  isToday,
  onConfigureReminder,
}: RoutineWorkoutCardProps) {
  const st = statusLabel(card.status);
  const isRest = card.kind === "REST";

  return (
    <section
      aria-label={isToday ? "Treino de hoje" : "Treino da data"}
      className="relative mt-2 overflow-visible pt-5 min-[375px]:pt-8 min-[410px]:pt-11 sm:pt-14"
    >
      {/* Card shell with clipped photographic backdrop */}
      <div className="relative flex min-h-[158px] flex-col justify-center rounded-[20px] border border-[#2D302D] bg-[#151816] px-3.5 py-3.5 min-[375px]:min-h-[174px] min-[375px]:px-4 min-[375px]:py-4 min-[390px]:min-h-[180px] sm:min-h-[202px] sm:px-5 sm:py-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[19px]"
        >
          <RoutineResponsiveImage
            kind="fundo"
            name="academia"
            sizes="(max-width: 520px) 100vw, 520px"
            eager
            className="h-full w-full object-cover object-right opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#111312] via-[#111312]/90 via-45% to-[#111312]/15" />
          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#111312]/80 to-transparent" />
        </div>

        <div className="relative z-20 w-[53%] max-w-[236px] min-[390px]:w-[51%] sm:w-[50%]">
          <div className="flex items-center gap-1.5">
            <Dumbbell className="h-3.5 w-3.5 shrink-0 text-[#CBEA77]" />
            <span className="truncate text-[10px] font-bold uppercase tracking-[0.12em] text-[#CBEA77] sm:text-[11px]">
              {isRest ? "Descanso / Agenda" : isToday ? "Treino de hoje" : "Treino da data"}
            </span>
          </div>

          <h2 className="mt-1.5 text-[26px] font-black leading-[1.02] tracking-tight text-[#F5F5F5] min-[360px]:text-[30px] min-[390px]:text-[34px] sm:text-[40px]">
            {card.dayLabel}
          </h2>

          {isRest && card.muscleGroups && (
            <p className="mt-1.5 text-xs leading-snug text-[#D4D4D8] sm:text-[13px]">
              {card.muscleGroups}
            </p>
          )}

          {!isRest && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 min-[375px]:gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2D302D] bg-[#181A19]/90 px-2 py-0.5 text-[10.5px] font-medium text-[#E4E4E7] min-[375px]:px-2.5 min-[375px]:py-1 min-[375px]:text-[11px]">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${st.dotClass}`} />
                {st.text}
              </span>
              <button
                type="button"
                onClick={onConfigureReminder}
                aria-label="Configurar lembrete de treino"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19]/90 text-[#A1A1AA] transition-colors hover:border-[#CBEA77]/50 hover:text-[#CBEA77]"
              >
                <Bell className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="mt-3.5">
            <Link
              href={card.href}
              className="inline-flex min-h-[40px] max-w-full items-center justify-center gap-1.5 rounded-full bg-[#CBEA77] px-3.5 text-xs font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189] min-[375px]:min-h-[42px] min-[375px]:px-4 sm:text-[13px]"
            >
              <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
              <span className="truncate">{card.ctaLabel}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Independent illustrated mascot capped proportionally so it never overlaps controls */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-px right-0 z-10 flex w-[46%] max-w-[198px] items-end justify-end overflow-hidden rounded-br-[19px] min-[360px]:w-[46.5%] min-[390px]:w-[47%] sm:w-[48%]"
      >
        <RoutineResponsiveImage
          kind="personagem"
          name="mascote-treino"
          sizes="(max-width: 359px) 140px, (max-width: 429px) 180px, 200px"
          eager
          className="aspect-[777/985] h-auto w-full object-contain object-bottom drop-shadow-[0_10px_22px_rgba(0,0,0,0.55)]"
        />
      </div>
    </section>
  );
}
