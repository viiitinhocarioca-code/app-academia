"use client";

import Link from "next/link";
import { useState } from "react";
import { DayBars, LineChart } from "@/components/saude/charts";
import {
  Card,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  Notice,
  SaudeShell,
  SectionTitle,
  SelectInput,
  fmtDateBr,
  useResource,
} from "@/components/saude/ui";
import type { TreatmentDTO } from "@/modules/saude/service";

interface Between {
  periods: Array<{ from: string; to: string; current: boolean }>;
  range: { from: string; to: string } | null;
  days: Array<{
    date: string;
    dayIndex: number;
    appetite: number | null;
    satiety: number | null;
    energy: number | null;
    sleep: number | null;
    wellbeing: number | null;
    hasCheckIn: boolean;
    symptoms: string[];
    hydrationMl: number | null;
    meals: number | null;
    workouts: number | null;
    runs: number | null;
  }>;
}

const SCALES = [
  { key: "appetite", label: "Apetite" },
  { key: "satiety", label: "Saciedade percebida" },
  { key: "energy", label: "Energia" },
  { key: "sleep", label: "Sono" },
  { key: "wellbeing", label: "Bem-estar" },
] as const;

export default function EntreAplicacoesPage() {
  const treatments = useResource<{ items: TreatmentDTO[] }>("tratamentos");
  const [treatmentId, setTreatmentId] = useState("");
  const [period, setPeriod] = useState(0);
  const [scale, setScale] = useState<(typeof SCALES)[number]["key"]>("appetite");
  const [day, setDay] = useState<string | null>(null);
  const tid = treatmentId || treatments.data?.items[0]?.id || "";
  const data = useResource<Between>(tid ? `entre-aplicacoes?treatmentId=${encodeURIComponent(tid)}&periodo=${period}` : null);

  const selected = data.data?.days.find((d) => d.date === day) ?? null;

  return (
    <SaudeShell title="Entre aplicações" subtitle="Seus registros ao longo do período" active="inicio">
      {treatments.loading && !treatments.data ? (
        <LoadingState />
      ) : treatments.error ? (
        <ErrorState error={treatments.error} onRetry={treatments.reload} />
      ) : !tid ? (
        <Notice>Cadastre um tratamento para ver seus registros entre aplicações.</Notice>
      ) : (
        <>
          {(treatments.data?.items.length ?? 0) > 1 && (
            <SelectInput
              label="Tratamento"
              value={tid}
              onChange={(v) => {
                setTreatmentId(v);
                setPeriod(0);
              }}
              options={treatments.data!.items.map((t) => ({ value: t.id, label: t.medicationName }))}
            />
          )}
          {data.loading && !data.data ? (
            <LoadingState />
          ) : data.error ? (
            <ErrorState error={data.error} onRetry={data.reload} />
          ) : !data.data?.range ? (
            <Notice>Ainda não há aplicações registradas. Os períodos começam a partir do primeiro registro.</Notice>
          ) : (
            <>
              <SelectInput
                label="Período (entre aplicações registradas)"
                value={String(period)}
                onChange={(v) => {
                  setPeriod(Number(v));
                  setDay(null);
                }}
                options={data.data.periods.map((p, i) => ({
                  value: String(i),
                  label: `${p.current ? "Atual" : "Anterior"} · ${fmtDateBr(p.from)} – ${fmtDateBr(p.to)}`,
                }))}
              />
              <p className="text-[12px] text-[#A7ADA7]">
                Os períodos usam as datas registradas por você. A agenda prescrita fica no calendário.
              </p>

              <Card className="space-y-3">
                <div className="-mx-1 flex gap-2 overflow-x-auto px-1">
                  {SCALES.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      aria-pressed={scale === s.key}
                      onClick={() => setScale(s.key)}
                      className={`min-h-[40px] shrink-0 rounded-full border px-3 text-[13px] ${
                        scale === s.key ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]" : "border-[#2C322E] text-[#A7ADA7]"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <LineChart
                  ariaLabel={`${SCALES.find((s) => s.key === scale)!.label} por dia`}
                  min={1}
                  max={5}
                  formatValue={(v) => `${v}/5`}
                  points={data.data.days.map((d) => ({ date: d.date, value: d[scale], label: `Dia ${d.dayIndex + 1} · ${fmtDateBr(d.date)}` }))}
                />
              </Card>

              <SectionTitle>Histórico diário</SectionTitle>
              <Card className="space-y-2">
                <p className="text-[14px] font-semibold text-[#F3F5F1]">Hidratação (mL)</p>
                <DayBars ariaLabel="Hidratação por dia" unit="mL" days={data.data.days.map((d) => ({ date: d.date, value: d.hydrationMl }))} />
              </Card>
              <ul className="space-y-2">
                {data.data.days
                  .slice()
                  .reverse()
                  .map((d) => (
                    <li key={d.date}>
                      <button
                        type="button"
                        onClick={() => setDay(day === d.date ? null : d.date)}
                        aria-expanded={day === d.date}
                        className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] px-4 text-left"
                      >
                        <span className="text-[15px] font-semibold text-[#F3F5F1]">
                          Dia {d.dayIndex + 1} · {fmtDateBr(d.date, { weekday: "short", day: "2-digit", month: "short" })}
                        </span>
                        <span className="text-[13px] text-[#A7ADA7]">{d.hasCheckIn ? "com check-in" : "sem check-in"}</span>
                      </button>
                      {day === d.date && selected && (
                        <div className="mt-1 space-y-1 rounded-2xl border border-[#2C322E] bg-[#101211] p-4 text-[14px] text-[#A7ADA7]">
                          {SCALES.map((s) => (
                            <p key={s.key}>
                              {s.label}: <span className="text-[#F3F5F1]">{selected[s.key] ?? "—"}</span>
                            </p>
                          ))}
                          <p>
                            Sintomas: <span className="text-[#F3F5F1]">{selected.symptoms.length ? selected.symptoms.join(", ") : "sem relato"}</span>
                          </p>
                          <p>
                            Refeições registradas: <span className="text-[#F3F5F1]">{selected.meals ?? "—"}</span> · Hidratação:{" "}
                            <span className="text-[#F3F5F1]">{selected.hydrationMl !== null ? `${selected.hydrationMl} mL` : "—"}</span>
                          </p>
                          <p>
                            Treinos: <span className="text-[#F3F5F1]">{selected.workouts ?? "—"}</span> · Corridas:{" "}
                            <span className="text-[#F3F5F1]">{selected.runs ?? "—"}</span>
                          </p>
                          <Link href="/app/saude/checkin" className="inline-block pt-1 font-semibold text-[#CDEF7F]">
                            Abrir check-in ›
                          </Link>
                        </div>
                      )}
                    </li>
                  ))}
              </ul>
            </>
          )}
        </>
      )}
      <DisclaimerFooter>
        Visão descritiva dos seus registros. O app não estima efeito, concentração do medicamento nem a necessidade de nova aplicação.
      </DisclaimerFooter>
    </SaudeShell>
  );
}
