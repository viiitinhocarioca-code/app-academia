"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, ChevronDown, ChevronUp, Clock, Dumbbell } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Badge, Card } from "@/components/ui/primitives";

interface HistorySession {
  id: string;
  planName: string;
  planVersion: number;
  dayLabel: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  durationSeconds: number;
  totalVolumeKg: number;
  feedback: {
    difficultyRating: string | null;
    mood: string;
    comment: string | null;
    painReported: boolean;
  } | null;
  exercises: Array<{
    id: string;
    name: string;
    muscleGroup: string;
    equipment: string;
    status: string;
    prescribedSets: number;
    prescribedReps: string;
    skippedReason: string | null;
    sets: Array<{
      setNumber: number;
      reps: number;
      loadKg: number;
      completedAt: string | null;
    }>;
  }>;
}

const STATUS_BADGE: Record<
  string,
  { label: string; tone: "success" | "warning" | "accent" | "neutral" }
> = {
  COMPLETED: { label: "Concluído", tone: "success" },
  PARTIALLY_COMPLETED: { label: "Encerrado parcial", tone: "warning" },
  IN_PROGRESS: { label: "Em andamento", tone: "accent" },
  PAUSED: { label: "Pausado", tone: "neutral" },
};

export default function StudentHistoryPage() {
  const [sessions, setSessions] = useState<HistorySession[]>([]);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/student/history", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) {
        setError("Não foi possível carregar o histórico.");
        return;
      }
      const json = await res.json();
      setSessions(json.sessions ?? []);
      setNeedsAuth(false);
    } catch {
      setError("Sem conexão para consultar seu histórico.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/history", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          return;
        }
        if (!res.ok) {
          setError("Não foi possível carregar o histórico.");
          return;
        }
        const json = await res.json();
        setSessions(json.sessions ?? []);
        setNeedsAuth(false);
      })
      .catch(() => {
        if (!cancelled) setError("Sem conexão para consultar seu histórico.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold text-[#F5F5F5]">Histórico de Treinos</h1>
          <Link href="/app/evolucao" className="text-xs font-medium text-[#CDFA48]">
            Ver evolução
          </Link>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={loadHistory} />
      ) : loading ? (
        <div className="space-y-3">
          <div className="h-28 animate-pulse rounded-[18px] bg-[#171717]" />
          <div className="h-28 animate-pulse rounded-[18px] bg-[#171717]" />
        </div>
      ) : error ? (
        <Card>
          <p className="text-sm text-red-400">{error}</p>
        </Card>
      ) : sessions.length === 0 ? (
        <Card padding="lg">
          <p className="text-sm text-[#A1A1AA]">
            Nenhum treino registrado ainda. Quando você iniciar e registrar séries, todo o histórico aparecerá aqui.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {sessions.map((sess) => {
            const badge = STATUS_BADGE[sess.status] ?? {
              label: sess.status,
              tone: "neutral" as const,
            };
            const isExpanded = expandedId === sess.id;
            const totalSets = sess.exercises.reduce(
              (acc, ex) => acc + ex.sets.length,
              0,
            );
            const mins = Math.max(1, Math.round(sess.durationSeconds / 60));

            return (
              <Card key={sess.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                      <span className="flex items-center gap-1 text-xs text-[#A1A1AA]">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(sess.startedAt).toLocaleDateString("pt-BR")}
                      </span>
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-[#F5F5F5]">
                      {sess.dayLabel}
                    </h2>
                    <p className="text-xs text-[#A1A1AA]">
                      {sess.planName} · v{sess.planVersion}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : sess.id)}
                    aria-label={isExpanded ? "Recolher detalhes" : "Expandir detalhes"}
                    className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#242424] text-[#F5F5F5]"
                  >
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-[#A1A1AA]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-[#CDFA48]" />
                    {mins} min
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Dumbbell className="h-3.5 w-3.5 text-[#CDFA48]" />
                    {totalSets} séries · {Math.round(sess.totalVolumeKg)} kg
                  </span>
                  {sess.feedback && (
                    <span className="text-[#F5F5F5]">
                      Feedback: {sess.feedback.mood}
                    </span>
                  )}
                </div>

                {isExpanded && (
                  <div className="space-y-2 border-t border-white/[0.06] pt-3">
                    {sess.exercises.map((ex) => (
                      <div
                        key={ex.id}
                        className="rounded-[12px] bg-[#242424] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#F5F5F5]">
                            {ex.name}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              ex.status === "COMPLETED"
                                ? "text-emerald-300"
                                : ex.status === "SKIPPED"
                                  ? "text-amber-300"
                                  : "text-[#A1A1AA]"
                            }`}
                          >
                            {ex.status === "COMPLETED"
                              ? "Concluído"
                              : ex.status === "SKIPPED"
                                ? "Pulado"
                                : "Parcial"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                          {ex.equipment} · Prescrito {ex.prescribedSets}×
                          {ex.prescribedReps}
                        </p>
                        {ex.sets.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {ex.sets.map((st) => (
                              <span
                                key={st.setNumber}
                                className="rounded-md bg-[#171717] px-2 py-1 tabular-nums text-[11px] text-[#F5F5F5]"
                              >
                                S{st.setNumber}: {st.loadKg}kg × {st.reps}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="mt-1.5 text-[11px] text-[#A1A1AA]">
                            {ex.skippedReason ?? "Nenhuma série registrada."}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </StudentShell>
  );
}
