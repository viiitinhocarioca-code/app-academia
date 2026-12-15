"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Trophy } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { getWorkoutDayById } from "@/data/demo";

const MOODS = ["Forte", "Energizado", "Normal", "Cansado"];

export default function WorkoutSummaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const day = getWorkoutDayById(id);

  const [rpe, setRpe] = useState(8);
  const [mood, setMood] = useState("Forte");
  const [painReported, setPainReported] = useState(false);
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState(false);

  function handleSaveFeedback(e: React.FormEvent) {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => {
      router.push("/app/historico");
    }, 900);
  }

  return (
    <StudentShell hideBottomNav>
      <div className="space-y-5 pt-2">
        <div className="rounded-[24px] border border-[#CDFA48]/30 bg-[#171717] p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#CDFA48] text-[#090909]">
            <Trophy className="h-7 w-7" strokeWidth={2.2} />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#F5F5F5]">
            Treino concluído
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            {day ? `${day.label} · ${day.title}` : "Sessão finalizada"}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-[14px] bg-[#242424] p-3">
              <p className="text-[11px] text-[#A1A1AA]">Duração</p>
              <p className="tabular-nums mt-1 text-base font-bold text-[#F5F5F5]">
                51 min
              </p>
            </div>
            <div className="rounded-[14px] bg-[#242424] p-3">
              <p className="text-[11px] text-[#A1A1AA]">Volume</p>
              <p className="tabular-nums mt-1 text-base font-bold text-[#CDFA48]">
                4.890 kg
              </p>
            </div>
            <div className="rounded-[14px] bg-[#242424] p-3">
              <p className="text-[11px] text-[#A1A1AA]">Séries</p>
              <p className="tabular-nums mt-1 text-base font-bold text-[#F5F5F5]">
                13/13
              </p>
            </div>
          </div>
        </div>

        <Card padding="lg">
          <form onSubmit={handleSaveFeedback} className="space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  Esforço percebido (RPE)
                </h2>
                <Badge tone="accent">{rpe}/10</Badge>
              </div>
              <div className="mt-3 grid grid-cols-5 gap-2">
                {[6, 7, 8, 9, 10].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setRpe(val)}
                    className={`min-h-[44px] rounded-[12px] text-sm font-semibold tabular-nums transition-colors ${
                      rpe === val
                        ? "bg-[#CDFA48] text-[#090909]"
                        : "bg-[#242424] text-[#A1A1AA] hover:text-[#F5F5F5]"
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Como você se sentiu?
              </h2>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMood(m)}
                    className={`min-h-[44px] rounded-[12px] text-sm font-medium transition-colors ${
                      mood === m
                        ? "border border-[#CDFA48]/40 bg-[#CDFA48]/15 text-[#CDFA48]"
                        : "border border-transparent bg-[#242424] text-[#A1A1AA]"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between rounded-[14px] bg-[#242424] px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-[#F5F5F5]">
                <AlertTriangle className="h-4 w-4 text-amber-300" />
                Sentiu dor ou desconforto articular?
              </span>
              <input
                type="checkbox"
                checked={painReported}
                onChange={(e) => setPainReported(e.target.checked)}
                className="h-5 w-5 accent-[#CDFA48]"
              />
            </label>

            <div>
              <label
                htmlFor="feedback-notes"
                className="block text-sm font-medium text-[#F5F5F5]"
              >
                Observação para o personal (opcional)
              </label>
              <textarea
                id="feedback-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Carga do supino ficou boa, dá para subir 2,5 kg semana que vem."
                className="mt-1.5 w-full rounded-[12px] border border-white/10 bg-[#090909] p-3 text-sm text-[#F5F5F5] placeholder:text-[#71717A] focus:border-[#CDFA48] focus:outline-none"
              />
            </div>

            {saved ? (
              <div className="flex min-h-[50px] items-center justify-center gap-2 rounded-[14px] bg-[#CDFA48]/15 text-sm font-semibold text-[#CDFA48]">
                <CheckCircle2 className="h-5 w-5" />
                Feedback registrado! Abrindo histórico...
              </div>
            ) : (
              <Button type="submit" size="lg" fullWidth>
                Salvar e concluir
              </Button>
            )}
          </form>
        </Card>

        <div className="text-center">
          <Link
            href="/app"
            className="inline-flex min-h-[44px] items-center text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </StudentShell>
  );
}
