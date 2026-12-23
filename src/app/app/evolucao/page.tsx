"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, Info, TrendingUp } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import {
  BodyEvolutionPanel,
  type BodyEvolutionPoint,
} from "@/components/student/BodyEvolutionPanel";
import { Badge, Card } from "@/components/ui/primitives";
import type {
  PhysicalAssessmentDTO,
  ProgressPhotoDTO,
} from "@/modules/assessments/contracts";

interface EvolutionPoint {
  sessionId: string;
  date: string;
  maxLoadKg: number;
  totalReps: number;
  avgReps: number;
  volumeKg: number;
  setsCount: number;
}

interface EvolutionResponse {
  periodDays: number;
  summary: {
    totalCompletedAndPartial: number;
    completedWorkouts: number;
    partialWorkouts: number;
    totalSetsCompleted: number;
    totalVolumeKg: number;
  };
  weeklyFrequency: Array<{ weekStart: string; weekLabel: string; count: number }>;
  trackedExercises: Array<{
    exerciseKey: string;
    exerciseName: string;
    equipment: string;
    muscleGroup: string;
    unit: "kg";
    sessionsCount: number;
    hasEnoughData: boolean;
    latestLoadKg: number | null;
  }>;
  selectedSeries: {
    exerciseKey: string;
    exerciseName: string;
    equipment: string;
    muscleGroup: string;
    unit: "kg";
    hasEnoughData: boolean;
    points: EvolutionPoint[];
  } | null;
}

function SimpleSparkChart({
  points,
  valueKey,
  unit,
  color = "#CDFA48",
}: {
  points: EvolutionPoint[];
  valueKey: "maxLoadKg" | "totalReps" | "volumeKg";
  unit: string;
  color?: string;
}) {
  const values = points.map((p) => p[valueKey]);
  const max = Math.max(...values, 1);
  const min = Math.min(...values);
  const span = Math.max(1, max - min);

  const width = 320;
  const height = 110;
  const padX = 18;
  const padY = 16;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const norm = max === min ? 0.5 : (p[valueKey] - min) / span;
    const y = height - padY - norm * (height - padY * 2);
    return { x, y, val: p[valueKey], date: p.date };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(" ");

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-32 w-full overflow-visible"
        role="img"
        aria-label="Gráfico de evolução"
      >
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
        {coords.length >= 2 && (
          <polyline
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
        )}
        {coords.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x} cy={c.y} r="4.5" fill={color} />
            <text
              x={c.x}
              y={c.y - 9}
              textAnchor="middle"
              fill="#F5F5F5"
              fontSize="10"
              fontWeight="600"
            >
              {c.val}
              {unit}
            </text>
          </g>
        ))}
      </svg>

      <div className="flex justify-between text-[11px] tabular-nums text-[#A1A1AA]">
        <span>{points[0]?.date}</span>
        <span>{points[points.length - 1]?.date}</span>
      </div>
    </div>
  );
}

