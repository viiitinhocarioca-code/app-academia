"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Watch } from "lucide-react";
import { SOURCE_LABELS, type ActivityDTO, type ActivitySource } from "@/modules/activities/contracts";

/** "Dados do relógio" num treino ou corrida do app: só aparece quando há atividade do relógio vinculada. */
export function LinkedWatchDataCard({
  workoutSessionId,
  runningSessionId,
}: {
  workoutSessionId?: string;
  runningSessionId?: string;
}) {
  const [a, setA] = useState<ActivityDTO | null>(null);
  const query = workoutSessionId
    ? `workoutSessionId=${encodeURIComponent(workoutSessionId)}`
    : runningSessionId
      ? `runningSessionId=${encodeURIComponent(runningSessionId)}`
      : null;

  useEffect(() => {
    if (!query) return;
    let alive = true;
    fetch(`/api/student/atividades/vinculada?${query}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (alive && json?.activity) setA(json.activity);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [query]);

  if (!a) return null;
  const zonesTotal = a.hrZonesJson?.reduce((s, z) => s + z, 0) ?? 0;
  const items = [
    ["FC média", a.avgHr ? `${a.avgHr} bpm` : null],
    ["FC máxima", a.maxHr ? `${a.maxHr} bpm` : null],
    ["Calorias", a.calories != null ? `${a.calories.toLocaleString("pt-BR")} kcal` : null],
  ].filter(([, v]) => v) as Array<[string, string]>;

  return (
    <section aria-label="Dados do relógio" className="rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#F4F5F0]">
          <Watch className="h-4 w-4 text-[#CDEF7F]" aria-hidden="true" />
          Dados do relógio
        </h2>
        <span className="text-[12px] text-[#A7ADA6]">{SOURCE_LABELS[a.source as ActivitySource] ?? a.source}</span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[11px] text-[#A7ADA6]">{label}</dt>
            <dd className="text-[15px] font-bold text-[#F4F5F0]">{value}</dd>
          </div>
        ))}
      </dl>
      {a.hrZonesJson && zonesTotal > 0 && (
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full" aria-label="Tempo por zona de frequência cardíaca">
          {a.hrZonesJson.map((sec, i) => (
            <span
              key={i}
              style={{ width: `${(sec / zonesTotal) * 100}%`, background: ["#6B7F5A", "#8FB06A", "#CDEF7F", "#F2C46D", "#F08A6B"][i] }}
            />
          ))}
        </div>
      )}
      <Link href={`/app/atividades/${a.id}`} className="mt-3 inline-block text-[12px] font-semibold text-[#CDEF7F]">
        Ver detalhes ou separar do treino
      </Link>
    </section>
  );
}
