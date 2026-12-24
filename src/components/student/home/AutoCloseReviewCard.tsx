"use client";

import { useState } from "react";
import { CalendarX2 } from "lucide-react";
import type { StudentHomePayload } from "./types";

type Review = NonNullable<StudentHomePayload["pendingAutoCloseReview"]>;
type Answer = "COMPLETED" | "PARTIAL" | "NOT_DONE";

function formatDay(localDate: string): string {
  const [y, m, d] = localDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Pergunta na home sobre o treino que ficou aberto e foi encerrado automaticamente após 23:59:59.
 */
export function AutoCloseReviewCard({
  review,
  onAnswered,
}: {
  review: Review;
  onAnswered: () => void | Promise<void>;
}) {
  const [sending, setSending] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answer = async (value: Answer) => {
    setSending(value);
    setError(null);
    try {
      const res = await fetch(`/api/student/sessions/${review.sessionId}/revisao`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: value }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(json?.error ?? "Não foi possível salvar a resposta.");
      }
      await onAnswered();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar a resposta.");
      setSending(null);
    }
  };

  const options: Array<{ value: Answer; label: string; primary?: boolean }> = [
    { value: "COMPLETED", label: "Sim, concluí", primary: true },
    ...(review.completedSets > 0
      ? [{ value: "PARTIAL" as const, label: "Fiz só uma parte" }]
      : []),
    { value: "NOT_DONE", label: "Não treinei" },
  ];

  return (
    <section
      aria-labelledby="auto-close-title"
      className="rounded-[16px] border border-[#CCEC7D]/35 bg-[#1A1E16] p-4"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#CCEC7D]/15">
          <CalendarX2 className="h-[18px] w-[18px] text-[#CCEC7D]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="auto-close-title" className="text-[15px] font-bold text-[#F4F5F1]">
            O treino foi concluído?
          </h2>
          <p className="mt-0.5 text-[12px] leading-relaxed text-[#A5ABA5]">
            {review.dayLabel} ficou aberto em {formatDay(review.localDate)} e foi encerrado
            automaticamente à meia-noite.{" "}
            {review.completedSets > 0
              ? `${review.completedSets} série(s) registrada(s).`
              : "Nenhuma série registrada."}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            disabled={sending !== null}
            onClick={() => void answer(opt.value)}
            className={
              opt.primary
                ? "min-h-[44px] flex-1 rounded-[12px] bg-[#CCEC7D] px-3 text-[13px] font-bold text-[#0E1110] disabled:opacity-60"
                : "min-h-[44px] flex-1 rounded-[12px] border border-[#303730] bg-[#121513] px-3 text-[13px] font-semibold text-[#F4F5F1] disabled:opacity-60"
            }
          >
            {sending === opt.value ? "Salvando..." : opt.label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-2 text-[12px] text-red-300">
          {error}
        </p>
      )}
    </section>
  );
}
