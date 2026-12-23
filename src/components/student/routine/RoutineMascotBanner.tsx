"use client";

import { RoutineResponsiveImage } from "./RoutineResponsiveImage";

interface RoutineMascotBannerProps {
  completedCount: number;
  totalCount: number;
  percent: number;
  isToday: boolean;
}

export function RoutineMascotBanner({
  completedCount,
  totalCount,
  percent,
  isToday,
}: RoutineMascotBannerProps) {
  const hasActivities = totalCount > 0;
  const safePercent = hasActivities
    ? Math.min(100, Math.max(0, percent))
    : 0;
  const useSegmentedBar = hasActivities && totalCount <= 10;

  const heading = !hasActivities
    ? "Dia livre por enquanto."
    : safePercent === 100
      ? "Meta do dia concluída!"
      : isToday
        ? "Um passo de cada vez."
        : "Progresso da data.";

  const subtext = !hasActivities
    ? "Nenhuma atividade prevista para esta data"
    : `${completedCount} de ${totalCount} ${totalCount === 1 ? "atividade concluída" : "atividades concluídas"}`;

  return (
    <section
      aria-label="Progresso diário da rotina"
      className="relative mt-1 overflow-visible pt-7 sm:pt-8"
    >
      {/* Card background layer with its own rounded clip */}
      <div className="relative min-h-[124px] rounded-[18px] border border-[#2D302D] bg-[#141715] px-4 py-4 sm:min-h-[132px] sm:px-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[17px]"
        >
          <RoutineResponsiveImage
            kind="fundo"
            name="academia"
            sizes="(max-width: 520px) 100vw, 520px"
            eager
            className="h-full w-full object-cover object-right opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#111312] via-[#111312]/90 via-52% to-[#111312]/20" />
        </div>

        {/* Text & dynamic progress bar */}
        <div className="relative z-10 max-w-[60%] sm:max-w-[62%]">
          <p className="text-[19px] font-bold leading-tight tracking-tight text-[#F5F5F5] sm:text-[22px]">
            {heading}
          </p>
          <p className="mt-1.5 text-xs text-[#A1A1AA] sm:text-[13px]">{subtext}</p>

          <div className="mt-3.5 flex items-center gap-2.5">
            {useSegmentedBar ? (
              <div
                className="flex flex-1 items-center gap-1"
                role="progressbar"
                aria-valuenow={safePercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${completedCount} de ${totalCount} atividades concluídas`}
              >
                {Array.from({ length: totalCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-2 flex-1 rounded-full transition-colors duration-300 ${
                      idx < completedCount ? "bg-[#CBEA77]" : "bg-[#2C302D]"
                    }`}
                  />
                ))}
              </div>
            ) : (
              <div
                className="h-2 flex-1 overflow-hidden rounded-full bg-[#2C302D]"
                role="progressbar"
                aria-valuenow={safePercent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-[#CBEA77] transition-all duration-300"
                  style={{ width: `${safePercent}%` }}
                />
              </div>
            )}

            <span className="shrink-0 text-sm font-bold tabular-nums text-[#F5F5F5]">
              {hasActivities ? `${safePercent}%` : "—"}
            </span>
          </div>
        </div>
      </div>

      {/* Independent illustrated mascot rising subtly above the top edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-px right-1.5 z-20 flex h-[156px] w-[132px] items-end justify-end sm:right-2.5 sm:h-[172px] sm:w-[152px]"
      >
        <RoutineResponsiveImage
          kind="personagem"
          name="mascote"
          sizes="(max-width: 360px) 118px, (max-width: 520px) 138px, 152px"
          eager
          className="h-full w-auto max-w-full object-contain object-bottom drop-shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
        />
      </div>
    </section>
  );
}
