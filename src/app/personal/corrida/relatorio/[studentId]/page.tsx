"use client";

import { use, useEffect, useState } from "react";
import { Printer } from "lucide-react";
import {
  DIFFICULTY_LEVEL_META,
  formatDurationClock,
  formatPace,
  getRunningWorkoutTypeLabel,
  type RunningPeriodReportDTO,
} from "@/modules/running/contracts";

export default function TrainerRunningPdfReportPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = use(params);
  const [report, setReport] = useState<RunningPeriodReportDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const rangeType = sp.get("rangeType") ?? "MONTHLY";
    fetch(`/api/trainer/running/reports/${studentId}?rangeType=${rangeType}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Falha ao carregar relatório.");
        setReport((await res.json()) as RunningPeriodReportDTO);
      })
      .catch(() => setError("Não foi possível carregar o relatório para PDF."));
  }, [studentId]);

  if (error) {
    return (
      <div className="p-8 text-sm text-red-600">{error}</div>
    );
  }
  if (!report) {
    return <div className="p-8 text-sm text-zinc-500">Carregando relatório...</div>;
  }

  return (
    <div className="min-h-screen bg-white p-8 text-zinc-900 print:p-4">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-start justify-between border-b border-zinc-300 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">
              ApexFit Running Pro · Relatório Profissional
            </p>
            <h1 className="mt-1 text-2xl font-black text-zinc-950">
              {report.student.name}
            </h1>
            <p className="text-xs text-zinc-600">
              Período: {report.startDate} até {report.endDate} ({report.rangeType})
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-bold text-white print:hidden"
          >
            <Printer className="h-4 w-4" />
            Imprimir / Salvar PDF
          </button>
        </div>

        <div className="grid grid-cols-4 gap-3 text-center">
          <div className="rounded-lg border border-zinc-200 p-3">
            <p className="text-[11px] text-zinc-500">Volume Realizado</p>
            <p className="text-xl font-black">{report.summary.actualKm.toFixed(1)} km</p>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3">
            <p className="text-[11px] text-zinc-500">Planejado</p>
            <p className="text-xl font-black">{report.summary.plannedKm.toFixed(1)} km</p>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3">
            <p className="text-[11px] text-zinc-500">Pace Médio Real</p>
            <p className="text-xl font-black">
              {formatPace(report.summary.averagePaceSecPerKm)}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3">
            <p className="text-[11px] text-zinc-500">Dificuldade Média</p>
            <p className="text-xl font-black">
              {report.summary.averageDifficultyScore !== null
                ? `${report.summary.averageDifficultyScore.toFixed(1)}/5`
                : "—"}
            </p>
          </div>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-bold uppercase text-zinc-700">
            Atividades Registradas ({report.sessions.length})
          </h2>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-300 text-zinc-600">
                <th className="py-1.5">Data</th>
                <th className="py-1.5">Modalidade</th>
                <th className="py-1.5">Distância</th>
                <th className="py-1.5">Tempo</th>
                <th className="py-1.5">Feedback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {report.sessions.map((s) => {
                const dm = s.feedback
                  ? DIFFICULTY_LEVEL_META.find(
                      (m) => m.value === s.feedback!.difficultyLevel,
                    )
                  : null;
                return (
                  <tr key={s.id}>
                    <td className="py-1.5 tabular-nums">{s.localDate}</td>
                    <td className="py-1.5">{getRunningWorkoutTypeLabel(s.workoutType)}</td>
                    <td className="py-1.5 tabular-nums">{s.distanceKm.toFixed(2)} km</td>
                    <td className="py-1.5 tabular-nums">
                      {formatDurationClock(s.activeDurationSeconds || s.durationSeconds)}
                    </td>
                    <td className="py-1.5">{dm ? dm.label : "Pendente"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="border-t border-zinc-200 pt-3 text-[10px] text-zinc-500">
          {report.dataNotes}
        </p>
      </div>
    </div>
  );
}
