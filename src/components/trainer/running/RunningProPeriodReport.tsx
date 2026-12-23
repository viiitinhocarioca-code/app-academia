"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, FileDown, Loader2, MessageSquare } from "lucide-react";
import {
  DIFFICULTY_LEVEL_META,
  formatDurationClock,
  formatPace,
  type RunningPeriodReportDTO,
} from "@/modules/running/contracts";

interface RunningProPeriodReportProps {
  students: Array<{ studentId: string; name: string }>;
}

export function RunningProPeriodReport({
  students,
}: RunningProPeriodReportProps) {
  const [studentId, setStudentId] = useState(students[0]?.studentId ?? "");
  const [rangeType, setRangeType] =
    useState<RunningPeriodReportDTO["rangeType"]>("MONTHLY");
  const [report, setReport] = useState<RunningPeriodReportDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  async function fetchReport() {
    if (!studentId) return;
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch(
        `/api/trainer/running/reports/${studentId}?rangeType=${rangeType}`,
        { cache: "no-store" },
      );
      if (!res.ok) {
        setMsg("Não foi possível carregar o relatório.");
        return;
      }
      setReport((await res.json()) as RunningPeriodReportDTO);
    } finally {
      setLoading(false);
    }
  }

  async function sendReply(feedbackId: string) {
    const text = (replyMap[feedbackId] ?? "").trim();
    if (!text) return;
    const res = await fetch(`/api/trainer/running/feedbacks/${feedbackId}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply: text }),
    });
    if (res.ok) {
      setReplyMap((p) => ({ ...p, [feedbackId]: "" }));
      setMsg("Resposta enviada ao corredor.");
      void fetchReport();
    }
  }

  async function duplicateNextCycle() {
    if (!studentId) return;
    const res = await fetch("/api/trainer/running/cycles/duplicate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId,
        targetCycleName: `Ciclo Revisado ${new Date().toISOString().slice(0, 7)}`,
        shiftDays: 28,
        lockUntilScheduledDate: true,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg(
        `${json.duplicatedCount} treino(s) duplicado(s) para revisão do próximo ciclo (sem alteração automática de intensidade).`,
      );
    } else {
      setMsg(json.error ?? "Nenhum treino encontrado para duplicar.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-[18px] border border-white/[0.08] bg-[#161817] p-4">
        <label className="min-w-[180px] flex-1 space-y-1 text-xs">
          <span className="text-[#A1A1AA]">Corredor</span>
          <select
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-sm text-[#F5F5F5]"
          >
            {students.map((s) => (
              <option key={s.studentId} value={s.studentId}>
                {s.name}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-[150px] space-y-1 text-xs">
          <span className="text-[#A1A1AA]">Período</span>
          <select
            value={rangeType}
            onChange={(e) =>
              setRangeType(e.target.value as RunningPeriodReportDTO["rangeType"])
            }
            className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-sm text-[#F5F5F5]"
          >
            <option value="WEEKLY">Semanal</option>
            <option value="MONTHLY">Mensal</option>
            <option value="QUARTERLY">Trimestral</option>
            <option value="ANNUAL">Anual</option>
          </select>
        </label>

        <button
          type="button"
          disabled={loading || !studentId}
          onClick={() => void fetchReport()}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#CBEF6D] px-5 text-xs font-extrabold text-[#0B0D0C]"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          Gerar relatório
        </button>

        {studentId && (
          <Link
            href={`/personal/corrida/relatorio/${studentId}?rangeType=${rangeType}`}
            target="_blank"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#CBEF6D]/50 px-4 text-xs font-semibold text-[#CBEF6D]"
          >
            <FileDown className="h-4 w-4" />
            Exportar PDF
          </Link>
        )}
      </div>

      {msg && (
        <p className="rounded-[12px] border border-[#CBEF6D]/30 bg-[#1B2115] px-3.5 py-2 text-xs text-[#CBEF6D]">
          {msg}
        </p>
      )}

      {report && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[16px] border border-white/[0.08] bg-[#161817] p-3.5">
              <p className="text-[11px] text-[#A1A1AA]">Planejado × Realizado</p>
              <p className="mt-1 text-lg font-black tabular-nums text-[#F5F5F5]">
                {report.summary.actualKm.toFixed(1)} /{" "}
                {report.summary.plannedKm.toFixed(1)} km
              </p>
              <p className="text-[11px] text-[#CBEF6D]">
                {report.summary.adherencePercent !== null
                  ? `${report.summary.adherencePercent}% aderência`
                  : "Sem volume prescrito"}
              </p>
            </div>
            <div className="rounded-[16px] border border-white/[0.08] bg-[#161817] p-3.5">
              <p className="text-[11px] text-[#A1A1AA]">Pace médio real</p>
              <p className="mt-1 text-lg font-black tabular-nums text-[#CBEF6D]">
                {formatPace(report.summary.averagePaceSecPerKm)}
              </p>
              <p className="text-[11px] text-[#A1A1AA]">
                {formatDurationClock(report.summary.totalActiveSeconds)}
              </p>
            </div>
            <div className="rounded-[16px] border border-white/[0.08] bg-[#161817] p-3.5">
              <p className="text-[11px] text-[#A1A1AA]">Cumprimento</p>
              <p className="mt-1 text-lg font-black tabular-nums text-[#F5F5F5]">
                {report.summary.completedWorkouts}/{report.summary.plannedWorkouts}
              </p>
              <p className="text-[11px] text-[#A1A1AA]">
                Parciais: {report.summary.partialWorkouts} · Não feitos:{" "}
                {report.summary.missedWorkouts}
              </p>
            </div>
            <div className="rounded-[16px] border border-white/[0.08] bg-[#161817] p-3.5">
              <p className="text-[11px] text-[#A1A1AA]">Dificuldade média</p>
              <p className="mt-1 text-lg font-black tabular-nums text-[#F5F5F5]">
                {report.summary.averageDifficultyScore !== null
                  ? `${report.summary.averageDifficultyScore.toFixed(1)} / 5`
                  : "—"}
              </p>
              <button
                type="button"
                onClick={() => void duplicateNextCycle()}
                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#CBEF6D] hover:underline"
              >
                <Copy className="h-3 w-3" />
                Duplicar próximo ciclo
              </button>
            </div>
          </div>

          <div className="rounded-[18px] border border-white/[0.08] bg-[#161817] p-4 space-y-2.5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#F5F5F5]">
              <MessageSquare className="h-4 w-4 text-[#CBEF6D]" />
              Feedbacks no período ({report.feedbacks.length})
            </h3>
            {report.feedbacks.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">Sem feedbacks registrados no período.</p>
            ) : (
              report.feedbacks.map((fb) => {
                const dm = DIFFICULTY_LEVEL_META.find(
                  (m) => m.value === fb.difficultyLevel,
                );
                return (
                  <div
                    key={fb.id}
                    className="space-y-2 rounded-[12px] border border-white/[0.06] bg-[#111312] p-3 text-xs"
                  >
                    <p className={`font-bold ${dm?.textClass ?? "text-[#F5F5F5]"}`}>
                      {dm?.emoji} {dm?.label}
                      {fb.rpe !== null ? ` · RPE ${fb.rpe}/10` : ""}
                    </p>
                    {fb.comment && <p className="text-[#D4D4D8]">{fb.comment}</p>}
                    {fb.trainerReply ? (
                      <p className="rounded-[10px] border border-[#CBEF6D]/25 bg-[#1B2115] p-2 text-[#CBEF6D]">
                        <strong>Sua resposta: </strong>
                        {fb.trainerReply}
                      </p>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          value={replyMap[fb.id] ?? ""}
                          onChange={(e) =>
                            setReplyMap((p) => ({ ...p, [fb.id]: e.target.value }))
                          }
                          placeholder="Responder feedback..."
                          className="flex-1 rounded-[10px] border border-white/10 bg-[#181B19] px-2.5 py-1.5 text-[#F5F5F5]"
                        />
                        <button
                          type="button"
                          onClick={() => void sendReply(fb.id)}
                          className="rounded-full bg-[#CBEF6D] px-3 py-1.5 text-[11px] font-bold text-[#0B0D0C]"
                        >
                          Enviar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
