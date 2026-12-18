"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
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
  TrainerRetentionDashboardData,
} from "@/modules/retention/service";

const CATEGORY_FILTERS: Array<{ id: "ALL" | RetentionAlertCategory; label: string }> = [
  { id: "ALL", label: "Todos" },
  { id: "NO_RECENT_ACCESS", label: "Sem acesso" },
  { id: "NO_RECENT_WORKOUT_LOG", label: "Sem registro de treino" },
  { id: "LOW_WEEKLY_FREQUENCY", label: "Baixa frequência" },
  { id: "PLAN_EXPIRING", label: "Ficha vencendo" },
  { id: "PLAN_EXPIRED", label: "Ficha vencida" },
  { id: "ASSESSMENT_OVERDUE", label: "Avaliação atrasada" },
  { id: "REASSESSMENT_UPCOMING", label: "Reavaliação próxima" },
  { id: "CONSULTATION_NO_RETURN", label: "Consulta sem retorno" },
];

export default function PersonalRetentionPage() {
  const [data, setData] = useState<TrainerRetentionDashboardData | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [filterCategory, setFilterCategory] = useState<"ALL" | RetentionAlertCategory>("ALL");
  const [showConfig, setShowConfig] = useState(false);
  const [daysWithoutAccessAlert, setDaysWithoutAccessAlert] = useState("5");
  const [daysWithoutWorkoutAlert, setDaysWithoutWorkoutAlert] = useState("4");
  const [lowFrequencyMinPerWeek, setLowFrequencyMinPerWeek] = useState("2");
  const [planExpiringDaysAhead, setPlanExpiringDaysAhead] = useState("7");

  // Follow-up inline
  const [followUpStudentId, setFollowUpStudentId] = useState<string | null>(null);
  const [followUpChannel, setFollowUpChannel] = useState("WhatsApp");
  const [followUpCategory, setFollowUpCategory] = useState("Acompanhamento de rotina");
  const [followUpSummary, setFollowUpSummary] = useState("");
  const [followUpOutcome, setFollowUpOutcome] = useState("");

  const syncConfigInputs = useCallback((payload: TrainerRetentionDashboardData) => {
    setDaysWithoutAccessAlert(String(payload.config.daysWithoutAccessAlert));
    setDaysWithoutWorkoutAlert(String(payload.config.daysWithoutWorkoutAlert));
    setLowFrequencyMinPerWeek(String(payload.config.lowFrequencyMinPerWeek));
    setPlanExpiringDaysAhead(String(payload.config.planExpiringDaysAhead));
  }, []);

  const loadRetention = useCallback(async () => {
    try {
      const res = await fetch("/api/trainer/retention", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) throw new Error("Falha ao carregar CRM de retenção.");
      const json = (await res.json()) as TrainerRetentionDashboardData;
      setNeedsAuth(false);
      setError(null);
      setData(json);
      syncConfigInputs(json);
    } catch {
      setError("Não foi possível carregar os indicadores de retenção.");
    } finally {
      setLoading(false);
    }
  }, [syncConfigInputs]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadRetention();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadRetention]);

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/trainer/retention", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          daysWithoutAccessAlert: Number(daysWithoutAccessAlert) || 5,
          daysWithoutWorkoutAlert: Number(daysWithoutWorkoutAlert) || 4,
          lowFrequencyMinPerWeek: Number(lowFrequencyMinPerWeek) || 2,
          planExpiringDaysAhead: Number(planExpiringDaysAhead) || 7,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Falha ao atualizar parâmetros.");
        return;
      }
      setData(json);
      syncConfigInputs(json);
      setShowConfig(false);
      setFeedback("Intervalos de monitoramento atualizados.");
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
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Erro ao salvar ação de acompanhamento.");
        return;
      }
      setData(json.dashboard);
      setFollowUpStudentId(null);
      setFollowUpSummary("");
      setFollowUpOutcome("");
      setFeedback("Ação de acompanhamento registrada no histórico do aluno.");
    } finally {
      setSaving(false);
    }
  }

  const filteredStudents =
    data?.students.filter((st) =>
      filterCategory === "ALL"
        ? true
        : st.alerts.some((a) => a.category === filterCategory),
    ) ?? [];

  return (
    <TrainerShell
      title="CRM de Retenção"
      subtitle="Monitoramento objetivo baseado nos registros do aplicativo e histórico de acompanhamento"
      action={
        <Button
          type="button"
          variant="secondary"
          onClick={() => setShowConfig((prev) => !prev)}
        >
          <Settings2 className="h-4 w-4" />
          Intervalos
        </Button>
      }
    >
      {needsAuth ? (
        <TrainerAuthPrompt onAuthenticated={loadRetention} />
      ) : loading ? (
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-[18px] bg-[#171717]" />
          <div className="h-64 animate-pulse rounded-[18px] bg-[#171717]" />
        </div>
      ) : data ? (
        <div className="space-y-5">
          {error && (
            <Card className="border-red-400/30 bg-red-500/10 py-3 text-sm text-red-200">
              {error}
            </Card>
          )}
          {feedback && (
            <Card className="border-[#CDFA48]/30 bg-[#CDFA48]/10 py-3 text-sm text-[#e8ff9c]">
              {feedback}
            </Card>
          )}

          {/* Nota transparente sobre critérios e ausência de IA */}
          <Card className="border-white/10 bg-[#141414] py-3">
            <div className="flex items-start gap-2.5 text-xs text-[#A1A1AA]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
              <p>{data.methodologyNote}</p>
            </div>
          </Card>

          {/* Indicadores Resumo */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card padding="sm">
              <p className="text-xs text-[#A1A1AA]">Alunos ativos</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#F5F5F5]">
                {data.summary.totalActiveStudents}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-[#A1A1AA]">Precisam de atenção</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#CDFA48]">
                {data.summary.studentsNeedingAttention}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-[#A1A1AA]">Fichas vencendo/vencidas</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-amber-300">
                {data.summary.countsByCategory.PLAN_EXPIRING +
                  data.summary.countsByCategory.PLAN_EXPIRED}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-[#A1A1AA]">Avaliações / Consultas</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#F5F5F5]">
                {data.summary.countsByCategory.ASSESSMENT_OVERDUE +
                  data.summary.countsByCategory.REASSESSMENT_UPCOMING +
                  data.summary.countsByCategory.CONSULTATION_NO_RETURN}
              </p>
            </Card>
          </div>

          {/* Configuração de Intervalos */}
          {showConfig && (
            <Card className="space-y-4 border-[#CDFA48]/30">
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Configurar intervalos de monitoramento
              </h2>
              <form onSubmit={handleSaveConfig} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Input
                  label="Dias sem acesso"
                  type="number"
                  min={1}
                  max={90}
                  value={daysWithoutAccessAlert}
                  onChange={(e) => setDaysWithoutAccessAlert(e.target.value)}
                />
                <Input
                  label="Dias sem treino"
                  type="number"
                  min={1}
                  max={90}
                  value={daysWithoutWorkoutAlert}
                  onChange={(e) => setDaysWithoutWorkoutAlert(e.target.value)}
                />
                <Input
                  label="Mínimo treinos/sem"
                  type="number"
                  min={1}
                  max={14}
                  value={lowFrequencyMinPerWeek}
                  onChange={(e) => setLowFrequencyMinPerWeek(e.target.value)}
                />
                <Input
                  label="Aviso vencimento (d)"
                  type="number"
                  min={1}
                  max={60}
                  value={planExpiringDaysAhead}
                  onChange={(e) => setPlanExpiringDaysAhead(e.target.value)}
                />
                <div className="col-span-full flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowConfig(false)}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" loading={saving}>
                    Salvar intervalos
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {/* Filtros de Categoria */}
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_FILTERS.map((cat) => {
              const count =
                cat.id === "ALL"
                  ? data.students.length
                  : data.summary.countsByCategory[cat.id];
              const active = filterCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilterCategory(cat.id)}
                  className={`min-h-[36px] rounded-full border px-3 text-xs font-medium transition-colors ${
                    active
                      ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                      : "border-white/10 bg-[#171717] text-[#A1A1AA] hover:text-white"
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>

          {/* Lista de Alunos */}
          <div className="space-y-3">
            {filteredStudents.map((student) => (
              <Card key={student.studentId} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/personal/alunos/${student.studentId}`}
                        className="text-base font-semibold text-[#F5F5F5] hover:text-[#CDFA48]"
                      >
                        {student.name}
                      </Link>
                      {student.alerts.length === 0 ? (
                        <Badge tone="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Em dia
                        </Badge>
                      ) : (
                        <Badge tone="warning">
                          <AlertTriangle className="h-3 w-3" />
                          {student.alerts.length} pendência(s)
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#A1A1AA]">
                      {student.email} • {student.sessionsLast7Days} registro(s) nos últimos 7 dias
                      {student.activePlan ? ` • Ficha: ${student.activePlan.name}` : " • Sem ficha ativa"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        setFollowUpStudentId((prev) =>
                          prev === student.studentId ? null : student.studentId,
                        )
                      }
                    >
                      <MessageSquarePlus className="h-4 w-4" />
                      Registrar contato
                    </Button>
                    <Link
                      href={`/personal/alunos/${student.studentId}`}
                      className="inline-flex min-h-[44px] items-center rounded-[12px] border border-white/10 bg-[#171717] px-3 text-xs font-medium text-[#F5F5F5]"
                    >
                      Abrir ficha
                    </Link>
                  </div>
                </div>

                {student.alerts.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {student.alerts.map((alert) => (
                      <div
                        key={alert.category}
                        className="rounded-xl border border-white/8 bg-[#202020] p-2.5 text-xs"
                      >
                        <p className="font-semibold text-[#F5F5F5]">
                          {alert.label}
                        </p>
                        <p className="mt-0.5 text-[#A1A1AA]">{alert.detail}</p>
                      </div>
                    ))}
                  </div>
                )}

                {student.lastFollowUp && (
                  <div className="flex items-center gap-2 rounded-xl bg-[#121212] px-3 py-2 text-xs text-[#A1A1AA]">
                    <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-[#CDFA48]" />
                    <span>
                      Último contato ({student.lastFollowUp.channel}):{" "}
                      <strong className="text-[#F5F5F5]">
                        {student.lastFollowUp.summary}
                      </strong>
                    </span>
                  </div>
                )}

                {followUpStudentId === student.studentId && (
                  <form
                    onSubmit={handleSubmitFollowUp}
                    className="space-y-3 border-t border-white/10 pt-3"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <select
                        value={followUpCategory}
                        onChange={(e) => setFollowUpCategory(e.target.value)}
                        className="min-h-[44px] rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
                      >
                        <option value="Acompanhamento de rotina">Acompanhamento de rotina</option>
                        <option value="Renovação de ficha">Renovação de ficha</option>
                        <option value="Reagendamento de avaliação">Reagendamento de avaliação</option>
                        <option value="Check-in de aderência">Check-in de aderência</option>
                      </select>

                      <select
                        value={followUpChannel}
                        onChange={(e) => setFollowUpChannel(e.target.value)}
                        className="min-h-[44px] rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
                      >
                        <option value="WhatsApp">WhatsApp</option>
                        <option value="Presencial">Presencial</option>
                        <option value="Ligação">Ligação</option>
                        <option value="App">Mensagem no App</option>
                      </select>
                    </div>
                    <Input
                      label="Resumo do acompanhamento"
                      value={followUpSummary}
                      onChange={(e) => setFollowUpSummary(e.target.value)}
                      placeholder="Ex: Aluno confirmou viagem e retoma segunda-feira"
                      required
                    />
                    <Input
                      label="Desfecho / Próximo passo (opcional)"
                      value={followUpOutcome}
                      onChange={(e) => setFollowUpOutcome(e.target.value)}
                      placeholder="Ex: Ajustar ficha para 3x na semana"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setFollowUpStudentId(null)}
                      >
                        Cancelar
                      </Button>
                      <Button type="submit" loading={saving}>
                        Salvar registro
                      </Button>
                    </div>
                  </form>
                )}
              </Card>
            ))}
          </div>

          {/* Histórico recente de ações do personal */}
          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
              <HeartHandshake className="h-4 w-4 text-[#CDFA48]" />
              Histórico recente de acompanhamentos
            </h2>
            {data.recentFollowUps.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">
                Nenhuma ação registrada ainda neste consultório.
              </p>
            ) : (
              <div className="space-y-2">
                {data.recentFollowUps.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#202020] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#F5F5F5]">
                        {item.studentName}
                      </span>{" "}
                      <span className="text-[#A1A1AA]">
                        • {item.category} ({item.channel}): {item.summary}
                      </span>
                    </div>
                    <span className="flex items-center gap-1 text-[#A1A1AA]">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {new Date(item.createdAt).toLocaleDateString("pt-BR")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </TrainerShell>
  );
}
