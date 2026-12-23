"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import {
  DIFFICULTY_LEVEL_META,
  type RunningDifficultyLevel,
} from "@/modules/running/contracts";

interface RunningFeedbackThermometerProps {
  sessionId: string;
  distanceKm: number;
  durationText: string;
  onSubmitted: () => void;
  onDefer: () => void;
}

export function RunningFeedbackThermometer({
  sessionId,
  distanceKm,
  durationText,
  onSubmitted,
  onDefer,
}: RunningFeedbackThermometerProps) {
  const [difficulty, setDifficulty] = useState<RunningDifficultyLevel>("MODERATE");
  const [rpe, setRpe] = useState<string>("");
  const [completedAsPlanned, setCompletedAsPlanned] = useState<boolean | null>(null);
  const [neededExtraWalk, setNeededExtraWalk] = useState<boolean | null>(null);
  const [paceDifficulty, setPaceDifficulty] = useState<boolean | null>(null);
  const [feltDiscomfort, setFeltDiscomfort] = useState<boolean | null>(null);
  const [wantsTrainerContact, setWantsTrainerContact] = useState<boolean | null>(null);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedMeta =
    DIFFICULTY_LEVEL_META.find((m) => m.value === difficulty) ??
    DIFFICULTY_LEVEL_META[2];

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/running/sessions/${sessionId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          difficultyLevel: difficulty,
          rpe: rpe !== "" ? Number(rpe) : null,
          completedAsPlanned,
          neededExtraWalk,
          paceDifficulty,
          feltDiscomfort,
          wantsTrainerContact,
          comment: comment.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Não foi possível salvar o feedback.");
        setSubmitting(false);
        return;
      }
      onSubmitted();
    } catch {
      setError("Sem conexão. Sua corrida já está salva — você pode responder depois.");
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="running-feedback-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-[22px] border border-white/12 bg-[#141715] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#CBEF6D]">
              Corrida salva com sucesso
            </p>
            <h2
              id="running-feedback-title"
              className="mt-0.5 text-lg font-extrabold text-[#F5F5F5]"
            >
              Como foi o seu treino?
            </h2>
            <p className="text-xs tabular-nums text-[#A1A1AA]">
              {distanceKm.toFixed(2)} km · {durationText}
            </p>
          </div>
          <button
            type="button"
            onClick={onDefer}
            aria-label="Responder depois"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/12 bg-[#1E211F] text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Termômetro interativo de 5 níveis */}
        <div className="mt-4 space-y-3 rounded-[16px] border border-white/[0.08] bg-[#1A1D1B] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#D4D4D8]">
              Termômetro de dificuldade
            </span>
            <span className={`text-sm font-bold ${selectedMeta.textClass}`}>
              {selectedMeta.emoji} {selectedMeta.label}
            </span>
          </div>

          {/* Barra cromática contínua */}
          <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Nível de dificuldade">
            {DIFFICULTY_LEVEL_META.map((lvl) => {
              const active = lvl.value === difficulty;
              return (
                <button
                  key={lvl.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setDifficulty(lvl.value)}
                  className={`flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[12px] border p-1.5 text-center transition-all ${
                    active
                      ? `${lvl.bgClass} ${lvl.borderClass} scale-[1.03] shadow-md`
                      : "border-white/[0.07] bg-[#121413] opacity-75 hover:opacity-100"
                  }`}
                >
                  <span className="text-xl leading-none" aria-hidden="true">
                    {lvl.emoji}
                  </span>
                  <span
                    className={`text-[10px] font-bold leading-tight ${
                      active ? lvl.textClass : "text-[#A1A1AA]"
                    }`}
                  >
                    {lvl.label}
                  </span>
                </button>
              );
            })}
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full"
            style={{
              background:
                "linear-gradient(90deg, #22C55E 0%, #A3E635 25%, #FACC15 50%, #FB923C 75%, #F87171 100%)",
            }}
          />
        </div>

        {/* RPE separado (0–10) */}
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="run-fb-rpe" className="font-semibold text-[#D4D4D8]">
              Escala RPE (0 a 10 — opcional e independente)
            </label>
            <span className="font-bold tabular-nums text-[#CBEF6D]">
              {rpe === "" ? "Não informado" : `${rpe}/10`}
            </span>
          </div>
          <input
            id="run-fb-rpe"
            type="range"
            min={0}
            max={10}
            step={1}
            value={rpe === "" ? 5 : Number(rpe)}
            onChange={(e) => setRpe(e.target.value)}
            className="w-full accent-[#CBEF6D]"
          />
        </div>

        {/* Perguntas complementares rápidas */}
        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold text-[#D4D4D8]">
            Perguntas rápidas (opcional)
          </p>
          {[
            {
              label: "Conseguiu cumprir o treino?",
              value: completedAsPlanned,
              set: setCompletedAsPlanned,
            },
            {
              label: "Precisou caminhar além do planejado?",
              value: neededExtraWalk,
              set: setNeededExtraWalk,
            },
            {
              label: "Teve dificuldade para manter o ritmo?",
              value: paceDifficulty,
              set: setPaceDifficulty,
            },
            {
              label: "Sentiu algum desconforto?",
              value: feltDiscomfort,
              set: setFeltDiscomfort,
            },
            {
              label: "Deseja conversar com seu treinador?",
              value: wantsTrainerContact,
              set: setWantsTrainerContact,
            },
          ].map((q) => (
            <div
              key={q.label}
              className="flex items-center justify-between gap-2 rounded-[12px] border border-white/[0.07] bg-[#181B19] px-3 py-2 text-xs"
            >
              <span className="text-[#D4D4D8]">{q.label}</span>
              <div className="flex shrink-0 gap-1">
                {[
                  { txt: "Sim", v: true },
                  { txt: "Não", v: false },
                ].map((opt) => (
                  <button
                    key={opt.txt}
                    type="button"
                    onClick={() => q.set(q.value === opt.v ? null : opt.v)}
                    className={`min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                      q.value === opt.v
                        ? opt.v
                          ? "bg-[#CBEF6D] text-[#0B0D0C]"
                          : "bg-white/20 text-[#F5F5F5]"
                        : "bg-[#222523] text-[#A1A1AA]"
                    }`}
                  >
                    {opt.txt}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Comentário livre */}
        <div className="mt-4">
          <label
            htmlFor="run-fb-comment"
            className="text-xs font-semibold text-[#D4D4D8]"
          >
            Observações para o treinador
          </label>
          <textarea
            id="run-fb-comment"
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Como se sentiu, respiração, percurso, cansaço ou desconforto..."
            className="mt-1.5 w-full rounded-[14px] border border-white/10 bg-[#181B19] px-3 py-2.5 text-sm text-[#F5F5F5] placeholder-[#71717A] focus:border-[#CBEF6D] focus:outline-none"
          />
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs text-red-400">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit()}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEF6D] px-5 text-sm font-extrabold text-[#0B0D0C] transition-colors hover:bg-[#d7f587] disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
            Enviar feedback ao treinador
          </button>
          <button
            type="button"
            onClick={onDefer}
            className="min-h-[40px] w-full rounded-full text-xs font-semibold text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            Responder depois (a corrida já está salva)
          </button>
        </div>
      </div>
    </div>
  );
}
