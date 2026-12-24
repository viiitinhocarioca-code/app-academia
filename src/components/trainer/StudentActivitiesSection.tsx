"use client";

import { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { ModalityIcon } from "@/components/student/atividades/modalities";
import {
  SOURCE_LABELS,
  formatActivityDistance,
  formatActivityDuration,
  formatCalories,
  modalityLabel,
  type ActivityDTO,
  type ActivitySource,
} from "@/modules/activities/contracts";

type Weekly = {
  weekStart: string;
  count: number;
  durationSeconds: number;
  distanceM: number;
  calories: number;
  byModality: Record<string, number>;
};

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Seção do painel do personal: atividades livres do aluno (relógio, arquivo ou manual). */
export function StudentActivitiesSection({
  studentId,
  endpoint = `/api/trainer/students/${studentId}/atividades`,
  title = "Atividades do aluno",
}: {
  studentId: string;
  endpoint?: string;
  title?: string;
}) {
  const [data, setData] = useState<{ items: ActivityDTO[]; weekly: Weekly[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(endpoint, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error ?? "Não foi possível carregar as atividades.");
        if (alive) setData(json);
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : "Erro ao carregar.");
      });
    return () => {
      alive = false;
    };
  }, [endpoint]);

  const week = data?.weekly[0];
  const kpis = [
    { label: "Atividades", value: week ? String(week.count) : "0" },
    { label: "Tempo", value: formatActivityDuration(week?.durationSeconds) },
    { label: "Distância", value: formatActivityDistance(week?.distanceM) },
    { label: "Calorias", value: formatCalories(week?.calories || null) },
  ];

  return (
    <Card>
      <div className="flex items-center gap-2">
        <Activity className="h-4 w-4 text-[#CDEF7F]" aria-hidden="true" />
        <h2 className="text-base font-semibold text-[#F5F5F5]">{title}</h2>
      </div>
      <p className="mt-1 text-xs text-[#A1A1AA]">
        Bike, natação, esportes e outras atividades registradas pelo aluno ou trazidas do relógio. Semana mais recente:
      </p>

      {error ? (
        <p className="mt-3 text-sm text-red-300">{error}</p>
      ) : !data ? (
        <p className="mt-3 text-sm text-[#A1A1AA]">Carregando...</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {kpis.map((k) => (
              <div key={k.label} className="rounded-xl border border-[#2C322E] bg-[#131614] px-3 py-2">
                <p className="text-[11px] text-[#A1A1AA]">{k.label}</p>
                <p className="text-sm font-bold text-[#F5F5F5]">{k.value}</p>
              </div>
            ))}
          </div>

          {data.items.length === 0 ? (
            <p className="mt-3 text-sm text-[#A1A1AA]">Nenhuma atividade registrada nos últimos 28 dias.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#2C322E]">
              {data.items.slice(0, 10).map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#CDEF7F]/10 text-[#CDEF7F]">
                    <ModalityIcon modality={a.modality} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#F5F5F5]">
                      {modalityLabel(a.modality)}
                      <span className="font-normal text-[#A1A1AA]">
                        {" "}
                        · {formatDate(a.startedAt)} · {SOURCE_LABELS[a.source as ActivitySource] ?? a.source}
                      </span>
                    </p>
                    <p className="truncate text-xs text-[#A1A1AA]">
                      {[
                        a.distanceM ? formatActivityDistance(a.distanceM) : null,
                        formatActivityDuration(a.durationSeconds),
                        a.calories != null ? formatCalories(a.calories) : null,
                        a.avgHr ? `FC ${a.avgHr}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
