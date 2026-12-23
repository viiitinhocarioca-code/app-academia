import type { ReactNode } from "react";

/**
 * Linha da linha do tempo: data à esquerda, ponto e linha vertical de conexão,
 * conteúdo (card) à direita. A linha começa no primeiro ponto e termina no
 * último do grupo, sem atravessar textos ou cards.
 */
export function TimelineRow({
  day,
  monthShort,
  dotClassName,
  isFirst,
  isLast,
  children,
}: {
  day: string;
  monthShort: string;
  dotClassName: string;
  isFirst: boolean;
  isLast: boolean;
  children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[2.5rem_0.75rem_minmax(0,1fr)] gap-x-2 min-[390px]:grid-cols-[2.75rem_0.75rem_minmax(0,1fr)] min-[390px]:gap-x-2.5">
      <div className="pt-1.5 text-center leading-none">
        <p className="text-[22px] font-bold tabular-nums text-[#F4F5F0]">{day}</p>
        <p className="mt-1 text-[13px] text-[#A7ADA6]">{monthShort}</p>
      </div>
      <div className="relative" aria-hidden="true">
        <span
          className="absolute left-1/2 w-px -translate-x-1/2 bg-[#30352E]"
          style={{
            top: isFirst ? "1.25rem" : 0,
            bottom: isLast ? "calc(100% - 1.25rem)" : 0,
          }}
        />
        <span
          className={`absolute left-1/2 top-[0.8rem] h-2.5 w-2.5 -translate-x-1/2 rounded-full ${dotClassName}`}
        />
      </div>
      <div className="min-w-0 pb-2.5">{children}</div>
    </li>
  );
}
