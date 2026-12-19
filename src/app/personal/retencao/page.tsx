"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  HeartHandshake,
  Info,
  MessageSquarePlus,
  Settings2,
} from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { TrainerAuthPrompt } from "@/components/trainer/TrainerAuthGate";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import type {
  RetentionAlertCategory,
  RetentionClassification,
  RetentionConfigDTO,
  TrainerRetentionDashboardData,
} from "@/modules/retention/service";

const CATEGORY_FILTERS: Array<{ id: "ALL" | RetentionAlertCategory; label: string }> = [
  { id: "ALL", label: "Todos" },
  { id: "NO_RECENT_ACCESS", label: "Sem acesso" },
  { id: "NO_RECENT_WORKOUT_LOG", label: "Sem treino" },
  { id: "LOW_WEEKLY_FREQUENCY", label: "Baixa frequência" },
  { id: "PLAN_EXPIRING", label: "Ficha vencendo" },
  { id: "PLAN_EXPIRED", label: "Ficha vencida" },
  { id: "ASSESSMENT_OVERDUE", label: "Avaliação pendente" },
  { id: "GOAL_NOT_MET", label: "Meta abaixo" },
  { id: "STUDENT_RETURNED", label: "Retornaram" },
];

const CLASS_BADGES: Record<RetentionClassification, { label: string; cls: string }> = {
  GREEN: {
    label: "Verde · Regular",
    cls: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
  },
  YELLOW: {
    label: "Amarelo · Atenção",
    cls: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  },
  RED: {
    label: "Vermelho · Prioritário",
    cls: "border-rose-400/40 bg-rose-500/15 text-rose-200",
  },
};

