"use client";

import React, { useEffect, useState } from "react";
import { TrendingUp, X } from "lucide-react";
import type {
  ExerciseProgressionDTO,
  ProtocolHistoryReport,
} from "@/modules/workouts/protocol-history";

interface ExerciseLoadHistoryModalProps {
  open: boolean;
  onClose: () => void;
  exerciseId: string | null;
  exerciseName: string;
  equipment: string;
}

function fmtKg(val: number): string {
  return `${val.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
}

function fmtDate(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function ExerciseLoadHistoryModal({
  open,
  onClose,
  exerciseId,
  exerciseName,
  equipment,
}: ExerciseLoadHistoryModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progression, setProgression] = useState<ExerciseProgressionDTO | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setLoading(true);
      setError(null);
      setProgression(null);

      const qs = exerciseId ? `?exerciseId=${encodeURIComponent(exerciseId)}` : "";
      fetch(`/api/student/history${qs}`, { cache: "no-store" })
        .then(async (res) => {
          if (cancelled) return;
          if (!res.ok) {
            setError("Não foi possível carregar o histórico deste exercício.");
            return;
          }
          const report = (await res.json()) as ProtocolHistoryReport;
          const match =
            report.exerciseProgressions.find(
              (p) =>
                p.exerciseId === exerciseId &&
                p.equipment.toLowerCase() === equipment.toLowerCase(),
            ) ??
            report.exerciseProgressions.find((p) => p.exerciseId === exerciseId) ??
            report.exerciseProgressions.find(
              (p) => p.exerciseName.toLowerCase() === exerciseName.toLowerCase(),
            ) ??
            null;
          setProgression(match);
        })
        .catch(() => {
          if (!cancelled) setError("Sem conexão para consultar as últimas cargas.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, exerciseId, exerciseName, equipment]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const points = (progression?.sessions ?? [])
    .filter((s) => s.maxLoadKg !== null)
    .map((s) => ({
      label: `S${s.weekNumber} · ${fmtDate(s.date)}`,
      value: s.maxLoadKg as number,
    }));

  const minVal = points.length > 0 ? Math.min(...points.map((p) => p.value)) : 0;
  const maxVal = points.length > 0 ? Math.max(...points.map((p) => p.value)) : 1;
  const range = Math.max(1, maxVal - minVal);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Histórico de cargas de ${exerciseName}`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="safe-bottom flex max-h-[85dvh] w-full max-w-[500px] flex-col rounded-t-[24px] border border-[#303730] bg-[#141715] sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#303730] px-5 py-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#CCEC7D]">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              Últimas cargas registradas
            </p>
            <h3 className="mt-0.5 truncate text-[17px] font-bold text-[#F4F5F1]">
              {exerciseName}
            </h3>
            <p className="text-[12px] text-[#A5ABA5]">{equipment}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar histórico"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1A1D1A] text-[#F4F5F1] hover:bg-[#252A25]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="space-y-2.5" aria-busy="true">
              <div className="h-20 animate-pulse rounded-[14px] bg-[#1A1D1A]" />
              <div className="h-32 animate-pulse rounded-[14px] bg-[#1A1D1A]" />
            </div>
          ) : error ? (
            <p className="rounded-[12px] border border-red-500/25 bg-red-500/10 p-3 text-[13px] text-red-200">
              {error}
            </p>
          ) : !progression || progression.sessions.length === 0 ? (
            <div className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-5 text-center">
              <p className="text-[14px] font-semibold text-[#F4F5F1]">
                Sem histórico registrado
              </p>
              <p className="mt-1 text-[12px] text-[#A5ABA5]">
                Assim que você concluir séries deste exercício, as cargas ficarão salvas aqui.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-[12px] border border-[#303730] bg-[#1A1D1A] p-2.5">
                  <p className="text-[11px] text-[#A5ABA5]">Última carga</p>
                  <p className="mt-0.5 text-[14px] font-bold tabular-nums text-[#CCEC7D]">
                    {progression.latestLoadKg !== null
                      ? fmtKg(progression.latestLoadKg)
                      : "Indisponível"}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#303730] bg-[#1A1D1A] p-2.5">
                  <p className="text-[11px] text-[#A5ABA5]">Sessões</p>
                  <p className="mt-0.5 text-[14px] font-bold tabular-nums text-[#F4F5F1]">
                    {progression.sessionsCount}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#303730] bg-[#1A1D1A] p-2.5">
                  <p className="text-[11px] text-[#A5ABA5]">Variação</p>
                  <p className="mt-0.5 text-[14px] font-bold tabular-nums text-[#F4F5F1]">
                    {progression.deltaLoadKg !== null
                      ? `${progression.deltaLoadKg > 0 ? "+" : ""}${fmtKg(progression.deltaLoadKg)}`
                      : "—"}
                  </p>
                </div>
              </div>

              {points.length >= 2 && progression.volumeComparable && (
                <div className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3">
                  <p className="mb-2 text-[11px] font-medium text-[#A5ABA5]">
                    Carga máxima por sessão (kg)
                  </p>
                  <svg
                    viewBox="0 0 280 90"
                    className="h-24 w-full overflow-visible"
                    role="img"
                    aria-label="Gráfico de carga máxima por sessão"
                  >
                    <polyline
                      fill="none"
                      stroke="#CCEC7D"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={points
                        .map((p, i) => {
                          const x =
                            points.length === 1
                              ? 140
                              : 12 + (i / (points.length - 1)) * 256;
                          const y = 76 - ((p.value - minVal) / range) * 60;
                          return `${x},${y}`;
                        })
                        .join(" ")}
                    />
                    {points.map((p, i) => {
                      const x =
                        points.length === 1
                          ? 140
                          : 12 + (i / (points.length - 1)) * 256;
                      const y = 76 - ((p.value - minVal) / range) * 60;
                      return (
                        <circle
                          key={`${p.label}-${i}`}
                          cx={x}
                          cy={y}
                          r="3.5"
                          fill="#CCEC7D"
                        />
                      );
                    })}
                  </svg>
                </div>
              )}

              <div className="overflow-x-auto rounded-[14px] border border-[#303730] bg-[#1A1D1A]">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-[#303730] text-[11px] text-[#A5ABA5]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Sem.</th>
                      <th className="px-3 py-2 font-medium">Sessão</th>
                      <th className="px-2 py-2 text-right font-medium">Série</th>
                      <th className="px-2 py-2 text-right font-medium">Carga</th>
                      <th className="px-3 py-2 text-right font-medium">Reps</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] tabular-nums text-[#F4F5F1]">
                    {[...progression.sessions]
                      .reverse()
                      .flatMap((s) =>
                        s.sets.map((st) => (
                          <tr key={`${s.sessionId}-${st.setNumber}`}>
                            <td className="px-3 py-2 text-[#A5ABA5]">{s.weekNumber}</td>
                            <td className="px-3 py-2">{fmtDate(s.date)}</td>
                            <td className="px-2 py-2 text-right text-[#A5ABA5]">
                              {st.setNumber}
                            </td>
                            <td className="px-2 py-2 text-right font-semibold text-[#CCEC7D]">
                              {fmtKg(st.loadKg)}
                            </td>
                            <td className="px-3 py-2 text-right">{st.reps}</td>
                          </tr>
                        )),
                      )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
