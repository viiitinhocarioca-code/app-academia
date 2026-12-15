"use client";

import React, { useState } from "react";
import { CheckCircle2, Search, Sparkles } from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { Badge, Card } from "@/components/ui/primitives";
import { DEMO_EXERCISES } from "@/data/demo";

export default function ExerciseLibraryPage() {
  const [query, setQuery] = useState("");
  const [muscleFilter, setMuscleFilter] = useState("Todos");
  const [mediaFilter, setMediaFilter] = useState<"ALL" | "READY" | "PENDING_AI">(
    "ALL",
  );

  const muscles = [
    "Todos",
    ...Array.from(new Set(DEMO_EXERCISES.map((e) => e.muscleGroup))),
  ];

  const filtered = DEMO_EXERCISES.filter((ex) => {
    const matchesQuery =
      ex.namePt.toLowerCase().includes(query.toLowerCase()) ||
      ex.nameEn.toLowerCase().includes(query.toLowerCase());
    const matchesMuscle =
      muscleFilter === "Todos" || ex.muscleGroup === muscleFilter;
    const matchesMedia =
      mediaFilter === "ALL" || ex.mediaStatus === mediaFilter;
    return matchesQuery && matchesMuscle && matchesMedia;
  });

  const readyCount = DEMO_EXERCISES.filter(
    (e) => e.mediaStatus === "READY",
  ).length;
  const pendingCount = DEMO_EXERCISES.filter(
    (e) => e.mediaStatus === "PENDING_AI",
  ).length;

  return (
    <TrainerShell
      title="Biblioteca de Exercícios"
      subtitle={`${readyCount} com demonstração ativa · ${pendingCount} pendentes de produção visual`}
    >
      {/* Filtros de mídia e busca */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar em português ou inglês..."
              className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#171717] pl-10 pr-4 text-sm text-[#F5F5F5] placeholder:text-[#71717A] focus:border-[#CDFA48] focus:outline-none"
            />
          </div>

          <div className="flex gap-2">
            {[
              { id: "ALL", label: "Todos" },
              { id: "READY", label: "Com demonstração" },
              { id: "PENDING_AI", label: "Sem mídia visual" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setMediaFilter(tab.id as "ALL" | "READY" | "PENDING_AI")
                }
                className={`min-h-[42px] rounded-full px-3.5 text-xs font-semibold ${
                  mediaFilter === tab.id
                    ? "bg-[#CDFA48] text-[#090909]"
                    : "border border-white/10 bg-[#171717] text-[#A1A1AA]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {muscles.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMuscleFilter(m)}
              className={`min-h-[38px] shrink-0 rounded-[10px] px-3 text-xs font-medium ${
                muscleFilter === m
                  ? "bg-[#242424] text-[#CDFA48] border border-[#CDFA48]/40"
                  : "bg-[#171717] text-[#A1A1AA] border border-white/[0.06]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Grade de exercícios */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((ex) => {
          const ready = ex.mediaStatus === "READY";
          return (
            <Card key={ex.id} padding="md" className="flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Badge tone={ready ? "success" : "warning"}>
                    {ready ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Mídia aprovada
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3" /> Pendente visual
                      </>
                    )}
                  </Badge>
                  <span className="text-[11px] text-[#A1A1AA]">
                    {ex.difficulty}
                  </span>
                </div>

                <h2 className="mt-3 text-base font-semibold text-[#F5F5F5]">
                  {ex.namePt}
                </h2>
                <p className="text-xs text-[#A1A1AA]">{ex.nameEn}</p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-[#242424] px-2.5 py-0.5 text-[11px] text-[#F5F5F5]">
                    {ex.muscleGroup}
                  </span>
                  <span className="rounded-full bg-[#242424] px-2.5 py-0.5 text-[11px] text-[#A1A1AA]">
                    {ex.equipment}
                  </span>
                </div>
              </div>

              <p className="mt-3 line-clamp-2 text-xs text-[#A1A1AA]">
                {ex.instructions}
              </p>
            </Card>
          );
        })}
      </div>
    </TrainerShell>
  );
}
