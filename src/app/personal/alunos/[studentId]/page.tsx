"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardPlus,
  Copy,
  Download,
  Edit3,
  Send,
  TrendingUp,
} from "lucide-react";
import {
  buildProtocolHistoryCsv,
  type ProtocolHistoryReport,
} from "@/modules/workouts/protocol-history";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { TrainerAuthPrompt } from "@/components/trainer/TrainerAuthGate";
import { StudentAssessmentManager } from "@/components/trainer/StudentAssessmentManager";
import { StudentCheckInsAndHydrationCard } from "@/components/trainer/StudentCheckInsAndHydrationCard";
import { StudentRunningScheduleCard } from "@/components/trainer/StudentRunningScheduleCard";
import { StudentActivitiesSection } from "@/components/trainer/StudentActivitiesSection";
import { ProBodyEvolutionCard } from "@/components/shared/ProBodyEvolutionCard";
import { ForcaProCard } from "@/components/forca/ForcaProCard";
import { RaioXCard } from "@/components/shared/RaioXCard";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface StudentDetailResponse {
  canSeeWeight: boolean;
  linkStatus: "ACTIVE" | "PAUSED" | "ARCHIVED";
  student: {
    id: string;
    goal: string | null;
    heightCm: number | null;
    weightKg: number | null;
    notes: string | null;
    user: { id: string; name: string; email: string; isActive: boolean };
    workoutPlans: Array<{
      id: string;
      name: string;
      goal: string | null;
      status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
      version: number;
      isActive: boolean;
      publishedAt: string | null;
      endsAt: string | null;
      days: Array<{ id: string; label: string; name: string; exercises: Array<unknown> }>;
    }>;
    workoutSessions: Array<{
      id: string;
      status: string;
      startedAt: string;
      finishedAt: string | null;
      durationSeconds: number | null;
      totalVolumeKg: number | null;
      day: { label: string; name: string } | null;
    }>;
    feedbacks: Array<{
      id: string;
      perceivedEffort: number;
      difficultyRating?: "TOO_EASY" | "ADEQUATE" | "TOO_HARD" | null;
      mood: string;
      painReported: boolean;
      comment: string | null;
      createdAt: string;
    }>;
  };
  workoutStats?: { completedCount: number; partialCount: number };
  weeklyFrequency?: Array<{ weekStart: string; weekLabel: string; count: number }>;
  loadProgression: Array<{
    exerciseKey: string;
    exerciseName: string;
    points: Array<{ date: string; maxLoadKg: number; totalVolumeKg: number }>;
  }>;
  protocolReport?: ProtocolHistoryReport;
}

