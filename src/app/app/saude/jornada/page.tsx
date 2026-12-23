"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, FileDown } from "lucide-react";
import {
  Chip,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  Notice,
  SaudeShell,
  Segmented,
  SectionTitle,
  addDays,
  fmtDateBr,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import { JOURNEY_CATEGORIES, type JourneyCategory, type JourneyEvent } from "@/modules/saude/contracts";

const DOT: Record<JourneyCategory, string> = {
  TREATMENT: "bg-[#CDEF7F]",
  APPLICATION: "bg-emerald-400",
  APPOINTMENT: "bg-sky-400",
  BODY: "bg-violet-400",
  CHECKIN: "bg-amber-300",
  SYMPTOM: "bg-orange-400",
  WORKOUT: "bg-[#CDEF7F]",
  RUN: "bg-teal-300",
  MEAL: "bg-pink-300",
};

export default function JornadaPage() {
  const today = todayLocal();
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [offset, setOffset] = useState(0);
  const [cats, setCats] = useState<JourneyCategory[]>([]);
  const span = period === "week" ? 7 : 30;
  const to = addDays(today, -offset * span);
  const from = addDays(to, -(span - 1));
  const { data, error, loading, reload } = useResource<{ events: JourneyEvent[]; counts: Record<string, number> }>(
    `jornada?from=${from}&to=${to}${cats.length ? `&categorias=${cats.join(",")}` : ""}`,
  );

  const grouped = useMemo(() => {
    const map = new Map<string, JourneyEvent[]>();
    for (const e of data?.events ?? []) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return Array.from(map.entries());
  }, [data]);

  return (
    <SaudeShell title="Minha jornada" subtitle="Sua linha do tempo de saúde" active="jornada">
      <Segmented
        label="Período"
        value={period}
        onChange={(v) => {
          setPeriod(v);
          setOffset(0);
        }}
        options={[
          { value: "week", label: "Semanal" },
          { value: "month", label: "Mensal" },
        ]}
      />
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOffset((o) => o + 1)}
          className="min-h-[44px] rounded-full border border-[#2C322E] px-4 text-[14px] text-[#F3F5F1]"
        >
          ‹ Anterior
        </button>
        <span className="text-center text-[14px] font-semibold text-[#F3F5F1]">
          {fmtDateBr(from)} – {fmtDateBr(to)}
        </span>
        <button
          type="button"
          onClick={() => setOffset((o) => Math.max(0, o - 1))}
          disabled={offset === 0}
          className="min-h-[44px] rounded-full border border-[#2C322E] px-4 text-[14px] text-[#F3F5F1] disabled:opacity-40"
        >
          Próximo ›
        </button>
      </div>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Filtrar por categoria">
        <Chip selected={cats.length === 0} onClick={() => setCats([])}>
          Todas
        </Chip>
        {(Object.keys(JOURNEY_CATEGORIES) as JourneyCategory[]).map((c) => (
          <Chip key={c} selected={cats.includes(c)} onClick={() => setCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))}>
            {JOURNEY_CATEGORIES[c]}
          </Chip>
        ))}
      </div>

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data && data.events.length === 0 ? (
        <Notice>Nenhum evento neste período.</Notice>
      ) : data ? (
        <>
          <SectionTitle aside={<span className="text-[13px] text-[#A7ADA7]">{data.events.length} eventos</span>}>Linha do tempo</SectionTitle>
          <ol className="space-y-4">
            {grouped.map(([date, evs]) => (
              <li key={date}>
                <p className="mb-2 text-[14px] font-bold first-letter:uppercase text-[#A7ADA7]">
                  {fmtDateBr(date, { weekday: "long", day: "2-digit", month: "long" })}
                </p>
                <ol className="space-y-2 border-l border-[#2C322E] pl-4">
                  {evs.map((e) => {
                    const body = (
                      <>
                        <span className={`absolute -left-[1.4rem] top-4 h-2.5 w-2.5 rounded-full ${DOT[e.category]}`} aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] font-semibold uppercase tracking-wide text-[#A7ADA7]">
                            {JOURNEY_CATEGORIES[e.category]}
                            {e.time ? ` · ${e.time}` : ""}
                          </span>
                          <span className="block break-words text-[15px] font-bold text-[#F3F5F1]">{e.title}</span>
                          {e.detail && <span className="block break-words text-[13px] text-[#A7ADA7]">{e.detail}</span>}
                        </span>
                        {e.href && <ChevronRight className="h-5 w-5 shrink-0 text-[#A7ADA7]" aria-hidden="true" />}
                      </>
                    );
                    return (
                      <li key={e.id} className="relative">
                        {e.href ? (
                          <Link href={e.href} className="flex items-center gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3">
                            {body}
                          </Link>
                        ) : (
                          <div className="flex items-center gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3">{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </li>
            ))}
          </ol>
        </>
      ) : null}

      <Link href="/app/saude/relatorio" className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
        <FileDown className="h-6 w-6 text-[#CDEF7F]" aria-hidden="true" />
        <span className="flex-1 text-[15px] font-semibold text-[#F3F5F1]">Exportar relatório do período</span>
        <ChevronRight className="h-5 w-5 text-[#A7ADA7]" aria-hidden="true" />
      </Link>
      <DisclaimerFooter>A jornada lê os registros originais dos módulos do app, sem cópias.</DisclaimerFooter>
    </SaudeShell>
  );
}