export default function StudentEvolutionPage() {
  const [data, setData] = useState<EvolutionResponse | null>(null);
  const [selectedKey, setSelectedKey] = useState<string>("");
  const [periodDays, setPeriodDays] = useState<number>(90);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"strength" | "body">("strength");
  const [bodyData, setBodyData] = useState<{
    assessments: PhysicalAssessmentDTO[];
    points: BodyEvolutionPoint[];
    photos: ProgressPhotoDTO[];
  }>({ assessments: [], points: [], photos: [] });

  const loadBodyData = useCallback(async () => {
    const res = await fetch("/api/student/assessments", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as {
        assessments: PhysicalAssessmentDTO[];
        bodyEvolution: { points: BodyEvolutionPoint[] };
        photos: ProgressPhotoDTO[];
      };
      setBodyData({
        assessments: json.assessments ?? [],
        points: json.bodyEvolution?.points ?? [],
        photos: json.photos ?? [],
      });
    }
  }, []);

  const fetchEvolution = useCallback(async (exKey: string, days: number) => {
    const params = new URLSearchParams({ periodDays: String(days) });
    if (exKey) params.set("exerciseKey", exKey);

    try {
      const res = await fetch(`/api/student/evolution?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) {
        setError("Erro ao calcular evolução.");
        return;
      }
      const json = (await res.json()) as EvolutionResponse;
      setData(json);
      if (!exKey && json.selectedSeries?.exerciseKey) {
        setSelectedKey(json.selectedSeries.exerciseKey);
      }
      setNeedsAuth(false);
    } catch {
      setError("Sem conexão para consultar sua evolução.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ periodDays: String(periodDays) });
    if (selectedKey) params.set("exerciseKey", selectedKey);

    fetch(`/api/student/evolution?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          return;
        }
        if (!res.ok) {
          setError("Erro ao calcular evolução.");
          return;
        }
        const json = (await res.json()) as EvolutionResponse;
        setData(json);
        if (!selectedKey && json.selectedSeries?.exerciseKey) {
          setSelectedKey(json.selectedSeries.exerciseKey);
        }
        setNeedsAuth(false);
        void loadBodyData();
      })
      .catch(() => {
        if (!cancelled) setError("Sem conexão para consultar sua evolução.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedKey, periodDays, loadBodyData]);

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold text-[#F5F5F5]">Evolução Real</h1>
          <div className="flex items-center gap-3">
            <Link
              href="/app/evolucao-corporal"
              className="text-xs font-semibold text-[#CDFA48]"
            >
              Corporal
            </Link>
            <Link href="/app/historico" className="text-xs font-medium text-[#A1A1AA]">
              Histórico
            </Link>
          </div>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt
          onAuthenticated={() => fetchEvolution(selectedKey, periodDays)}
        />
      ) : loading ? (
        <div className="space-y-3">
          <div className="h-28 animate-pulse rounded-[18px] bg-[#171717]" />
          <div className="h-52 animate-pulse rounded-[18px] bg-[#171717]" />
        </div>
      ) : error || !data ? (
        <Card>
          <p className="text-sm text-red-400">{error ?? "Sem dados de evolução."}</p>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-[#171717] p-1">
            <button
              type="button"
              onClick={() => setActiveTab("strength")}
              className={`min-h-[40px] rounded-xl text-xs font-semibold ${
                activeTab === "strength"
                  ? "bg-[#CDFA48] text-[#090909]"
                  : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              Treino & Força
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("body")}
              className={`min-h-[40px] rounded-xl text-xs font-semibold ${
                activeTab === "body"
                  ? "bg-[#CDFA48] text-[#090909]"
                  : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              Corporal & Fotos
            </button>
          </div>

          {activeTab === "body" ? (
            <BodyEvolutionPanel
              assessments={bodyData.assessments}
              points={bodyData.points}
              photos={bodyData.photos}
              onReload={loadBodyData}
            />
          ) : (
            <div className="space-y-4">
          {/* Totais reais */}
          <div className="grid grid-cols-3 gap-2.5">
            <Card padding="sm">
              <p className="text-[11px] text-[#A1A1AA]">Concluídos</p>
              <p className="mt-1 tabular-nums text-xl font-bold text-[#CDFA48]">
                {data.summary.completedWorkouts}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-[11px] text-[#A1A1AA]">Parciais</p>
              <p className="mt-1 tabular-nums text-xl font-bold text-[#F5F5F5]">
                {data.summary.partialWorkouts}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-[11px] text-[#A1A1AA]">Volume total</p>
              <p className="mt-1 tabular-nums text-xl font-bold text-[#F5F5F5]">
                {Math.round(data.summary.totalVolumeKg)} kg
              </p>
            </Card>
          </div>

          {/* Filtro de período */}
          <div className="flex flex-wrap gap-2">
            {[
              { days: 30, label: "30 dias" },
              { days: 90, label: "90 dias" },
              { days: 365, label: "12 meses" },
              { days: 0, label: "Tudo" },
            ].map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => setPeriodDays(p.days)}
                className={`min-h-[38px] rounded-[10px] border px-3 text-xs font-medium ${
                  periodDays === p.days
                    ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                    : "border-white/10 bg-[#171717] text-[#A1A1AA]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Frequência semanal real */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                <BarChart3 className="h-4 w-4 text-[#CDFA48]" />
                Frequência de treinos por semana
              </h2>
            </div>

            {data.weeklyFrequency.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">
                Sem treinos encerrados no período selecionado para calcular frequência.
              </p>
            ) : (
              <div className="flex items-end gap-2 pt-2">
                {data.weeklyFrequency.slice(-8).map((w) => {
                  const barHeight = Math.min(84, Math.max(18, w.count * 16));
                  return (
                    <div
                      key={w.weekStart}
                      className="flex flex-1 flex-col items-center gap-1"
                    >
                      <span className="tabular-nums text-[11px] font-bold text-[#F5F5F5]">
                        {w.count}
                      </span>
                      <div
                        style={{ height: `${barHeight}px` }}
                        className="w-full max-w-[28px] rounded-t-[8px] bg-[#CDFA48]"
                      />
                      <span className="tabular-nums text-[10px] text-[#A1A1AA]">
                        {w.weekLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Filtro por exercício (separado por equipamento) */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                <TrendingUp className="h-4 w-4 text-[#CDFA48]" />
                Evolução por exercício
              </h2>
              <Badge tone="neutral">Mesmo aparelho</Badge>
            </div>

            {data.trackedExercises.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">
                Registre pelo menos uma série concluída para iniciar o acompanhamento por exercício.
              </p>
            ) : (
              <>
                <select
                  aria-label="Selecionar exercício para análise"
                  value={selectedKey}
                  onChange={(e) => setSelectedKey(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                >
                  {data.trackedExercises.map((ex) => (
                    <option key={ex.exerciseKey} value={ex.exerciseKey}>
                      {ex.exerciseName} ({ex.equipment}) — {ex.sessionsCount} sessão(ões)
                    </option>
                  ))}
                </select>

                {data.selectedSeries && (
                  <>
                    {!data.selectedSeries.hasEnoughData ? (
                      <div className="rounded-[14px] border border-white/10 bg-[#242424] p-4 text-xs leading-relaxed text-[#A1A1AA]">
                        <p className="font-semibold text-[#F5F5F5]">
                          Dados insuficientes para curva de evolução
                        </p>
                        <p className="mt-1">
                          Este exercício possui apenas{" "}
                          {data.selectedSeries.points.length} registro neste período. Conclua pelo menos 2 sessões diferentes com {data.selectedSeries.equipment} para exibir a comparação real.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        <div className="rounded-[14px] bg-[#242424] p-3.5">
                          <p className="mb-2 text-xs font-medium text-[#A1A1AA]">
                            Carga máxima por sessão ({data.selectedSeries.unit})
                          </p>
                          <SimpleSparkChart
                            points={data.selectedSeries.points}
                            valueKey="maxLoadKg"
                            unit="kg"
                            color="#CDFA48"
                          />
                        </div>

                        <div className="rounded-[14px] bg-[#242424] p-3.5">
                          <p className="mb-2 text-xs font-medium text-[#A1A1AA]">
                            Total de repetições realizadas por sessão
                          </p>
                          <SimpleSparkChart
                            points={data.selectedSeries.points}
                            valueKey="totalReps"
                            unit=""
                            color="#38bdf8"
                          />
                        </div>

                        <div className="rounded-[14px] bg-[#242424] p-3.5">
                          <p className="mb-2 text-xs font-medium text-[#A1A1AA]">
                            Volume calculado (carga × repetições)
                          </p>
                          <SimpleSparkChart
                            points={data.selectedSeries.points}
                            valueKey="volumeKg"
                            unit="kg"
                            color="#34d399"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </Card>

          {/* Documentação transparente das métricas */}
          <Card padding="sm">
            <div className="flex items-start gap-2 text-[11px] leading-relaxed text-[#A1A1AA]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
              <p>
                Métricas calculadas exclusivamente a partir das séries concluídas no banco de dados. Cargas são comparadas estritamente dentro do mesmo exercício e equipamento (em kg), sem estimativas fictícias quando há menos de 2 sessões registradas.
              </p>
            </div>
          </Card>
            </div>
          )}
        </div>
      )}
    </StudentShell>
  );
}