export default function PersonalStudentDetailPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = use(params);
  const [detail, setDetail] = useState<StudentDetailResponse | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [selectedReportExKey, setSelectedReportExKey] = useState<string>("");

  const loadDetail = useCallback(async () => {
    const res = await fetch(`/api/trainer/students/${studentId}`, {
      cache: "no-store",
    });
    if (res.status === 401) {
      setNeedsAuth(true);
      setLoading(false);
      return;
    }
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? "Não foi possível carregar o aluno.");
      setLoading(false);
      return;
    }
    const json = (await res.json()) as StudentDetailResponse;
    setDetail(json);
    setNeedsAuth(false);
    setName(json.student.user.name);
    setGoal(json.student.goal ?? "");
    setWeightKg(json.student.weightKg ? String(json.student.weightKg) : "");
    setHeightCm(json.student.heightCm ? String(json.student.heightCm) : "");
    setNotes(json.student.notes ?? "");
    setLoading(false);
  }, [studentId]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/trainer/students/${studentId}`, { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setNeedsAuth(true);
          return;
        }
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          setError(d.error ?? "Não foi possível carregar o aluno.");
          return;
        }
        const json = (await res.json()) as StudentDetailResponse;
        if (!cancelled) {
          setDetail(json);
          setNeedsAuth(false);
          setName(json.student.user.name);
          setGoal(json.student.goal ?? "");
          setWeightKg(json.student.weightKg ? String(json.student.weightKg) : "");
          setHeightCm(json.student.heightCm ? String(json.student.heightCm) : "");
          setNotes(json.student.notes ?? "");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    try {
      const res = await fetch(`/api/trainer/students/${studentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          goal: goal || null,
          ...(detail?.canSeeWeight ? { weightKg: weightKg ? Number(weightKg) : null } : {}),
          heightCm: heightCm ? Number(heightCm) : null,
          notes: notes || null,
        }),
      });
      if (res.ok) {
        setSaveMsg("Dados atualizados.");
        await loadDetail();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleLink() {
    if (!detail) return;
    const nextStatus = detail.linkStatus === "ACTIVE" ? "PAUSED" : "ACTIVE";
    await fetch(`/api/trainer/students/${studentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linkStatus: nextStatus }),
    });
    await loadDetail();
  }

  async function handlePublishPlan(planId: string) {
    await fetch(`/api/trainer/plans/${planId}/publish`, { method: "POST" });
    await loadDetail();
  }

  async function handleDuplicatePlan(planId: string) {
    await fetch(`/api/trainer/plans/${planId}/duplicate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetStudentId: studentId }),
    });
    await loadDetail();
  }

  return (
    <TrainerShell
      title={detail ? detail.student.user.name : "Detalhes do Aluno"}
      subtitle={detail ? detail.student.user.email : "Fichas, evolução e feedbacks"}
      action={
        <Link
          href={`/personal/fichas/nova?studentId=${studentId}`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[#CDFA48] px-4 text-sm font-semibold text-[#090909]"
        >
          <ClipboardPlus className="h-4 w-4" />
          Nova ficha
        </Link>
      }
    >
      <div className="mb-4">
        <Link
          href="/personal/alunos"
          className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para alunos
        </Link>
      </div>

      {needsAuth && <TrainerAuthPrompt onAuthenticated={loadDetail} />}
      {error && <Card className="text-sm text-red-400">{error}</Card>}
      {loading && !detail && !needsAuth && !error && (
        <Card className="h-48 animate-pulse" />
      )}

      {detail && (
        <div className="space-y-6">
          <RaioXCard role="TRAINER" studentId={studentId} />
          <ForcaProCard role="TRAINER" studentId={studentId} />

          {/* Dados e Status do Vínculo */}
          <Card padding="lg">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-semibold text-[#F5F5F5]">
                  Cadastro e vínculo
                </h2>
                <Badge tone={detail.linkStatus === "ACTIVE" ? "success" : "warning"}>
                  {detail.linkStatus === "ACTIVE" ? "Vínculo ativo" : "Vínculo pausado"}
                </Badge>
              </div>
              <Button variant="outline" onClick={handleToggleLink}>
                {detail.linkStatus === "ACTIVE" ? "Desativar / Pausar" : "Ativar vínculo"}
              </Button>
            </div>

            <form onSubmit={handleSaveProfile} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Nome"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Input
                label="Objetivo"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
              />
              <Input
                label={detail.canSeeWeight ? "Peso (kg)" : "Peso (não liberado pelo aluno)"}
                disabled={!detail.canSeeWeight}
                type="number"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
              />
              <Input
                label="Altura (cm)"
                type="number"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
              />
              <div className="sm:col-span-2 lg:col-span-4">
                <Input
                  label="Observações clínicas / técnicas"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex items-center gap-3">
                <Button type="submit" loading={saving}>
                  Salvar alterações
                </Button>
                {saveMsg && (
                  <span className="flex items-center gap-1 text-xs text-[#CDFA48]">
                    <CheckCircle2 className="h-4 w-4" />
                    {saveMsg}
                  </span>
                )}
              </div>
            </form>
          </Card>

          {/* Fichas do Aluno */}
          <Card padding="lg">
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Fichas de treino (atual e rascunhos)
            </h2>
            {detail.student.workoutPlans.length === 0 ? (
              <p className="mt-3 text-sm text-[#A1A1AA]">
                Nenhuma ficha criada para este aluno ainda.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {detail.student.workoutPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[#242424] p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-[#F5F5F5]">
                          {plan.name}
                        </p>
                        <Badge
                          tone={
                            plan.status === "PUBLISHED" && plan.isActive
                              ? "accent"
                              : plan.status === "DRAFT"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {plan.status === "PUBLISHED" && plan.isActive
                            ? `Ativa · v${plan.version}`
                            : plan.status === "DRAFT"
                              ? "Rascunho"
                              : `Anterior · v${plan.version}`}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#A1A1AA]">
                        {plan.days.length} divisão(ões) ·{" "}
                        {plan.days.map((d) => d.label).join(", ")}
                        {plan.publishedAt
                          ? ` · Publicada em ${new Date(plan.publishedAt).toLocaleDateString("pt-BR")}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/personal/fichas/${plan.id}/editar`}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[12px] border border-white/10 bg-[#171717] px-3 text-xs font-medium text-[#F5F5F5]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Editar
                      </Link>
                      <Button
                        variant="secondary"
                        onClick={() => handleDuplicatePlan(plan.id)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Duplicar
                      </Button>
                      {plan.status !== "PUBLISHED" || !plan.isActive ? (
                        <Button onClick={() => handlePublishPlan(plan.id)}>
                          <Send className="h-3.5 w-3.5" />
                          Publicar
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Evolução de Cargas & Histórico / Feedbacks */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card padding="lg">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#CDFA48]" />
                <h2 className="text-base font-semibold text-[#F5F5F5]">
                  Evolução de cargas (SetLog)
                </h2>
              </div>
              {detail.loadProgression.length === 0 ? (
                <p className="mt-3 text-sm text-[#A1A1AA]">
                  Sem séries concluídas registradas para calcular evolução.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {detail.loadProgression.slice(0, 6).map((prog) => {
                    const last = prog.points[prog.points.length - 1];
                    const first = prog.points[0];
                    const diff = last.maxLoadKg - first.maxLoadKg;
                    return (
                      <div
                        key={prog.exerciseKey}
                        className="flex items-center justify-between rounded-[12px] bg-[#242424] px-3.5 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#F5F5F5]">
                            {prog.exerciseName}
                          </p>
                          <p className="text-xs text-[#A1A1AA]">
                            {prog.points.length} sessão(ões) registrada(s)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="tabular-nums text-sm font-bold text-[#CDFA48]">
                            {last.maxLoadKg} kg
                          </p>
                          <p className="tabular-nums text-[11px] text-[#A1A1AA]">
                            {diff >= 0 ? `+${diff}` : diff} kg no período
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card padding="lg">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#F5F5F5]">
                  Histórico, frequência e feedbacks
                </h2>
                {detail.workoutStats && (
                  <span className="tabular-nums text-xs text-[#A1A1AA]">
                    {detail.workoutStats.completedCount} completos ·{" "}
                    {detail.workoutStats.partialCount} parciais
                  </span>
                )}
              </div>

              {detail.weeklyFrequency && detail.weeklyFrequency.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {detail.weeklyFrequency.slice(-6).map((w) => (
                    <span
                      key={w.weekStart}
                      className="rounded-[10px] bg-[#242424] px-2.5 py-1 tabular-nums text-xs text-[#F5F5F5]"
                    >
                      Sem. {w.weekLabel}: <strong className="text-[#CDFA48]">{w.count}x</strong>
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-4 space-y-2.5">
                {detail.student.workoutSessions.slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    className="rounded-[12px] bg-[#242424] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#F5F5F5]">
                        {s.day?.label ?? "Treino"} · {s.day?.name ?? ""}
                      </span>
                      <span className="text-[#A1A1AA]">
                        {new Date(s.startedAt).toLocaleDateString("pt-BR")}
                      </span>
                    </div>
                    <p className="mt-1 text-[#A1A1AA]">
                      Status:{" "}
                      {s.status === "COMPLETED"
                        ? "Concluído"
                        : s.status === "PARTIALLY_COMPLETED"
                          ? "Encerrado parcial"
                          : s.status}{" "}
                      · Volume: {Math.round(s.totalVolumeKg ?? 0)} kg
                    </p>
                  </div>
                ))}

                {detail.student.feedbacks.map((fb) => (
                  <div
                    key={fb.id}
                    className="rounded-[12px] border border-white/[0.06] bg-[#090909] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#CDFA48]">
                        {fb.difficultyRating === "TOO_EASY"
                          ? "Muito fácil"
                          : fb.difficultyRating === "ADEQUATE"
                            ? "Adequado"
                            : fb.difficultyRating === "TOO_HARD"
                              ? "Muito difícil"
                              : `RPE ${fb.perceivedEffort}/10`}{" "}
                        · {fb.mood}
                      </span>
                      {fb.painReported && (
                        <Badge tone="danger">Dor relatada</Badge>
                      )}
                    </div>
                    {fb.comment && (
                      <p className="mt-1 text-[#A1A1AA]">{fb.comment}</p>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            {detail.protocolReport && (
              <Card padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#F5F5F5]">
                      Relatório de Cargas e Protocolo
                    </h2>
                    <p className="text-xs text-[#A1A1AA]">
                      Prescrito × realizado, frequência semanal e evolução por série
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      if (!detail.protocolReport) return;
                      const csv = buildProtocolHistoryCsv(detail.protocolReport);
                      const blob = new Blob([csv], {
                        type: "text/csv;charset=utf-8;",
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `relatorio-cargas-${studentId}.csv`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <Download className="h-4 w-4" />
                    Exportar CSV
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
                  <div className="rounded-[12px] bg-[#242424] p-3">
                    <p className="text-[#A1A1AA]">Sessões</p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-[#F5F5F5]">
                      {detail.protocolReport.prescriptionVsExecution.completedSessions} compl. /{" "}
                      {detail.protocolReport.prescriptionVsExecution.partialSessions} parc.
                    </p>
                  </div>
                  <div className="rounded-[12px] bg-[#242424] p-3">
                    <p className="text-[#A1A1AA]">Séries</p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-[#CDFA48]">
                      {detail.protocolReport.prescriptionVsExecution.completedSetsTotal}/
                      {detail.protocolReport.prescriptionVsExecution.prescribedSetsTotal}
                    </p>
                  </div>
                  <div className="rounded-[12px] bg-[#242424] p-3">
                    <p className="text-[#A1A1AA]">Ex. parciais/pulados</p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-[#F5F5F5]">
                      {detail.protocolReport.prescriptionVsExecution.partialExercisesTotal} /{" "}
                      {detail.protocolReport.prescriptionVsExecution.skippedExercisesTotal}
                    </p>
                  </div>
                  <div className="rounded-[12px] bg-[#242424] p-3">
                    <p className="text-[#A1A1AA]">Volume comparável</p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-[#F5F5F5]">
                      {Math.round(
                        detail.protocolReport.prescriptionVsExecution.comparableVolumeKg,
                      ).toLocaleString("pt-BR")}{" "}
                      kg
                    </p>
                  </div>
                </div>

                {detail.protocolReport.exerciseProgressions.length > 0 && (() => {
                  const progs = detail.protocolReport!.exerciseProgressions;
                  const activeProg =
                    progs.find((p) => p.exerciseKey === selectedReportExKey) ?? progs[0];
                  return (
                    <div className="space-y-2.5">
                      <select
                        value={activeProg.exerciseKey}
                        onChange={(e) => setSelectedReportExKey(e.target.value)}
                        className="min-h-[42px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-xs text-[#F5F5F5]"
                      >
                        {progs.map((p) => (
                          <option key={p.exerciseKey} value={p.exerciseKey}>
                            {p.exerciseName} ({p.equipment}) — {p.sessionsCount} sessão(ões)
                          </option>
                        ))}
                      </select>

                      <div className="overflow-x-auto rounded-[12px] border border-white/10 bg-[#171717]">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-white/10 text-[#A1A1AA]">
                            <tr>
                              <th className="px-3 py-2 font-medium">Sem.</th>
                              <th className="px-3 py-2 font-medium">Data</th>
                              <th className="px-2 py-2 text-right font-medium">Série</th>
                              <th className="px-2 py-2 text-right font-medium">Carga</th>
                              <th className="px-3 py-2 text-right font-medium">Reps</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.06] tabular-nums text-[#F5F5F5]">
                            {activeProg.sessions.flatMap((sess) =>
                              sess.sets.map((st) => (
                                <tr key={`${sess.sessionId}-${st.setNumber}`}>
                                  <td className="px-3 py-2 text-[#A1A1AA]">{sess.weekNumber}</td>
                                  <td className="px-3 py-2">
                                    {sess.date.slice(8, 10)}/{sess.date.slice(5, 7)}
                                  </td>
                                  <td className="px-2 py-2 text-right text-[#A1A1AA]">
                                    {st.setNumber}
                                  </td>
                                  <td className="px-2 py-2 text-right font-semibold text-[#CDFA48]">
                                    {st.loadKg.toLocaleString("pt-BR")} kg
                                  </td>
                                  <td className="px-3 py-2 text-right">{st.reps}</td>
                                </tr>
                              )),
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}
              </Card>
            )}

            <StudentCheckInsAndHydrationCard studentId={studentId} />
            <StudentRunningScheduleCard studentId={studentId} />
            <StudentActivitiesSection studentId={studentId} />
            <ProBodyEvolutionCard role="TRAINER" studentId={studentId} />
            <StudentAssessmentManager studentId={studentId} />
          </div>
        </div>
      )}
    </TrainerShell>
  );
}
