"use client";

import React, { useState } from "react";
import { Calendar, ChevronDown, ChevronUp, Clock, Layers } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Card } from "@/components/ui/primitives";
import { DEMO_SESSIONS } from "@/data/demo";

const FILTERS = ["Todos", "Treino A", "Treino B", "Treino C"];

export default function StudentHistoryPage() {
  const [filter, setFilter] = useState("Todos");
  const [expandedId, setExpandedId] = useState<string | null>(
    DEMO_SESSIONS[0]?.id ?? null,
  );

  const sessions =
    filter === "Todos"
      ? DEMO_SESSIONS
      : DEMO_SESSIONS.filter((s) => s.dayLabel === filter);

  return (
    <StudentShell
      header={
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#F5F5F5]">
            Histórico de treinos
          </h1>
          <p className="text-xs text-[#A1A1AA]">
            Registros imutáveis de carga e séries executadas
          </p>
        </div>
      }
    >
      <div className="flex gap-2 overflow-x-auto pb-2">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={`min-h-[40px] shrink-0 rounded-full px-4 text-xs font-semibold transition-colors ${
              filter === item
                ? "bg-[#CDFA48] text-[#090909]"
                : "bg-[#171717] text-[#A1A1AA] border border-white/[0.08]"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {sessions.map((session) => {
          const isOpen = expandedId === session.id;
          return (
            <Card key={session.id} padding="md">
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : session.id)}
                className="flex w-full items-start justify-between gap-3 text-left"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone="accent">{session.dayLabel}</Badge>
                    <span className="flex items-center gap-1 text-xs text-[#A1A1AA]">
                      <Calendar className="h-3.5 w-3.5" />
                      {session.dateLabel}
                    </span>
                  </div>
                  <h2 className="mt-2 text-base font-semibold text-[#F5F5F5]">
                    {session.dayTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#CDFA48]">
                    {session.highlight}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#242424] text-[#A1A1AA]">
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </div>
              </button>

              <div className="mt-3 grid grid-cols-3 gap-2 rounded-[12px] bg-[#242424] p-2.5 text-center text-xs">
                <div>
                  <span className="text-[#A1A1AA]">Duração</span>
                  <p className="tabular-nums mt-0.5 flex items-center justify-center gap-1 font-semibold text-[#F5F5F5]">
                    <Clock className="h-3 w-3 text-[#CDFA48]" />
                    {session.durationMinutes} min
                  </p>
                </div>
                <div>
                  <span className="text-[#A1A1AA]">Volume</span>
                  <p className="tabular-nums mt-0.5 font-semibold text-[#CDFA48]">
                    {session.totalVolumeKg.toLocaleString("pt-BR")} kg
                  </p>
                </div>
                <div>
                  <span className="text-[#A1A1AA]">Esforço</span>
                  <p className="tabular-nums mt-0.5 flex items-center justify-center gap-1 font-semibold text-[#F5F5F5]">
                    <Layers className="h-3 w-3 text-[#A1A1AA]" />
                    RPE {session.rpe}
                  </p>
                </div>
              </div>

              {isOpen && (
                <div className="mt-4 space-y-2.5 border-t border-white/[0.08] pt-3">
                  {session.exercises.map((ex) => (
                    <div
                      key={ex.namePt}
                      className="rounded-[12px] bg-[#090909] p-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-[#F5F5F5]">
                          {ex.namePt}
                        </p>
                        <span className="text-xs text-[#A1A1AA]">
                          {ex.muscleGroup}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {ex.sets.map((setItem) => (
                          <span
                            key={setItem.setNumber}
                            className="tabular-nums rounded-[8px] bg-[#242424] px-2.5 py-1 text-xs text-[#F5F5F5]"
                          >
                            {setItem.reps}× {setItem.loadKg}kg
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </StudentShell>
  );
}
