"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Dumbbell,
  Layers,
  MessageSquare,
  Send,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Badge, Button, Card } from "@/components/ui/primitives";
import type { ExecutionSummary } from "@/modules/execution/contracts";
import { buildExecutionSummary } from "@/modules/execution/engine";
import { createOfflineExecutionStore } from "@/modules/execution/offline-store";

interface FeedbackPayload {
  difficultyRating: "TOO_EASY" | "ADEQUATE" | "TOO_HARD" | null;
  painReported: boolean;
  comment: string | null;
}

export default function WorkoutSummaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [summary, setSummary] = useState<ExecutionSummary | null>(null);
  const [planLabel, setPlanLabel] = useState<string>("Resumo do Treino");
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [difficulty, setDifficulty] = useState<"TOO_EASY" | "ADEQUATE" | "TOO_HARD">(
    "ADEQUATE",
  );
  const [painReported, setPainReported] = useState(false);
  const [comment, setComment] = useState("");
  const [savingFeedback, setSavingFeedback] = useState(false);
  const [feedbackSaved, setFeedbackSaved] = useState(false);

  const loadSummary = useCallback(async () => {
    const store = createOfflineExecutionStore();
    try {
      const res = await fetch(`/api/student/sessions/${id}/execution`, {
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (res.ok) {
        const json = await res.json();
        setSummary(json.summary as ExecutionSummary);
        setPlanLabel(
          `${json.executionState.dayLabel} · ${json.executionState.planName}`,
        );
        const fb = json.feedback as FeedbackPayload | null;
        if (fb?.difficultyRating) {
          setDifficulty(fb.difficultyRating);
          setPainReported(Boolean(fb.painReported));
          setComment(fb.comment ?? "");
          setFeedbackSaved(true);
        }
        setNeedsAuth(false);
        return;
      }
      const local = store.getSession(id);
      if (local) {
        setSummary(buildExecutionSummary(local));
        setPlanLabel(`${local.dayLabel} · ${local.planName}`);
      } else {
        setError("Resumo do treino não encontrado.");
      }
    } catch {
      const local = store.getSession(id);
      if (local) {
        setSummary(buildExecutionSummary(local));
        setPlanLabel(`${local.dayLabel} · ${local.planName}`);
      } else {
        setError("Sem conexão para carregar o resumo.");
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    const store = createOfflineExecutionStore();

    fetch(`/api/student/sessions/${id}/execution`, { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          return;
        }
        if (res.ok) {
          const json = await res.json();
          setSummary(json.summary as ExecutionSummary);
          setPlanLabel(
            `${json.executionState.dayLabel} · ${json.executionState.planName}`,
          );
          const fb = json.feedback as FeedbackPayload | null;
          if (fb?.difficultyRating) {
            setDifficulty(fb.difficultyRating);
            setPainReported(Boolean(fb.painReported));
            setComment(fb.comment ?? "");
            setFeedbackSaved(true);
          }
          setNeedsAuth(false);
          return;
        }
        const local = store.getSession(id);
        if (local) {
          setSummary(buildExecutionSummary(local));
          setPlanLabel(`${local.dayLabel} · ${local.planName}`);
        } else {
          setError("Resumo do treino não encontrado.");
        }
      })
      .catch(() => {
        if (cancelled) return;
        const local = store.getSession(id);
        if (local) {
          setSummary(buildExecutionSummary(local));
          setPlanLabel(`${local.dayLabel} · ${local.planName}`);
        } else {
          setError("Sem conexão para carregar o resumo.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleSubmitFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (savingFeedback) return;
    setSavingFeedback(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/sessions/${id}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          difficultyRating: difficulty,
          painReported,
          comment: comment.trim() || null,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error ?? "Erro ao salvar feedback.");
        return;
      }
      setFeedbackSaved(true);
    } catch {
      setError("Sem conexão para enviar seu feedback.");
    } finally {
      setSavingFeedback(false);
    }
  }

  const mins = summary ? Math.max(1, Math.round(summary.durationSeconds / 60)) : 0;

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between">
          <h1 className="text-base font-bold text-[#F5F5F5]">Resumo do Treino</h1>
          <Link href="/app" className="text-xs font-medium text-[#CDFA48]">
            Início
          </Link>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={loadSummary} />
      ) : loading ? (
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-[20px] bg-[#171717]" />
          <div className="h-44 animate-pulse rounded-[20px] bg-[#171717]" />
        </div>
      ) : !summary ? (
        <Card>
          <p className="text-sm text-red-400">{error ?? "Resumo indisponível."}</p>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card padding="lg" className="border-[#CDFA48]/30">
            <div className="flex items-center justify-between gap-2">
              <Badge
                tone={
                  summary.finalStatus === "COMPLETED" ? "success" : "warning"
                }
              >
                {summary.finalStatus === "COMPLETED"
                  ? "Treino Concluído"
                  : "Encerrado Parcialmente"}
              </Badge>
              <CheckCircle2 className="h-5 w-5 text-[#CDFA48]" />
            </div>

            <h2 className="mt-3 text-xl font-bold text-[#F5F5F5]">{planLabel}</h2>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-[12px] bg-[#242424] p-3">
                <p className="flex items-center gap-1 text-xs text-[#A1A1AA]">
                  <Clock className="h-3.5 w-3.5 text-[#CDFA48]" />
                  Duração
                </p>
                <p className="mt-1 tabular-nums text-lg font-bold text-[#F5F5F5]">
                  {mins} min
                </p>
              </div>
              <div className="rounded-[12px] bg-[#242424] p-3">
                <p className="flex items-center gap-1 text-xs text-[#A1A1AA]">
                  <Dumbbell className="h-3.5 w-3.5 text-[#CDFA48]" />
                  Volume total
                </p>
                <p className="mt-1 tabular-nums text-lg font-bold text-[#F5F5F5]">
                  {Math.round(summary.totalVolumeKg)} kg
                </p>
              </div>
              <div className="rounded-[12px] bg-[#242424] p-3">
                <p className="flex items-center gap-1 text-xs text-[#A1A1AA]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#CDFA48]" />
                  Exercícios
                </p>
                <p className="mt-1 tabular-nums text-lg font-bold text-[#F5F5F5]">
                  {summary.completedExercises}/{summary.totalExercises}
                </p>
              </div>
              <div className="rounded-[12px] bg-[#242424] p-3">
                <p className="flex items-center gap-1 text-xs text-[#A1A1AA]">
                  <Layers className="h-3.5 w-3.5 text-[#CDFA48]" />
                  Séries feitas
                </p>
                <p className="mt-1 tabular-nums text-lg font-bold text-[#F5F5F5]">
                  {summary.totalSetsCompleted}/{summary.totalPrescribedSets}
                </p>
              </div>
            </div>
          </Card>

          {/* Resumo por exercício */}
          <Card className="space-y-3">
            <h3 className="text-sm font-semibold text-[#F5F5F5]">
              Detalhamento real dos exercícios
            </h3>
            <div className="space-y-2">
              {summary.exerciseBreakdown.map((ex) => (
                <div
                  key={ex.exerciseSessionId}
                  className="flex items-center justify-between gap-2 rounded-[12px] bg-[#242424] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#F5F5F5]">
                      {ex.name}
                    </p>
                    <p className="tabular-nums text-xs text-[#A1A1AA]">
                      {ex.completedSets}/{ex.prescribedSets} séries
                      {ex.maxLoadKg !== null ? ` · Máx ${ex.maxLoadKg} kg` : ""}
                    </p>
                  </div>
                  <Badge
                    tone={
                      ex.status === "COMPLETED"
                        ? "success"
                        : ex.status === "PARTIAL" || ex.status === "SKIPPED"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {ex.status === "COMPLETED"
                      ? "Feito"
                      : ex.status === "PARTIAL"
                        ? "Parcial"
                        : ex.status === "SKIPPED"
                          ? "Pulado"
                          : ex.completedSets > 0
                            ? "Parcial"
                            : "Pendente"}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>

          {/* Feedback de dificuldade (Fase 07) */}
          <Card>
            <form onSubmit={handleSubmitFeedback} className="space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#CDFA48]" />
                <h3 className="text-sm font-semibold text-[#F5F5F5]">
                  Como foi esse treino para você?
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: "TOO_EASY", label: "Muito fácil" },
                    { key: "ADEQUATE", label: "Adequado" },
                    { key: "TOO_HARD", label: "Muito difícil" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setDifficulty(opt.key);
                      setFeedbackSaved(false);
                    }}
                    className={`min-h-[44px] rounded-[12px] border px-2 text-xs font-semibold transition-colors ${
                      difficulty === opt.key
                        ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                        : "border-white/10 bg-[#242424] text-[#A1A1AA]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#F5F5F5]">
                <input
                  type="checkbox"
                  checked={painReported}
                  onChange={(e) => {
                    setPainReported(e.target.checked);
                    setFeedbackSaved(false);
                  }}
                  className="h-4 w-4 rounded accent-[#CDFA48]"
                />
                Senti algum desconforto ou dor articular durante o treino
              </label>

              <textarea
                rows={3}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  setFeedbackSaved(false);
                }}
                placeholder="Observações para o personal trainer (opcional)"
                className="w-full rounded-[12px] border border-white/10 bg-[#242424] p-3 text-xs text-[#F5F5F5] placeholder:text-[#A1A1AA]"
              />

              {error && <p className="text-xs text-red-400">{error}</p>}
              {feedbackSaved && (
                <p className="text-xs text-emerald-400">
                  Feedback enviado ao seu personal trainer!
                </p>
              )}

              <Button
                type="submit"
                variant="primary"
                fullWidth
                loading={savingFeedback}
              >
                <Send className="h-4 w-4" />
                {feedbackSaved ? "Atualizar feedback" : "Enviar feedback ao personal"}
              </Button>
            </form>
          </Card>

          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href="/app/treinos?tab=historico"
              className="inline-flex min-h-[46px] items-center justify-center rounded-[14px] border border-white/10 bg-[#171717] text-sm font-medium text-[#F5F5F5]"
            >
              Ver histórico
            </Link>
            <Link
              href="/app/evolucao"
              className="inline-flex min-h-[46px] items-center justify-center rounded-[14px] bg-[#242424] text-sm font-medium text-[#CDFA48]"
            >
              Ver evolução
            </Link>
          </div>
        </div>
      )}
    </StudentShell>
  );
}