export default function PersonalRetentionPage() {
  const [data, setData] = useState<TrainerRetentionDashboardData | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [filterCategory, setFilterCategory] = useState<"ALL" | RetentionAlertCategory>("ALL");
  const [filterClass, setFilterClass] = useState<"ALL" | RetentionClassification>("ALL");
  const [showConfig, setShowConfig] = useState(false);
  const [configDraft, setConfigDraft] = useState<RetentionConfigDTO | null>(null);

  // Follow-up inline
  const [followUpStudentId, setFollowUpStudentId] = useState<string | null>(null);
  const [followUpChannel, setFollowUpChannel] = useState("WhatsApp");
  const [followUpCategory, setFollowUpCategory] = useState("Acompanhamento de rotina");
  const [followUpSummary, setFollowUpSummary] = useState("");
  const [followUpOutcome, setFollowUpOutcome] = useState("");
  const [followUpInternalNotes, setFollowUpInternalNotes] = useState("");
  const [followUpNextActionDate, setFollowUpNextActionDate] = useState("");

  const loadRetention = useCallback(async () => {
    try {
      const res = await fetch("/api/trainer/retention", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) throw new Error("Falha ao carregar inteligência de retenção.");
      const json = (await res.json()) as TrainerRetentionDashboardData;
      setNeedsAuth(false);
      setError(null);
      setData(json);
      setConfigDraft(json.config);
    } catch {
      setError("Não foi possível carregar os indicadores de retenção.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadRetention();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadRetention]);

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!configDraft) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/trainer/retention", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(configDraft),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Falha ao atualizar regras.");
        return;
      }
      setData(json);
      setConfigDraft(json.config);
      setShowConfig(false);
      setFeedback("Regras e limites de monitoramento salvos.");
    } finally {
      setSaving(false);
    }
  }

  async function handleResolveAlert(
    studentId: string,
    category: string,
    eventKey: string,
  ) {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/trainer/retention/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          category,
          eventKey,
          note: "Marcado como tratado no painel de retenção.",
        }),
      });
      if (!res.ok) {
        setError("Não foi possível marcar o alerta como tratado.");
        return;
      }
      const json = (await res.json()) as { dashboard: TrainerRetentionDashboardData };
      setData(json.dashboard);
      setFeedback("Alerta marcado como tratado (não será duplicado para este evento).");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!followUpStudentId || !followUpSummary.trim()) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/trainer/retention/follow-ups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: followUpStudentId,
          category: followUpCategory,
          channel: followUpChannel,
          summary: followUpSummary.trim(),
          outcome: followUpOutcome.trim() || null,
          internalNotes: followUpInternalNotes.trim() || null,
          nextActionDate: followUpNextActionDate || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Falha ao salvar acompanhamento.");
        return;
      }
      setData(json.dashboard);
      setFollowUpStudentId(null);
      setFollowUpSummary("");
      setFollowUpOutcome("");
      setFollowUpInternalNotes("");
      setFollowUpNextActionDate("");
      setFeedback("Acompanhamento registrado no histórico do aluno.");
    } finally {
      setSaving(false);
    }
  }

  const filteredStudents =
    data?.students.filter((st) => {
      if (filterClass !== "ALL" && st.classification !== filterClass) return false;
      if (filterCategory === "ALL") return true;
      return st.alerts.some((a) => a.category === filterCategory);
    }) ?? [];

  const maxTrend = Math.max(
    1,
    ...(data?.activityTrend.map((p) => p.total) ?? [1]),
  );

  return (
    <TrainerShell
      title="Inteligência de Retenção"
      subtitle="Regras transparentes, classificação Verde/Amarelo/Vermelho e acompanhamento"
      action={
        <Button
          type="button"
          variant="outline"
          onClick={() => setShowConfig((v) => !v)}
        >
          <Settings2 className="h-4 w-4" />
          Regras
        </Button>
      }
    >
      {needsAuth ? (
        <TrainerAuthPrompt onAuthenticated={loadRetention} />
      ) : (
        <div className="space-y-6">
          {error && (
            <Card className="border-rose-400/30 bg-rose-500/10 py-3 text-sm text-rose-200">
              {error}
            </Card>
          )}
          {feedback && (
            <Card className="border-emerald-400/30 bg-emerald-500/10 py-2.5 text-sm text-emerald-200">
              {feedback}
            </Card>
          )}

          {loading && !data ? (
            <Card className="py-12 text-center text-sm text-[#A1A1AA]">
              Analisando indicadores de retenção...
            </Card>
          ) : data ? (
            <>
              {/* Nota de metodologia objetiva */}
              <Card className="flex items-start gap-2.5 border-white/10 bg-[#141414] py-3 text-xs text-[#A1A1AA]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
                <span>{data.methodologyNote}</span>
              </Card>

              {/* KPIs executivos */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Card>
                  <p className="text-xs text-[#A1A1AA]">Alunos ativos</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-[#F5F5F5]">
                    {data.summary.totalActiveStudents}
                  </p>
                </Card>
                <Card>
                  <p className="text-xs text-[#A1A1AA]">Adesão média (7d)</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-[#CDFA48]">
                    {data.summary.averageAdherencePercent}%
                  </p>
                </Card>
                <Card>
                  <p className="text-xs text-[#A1A1AA]">Inativos / Baixa freq.</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-amber-300">
                    {data.summary.inactiveStudents} / {data.summary.lowFrequencyStudents}
                  </p>
                </Card>
                <Card>
                  <p className="text-xs text-[#A1A1AA]">Avaliações / Retornaram</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-300">
                    {data.summary.pendingAssessmentsStudents} / {data.summary.returnedStudents}
                  </p>
                </Card>
              </div>

              {/* Gráfico 30 dias + Fotos compartilhadas (inspirado na ref 3) */}
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="space-y-3 lg:col-span-2">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                      <Activity className="h-4 w-4 text-[#CDFA48]" />
                      Atividade registrada (últimos 30 dias)
                    </h2>
                    <span className="text-xs text-[#A1A1AA]">
                      Musculação + Corrida
                    </span>
                  </div>
                  <div className="flex h-36 items-end gap-1 rounded-xl border border-white/6 bg-[#0f0f0f] p-3">
                    {data.activityTrend.map((point) => {
                      const heightPct = Math.max(4, Math.round((point.total / maxTrend) * 100));
                      return (
                        <div
                          key={point.date}
                          title={`${point.date}: ${point.workouts} treino(s), ${point.runs} corrida(s)`}
                          className="flex flex-1 flex-col items-center justify-end h-full"
                        >
                          <div
                            className={`w-full rounded-t-[4px] transition-all ${
                              point.total > 0 ? "bg-[#CDFA48]" : "bg-white/8"
                            }`}
                            style={{ height: `${point.total > 0 ? heightPct : 4}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-[10px] text-[#A1A1AA]">
                    <span>{data.activityTrend[0]?.date}</span>
                    <span>{data.activityTrend[data.activityTrend.length - 1]?.date}</span>
                  </div>
                </Card>

                <Card className="space-y-3">
                  <h2 className="text-sm font-semibold text-[#F5F5F5]">
                    Fotos compartilhadas recentes
                  </h2>
                  {data.recentSharedPhotos.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#A1A1AA]">
                      Apenas fotos autorizadas pelos alunos aparecem aqui.
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {data.recentSharedPhotos.map((ph) => (
                        <Link
                          key={ph.id}
                          href={`/personal/alunos/${ph.studentId}`}
                          className="group relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-[#090909]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={ph.url}
                            alt={`${ph.studentName} ${ph.pose}`}
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                          <span className="absolute inset-x-0 bottom-0 truncate bg-black/70 px-1 py-0.5 text-[9px] text-white">
                            {ph.studentName.split(" ")[0]}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              {/* Configuração individual de regras */}
              {showConfig && configDraft && (
                <Card className="space-y-4 border-[#CDFA48]/30">
                  <h2 className="text-base font-semibold text-[#F5F5F5]">
                    Configuração das regras de retenção
                  </h2>
                  <form onSubmit={handleSaveConfig} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <Input
                        label="Dias sem acesso"
                        type="number"
                        value={String(configDraft.daysWithoutAccessAlert)}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            daysWithoutAccessAlert: Number(e.target.value) || 5,
                          })
                        }
                      />
                      <Input
                        label="Dias sem treino"
                        type="number"
                        value={String(configDraft.daysWithoutWorkoutAlert)}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            daysWithoutWorkoutAlert: Number(e.target.value) || 4,
                          })
                        }
                      />
                      <Input
                        label="Mín. treinos/semana"
                        type="number"
                        value={String(configDraft.lowFrequencyMinPerWeek)}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            lowFrequencyMinPerWeek: Number(e.target.value) || 2,
                          })
                        }
                      />
                      <Input
                        label="Dias p/ vencer ficha"
                        type="number"
                        value={String(configDraft.planExpiringDaysAhead)}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            planExpiringDaysAhead: Number(e.target.value) || 7,
                          })
                        }
                      />
                      <Input
                        label="Dias p/ avaliação atrasada"
                        type="number"
                        value={String(configDraft.assessmentOverdueDays)}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            assessmentOverdueDays: Number(e.target.value) || 30,
                          })
                        }
                      />
                      <Input
                        label="Janela de retorno (dias)"
                        type="number"
                        value={String(configDraft.inactivityReturnDays)}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            inactivityReturnDays: Number(e.target.value) || 7,
                          })
                        }
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        { key: "ruleNoAccessEnabled" as const, label: "Sem acesso" },
                        { key: "ruleNoWorkoutEnabled" as const, label: "Sem treino" },
                        { key: "ruleLowFrequencyEnabled" as const, label: "Baixa frequência" },
                        { key: "rulePlanExpiringEnabled" as const, label: "Vencimento de ficha" },
                        { key: "ruleAssessmentOverdueEnabled" as const, label: "Avaliação pendente" },
                        { key: "ruleConsultationMissedEnabled" as const, label: "Consulta sem retorno" },
                        { key: "ruleGoalMissedEnabled" as const, label: "Meta abaixo do previsto" },
                        { key: "ruleReturnedEnabled" as const, label: "Retorno aos treinos" },
                      ].map((rule) => (
                        <label
                          key={rule.key}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-[#171717] px-3 py-2 text-xs text-[#F5F5F5]"
                        >
                          <span>{rule.label}</span>
                          <input
                            type="checkbox"
                            checked={configDraft[rule.key]}
                            onChange={(e) =>
                              setConfigDraft({
                                ...configDraft,
                                [rule.key]: e.target.checked,
                              })
                            }
                            className="h-4 w-4 accent-[#CDFA48]"
                          />
                        </label>
                      ))}
                    </div>

                    <Button type="submit" loading={saving}>
                      Salvar regras
                    </Button>
                  </form>
                </Card>
              )}

              {/* Filtros Verde / Amarelo / Vermelho + Categoria */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  {(["ALL", "RED", "YELLOW", "GREEN"] as const).map((cls) => (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => setFilterClass(cls)}
                      className={`min-h-[34px] rounded-full border px-3 text-xs font-semibold ${
                        filterClass === cls
                          ? "border-[#CDFA48] bg-[#CDFA48] text-[#090909]"
                          : "border-white/10 bg-[#171717] text-[#A1A1AA]"
                      }`}
                    >
                      {cls === "ALL"
                        ? `Todos (${data.students.length})`
                        : cls === "RED"
                          ? `Vermelho (${data.summary.countsByClassification.RED})`
                          : cls === "YELLOW"
                            ? `Amarelo (${data.summary.countsByClassification.YELLOW})`
                            : `Verde (${data.summary.countsByClassification.GREEN})`}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_FILTERS.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setFilterCategory(cat.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                        filterCategory === cat.id
                          ? "border-sky-400 bg-sky-500/15 text-sky-200"
                          : "border-white/8 bg-[#171717] text-[#A1A1AA]"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lista de Alunos */}
              <div className="space-y-3">
                {filteredStudents.map((student) => {
                  const classBadge = CLASS_BADGES[student.classification];
                  const isOpenFollowUp = followUpStudentId === student.studentId;
                  return (
                    <Card key={student.studentId} className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/personal/alunos/${student.studentId}`}
                              className="text-base font-bold text-[#F5F5F5] hover:text-[#CDFA48]"
                            >
                              {student.name}
                            </Link>
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${classBadge.cls}`}
                            >
                              {classBadge.label}
                            </span>
                            <Badge tone="neutral">Adesão {student.adherencePercent}%</Badge>
                          </div>
                          <p className="text-xs text-[#A1A1AA]">
                            Motivo: <strong className="text-[#E4E4E7]">{student.classificationReason}</strong>
                          </p>
                          <p className="text-[11px] text-[#A1A1AA]">
                            Último acesso: {student.daysSinceAccess !== null ? `há ${student.daysSinceAccess}d` : "nunca"} ·
                            Último treino: {student.daysSinceLog !== null ? `há ${student.daysSinceLog}d` : "sem registro"} ·
                            {student.sessionsLast7Days} registro(s)/7d
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              setFollowUpStudentId(isOpenFollowUp ? null : student.studentId)
                            }
                          >
                            <MessageSquarePlus className="h-4 w-4" />
                            Registrar contato
                          </Button>
                          <Link
                            href={`/personal/alunos/${student.studentId}`}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#242424] px-3 text-xs font-medium text-[#F5F5F5]"
                          >
                            <ClipboardCheck className="h-4 w-4 text-[#CDFA48]" />
                            Reagendar / Ficha
                          </Link>
                        </div>
                      </div>

                      {student.alerts.length > 0 && (
                        <div className="space-y-1.5">
                          {student.alerts.map((al) => (
                            <div
                              key={al.eventKey}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#0f0f0f] px-3 py-2 text-xs"
                            >
                              <div className="flex items-start gap-2">
                                {al.severity === "positive" ? (
                                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                ) : (
                                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                                )}
                                <div>
                                  <p className="font-semibold text-[#F5F5F5]">{al.label}</p>
                                  <p className="text-[#A1A1AA]">{al.detail}</p>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  void handleResolveAlert(
                                    student.studentId,
                                    al.category,
                                    al.eventKey,
                                  )
                                }
                                className="shrink-0 rounded-lg border border-white/10 bg-[#242424] px-2.5 py-1 text-[11px] font-medium text-[#CDFA48] hover:bg-[#2c2c2c]"
                              >
                                Marcar tratado
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {isOpenFollowUp && (
                        <form
                          onSubmit={handleSubmitFollowUp}
                          className="space-y-2.5 rounded-xl border border-[#CDFA48]/25 bg-[#121212] p-3"
                        >
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <Input
                              label="Canal"
                              value={followUpChannel}
                              onChange={(e) => setFollowUpChannel(e.target.value)}
                            />
                            <Input
                              label="Categoria"
                              value={followUpCategory}
                              onChange={(e) => setFollowUpCategory(e.target.value)}
                            />
                            <Input
                              label="Próximo acompanhamento"
                              type="date"
                              value={followUpNextActionDate}
                              onChange={(e) => setFollowUpNextActionDate(e.target.value)}
                            />
                          </div>
                          <Input
                            label="Resumo do contato"
                            value={followUpSummary}
                            onChange={(e) => setFollowUpSummary(e.target.value)}
                            placeholder="Ex.: Conversa sobre adaptação da rotina semanal"
                            required
                          />
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Input
                              label="Retorno / Resultado"
                              value={followUpOutcome}
                              onChange={(e) => setFollowUpOutcome(e.target.value)}
                            />
                            <Input
                              label="Anotações internas"
                              value={followUpInternalNotes}
                              onChange={(e) => setFollowUpInternalNotes(e.target.value)}
                            />
                          </div>
                          <Button type="submit" loading={saving}>
                            Salvar acompanhamento
                          </Button>
                        </form>
                      )}
                    </Card>
                  );
                })}
              </div>

              {/* Histórico recente de acompanhamentos */}
              {data.recentFollowUps.length > 0 && (
                <Card className="space-y-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                    <HeartHandshake className="h-4 w-4 text-[#CDFA48]" />
                    Histórico de acompanhamentos
                  </h2>
                  <div className="space-y-2">
                    {data.recentFollowUps.slice(0, 10).map((f) => (
                      <div
                        key={f.id}
                        className="rounded-xl border border-white/6 bg-[#0f0f0f] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#F5F5F5]">
                            {f.studentName} · {f.channel}
                          </span>
                          <span className="text-[#A1A1AA]">
                            {new Date(f.createdAt).toLocaleDateString("pt-BR")}
                          </span>
                        </div>
                        <p className="mt-1 text-[#D4D4D8]">{f.summary}</p>
                        {f.internalNotes && (
                          <p className="mt-0.5 text-[#A1A1AA]">Nota interna: {f.internalNotes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </>
          ) : null}
        </div>
      )}
    </TrainerShell>
  );
}
