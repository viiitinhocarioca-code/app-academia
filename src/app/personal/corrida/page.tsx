"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarPlus,
  Check,
  Footprints,
  Plus,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import {
  RunningBlockEditor,
  type RunningBlockEditorValue,
} from "@/components/trainer/running/RunningBlockEditor";
import { RunningProPeriodReport } from "@/components/trainer/running/RunningProPeriodReport";
import {
  DIFFICULTY_LEVEL_META,
  formatDurationClock,
  type RunningAlertDTO,
  type RunningFeedbackDTO,
  type RunningGroupDTO,
  type RunningRaceGoalDTO,
} from "@/modules/running/contracts";

interface CoachingDashboardData {
  todayDate: string;
  summary: {
    activeStudentsCount: number;
    groupsCount: number;
    scheduledWorkoutsWeek: number;
    completedRunsWeek: number;
    weeklyKm: number;
    adherencePercent: number | null;
    openAlertsCount: number;
    upcomingRacesCount: number;
  };
  students: Array<{
    studentId: string;
    name: string;
    email: string;
    hasRecentRun14d: boolean;
  }>;
  inactiveRunners: Array<{ studentId: string; name: string; email: string }>;
  groups: RunningGroupDTO[];
  upcomingRaces: RunningRaceGoalDTO[];
  openAlerts: RunningAlertDTO[];
  recentFeedbacks: RunningFeedbackDTO[];
}

const DEFAULT_EDITOR: RunningBlockEditorValue = {
  title: "",
  goal: "",
  workoutType: "INTERVAL",
  allowedEnvironment: "BOTH",
  targetDistanceKm: "",
  intensityLabel: "",
  targetRpe: "",
  notes: "",
  stages: [
    {
      id: "stg_init_1",
      type: "WARMUP",
      label: "Aquecimento leve",
      durationSeconds: 300,
    },
    {
      id: "stg_init_2",
      type: "SPRINT",
      label: "Tiro controlado",
      distanceMeters: 400,
      targetPaceSecPerKm: 285,
      repetitions: 4,
      recoverySeconds: 90,
    },
    {
      id: "stg_init_3",
      type: "COOLDOWN",
      label: "Desaquecimento",
      durationSeconds: 300,
    },
  ],
  kmTargets: [],
};

export default function TrainerRunningProPage() {
  const [tab, setTab] = useState<
    "dashboard" | "editor" | "groups" | "races" | "report"
  >("dashboard");
  const [data, setData] = useState<CoachingDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Editor & Agendamento
  const [editor, setEditor] = useState<RunningBlockEditorValue>(DEFAULT_EDITOR);
  const [targetType, setTargetType] = useState<"student" | "group">("student");
  const [targetStudentId, setTargetStudentId] = useState("");
  const [targetGroupId, setTargetGroupId] = useState("");
  const [scheduledDate, setScheduledDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [lockedUntilDate, setLockedUntilDate] = useState("");
  const [rescheduleAllowed, setRescheduleAllowed] = useState(true);
  const [cycleName, setCycleName] = useState("Ciclo Base");

  // Grupos
  const [groupName, setGroupName] = useState("");
  const [groupLevel, setGroupLevel] = useState("Intermediário");
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);

  // Provas
  const [raceStudentId, setRaceStudentId] = useState("");
  const [raceName, setRaceName] = useState("");
  const [raceDate, setRaceDate] = useState("");
  const [raceDistanceKm, setRaceDistanceKm] = useState("10");
  const [raceCategory, setRaceCategory] = useState<
    "5K" | "10K" | "HALF" | "MARATHON" | "CUSTOM"
  >("10K");
  const [raceObjective, setRaceObjective] = useState("");

  // Respostas inline
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/trainer/running/dashboard", {
        cache: "no-store",
      });
      if (!res.ok) {
        setErr("Não foi possível carregar o painel da assessoria.");
        setLoading(false);
        return;
      }
      const json = (await res.json()) as CoachingDashboardData;
      setData(json);
      if (json.students[0]) {
        setTargetStudentId((p) => p || json.students[0].studentId);
        setRaceStudentId((p) => p || json.students[0].studentId);
      }
      if (json.groups[0]) {
        setTargetGroupId((p) => p || json.groups[0].id);
      }
      setErr(null);
    } catch {
      setErr("Erro de conexão ao carregar o Running Pro.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void loadDashboard(), 0);
    return () => window.clearTimeout(id);
  }, [loadDashboard]);

  async function handleScheduleWorkout() {
    setMsg(null);
    setErr(null);
    if (!editor.title.trim()) {
      setErr("Informe o nome do treino antes de agendar.");
      return;
    }
    const res = await fetch("/api/trainer/running/workouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: targetType === "student" ? targetStudentId : null,
        groupId: targetType === "group" ? targetGroupId : null,
        cycleName: cycleName.trim() || null,
        title: editor.title.trim(),
        goal: editor.goal.trim() || null,
        scheduledDate,
        lockedUntilDate: lockedUntilDate.trim() || null,
        rescheduleAllowed,
        workoutType: editor.workoutType,
        allowedEnvironment: editor.allowedEnvironment,
        targetDistanceKm: editor.targetDistanceKm
          ? Number(editor.targetDistanceKm.replace(",", "."))
          : null,
        stages: editor.stages,
        kmTargets: editor.kmTargets,
        notes: editor.notes.trim() || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(json.error ?? "Erro ao agendar treino.");
      return;
    }
    setMsg(
      `${json.workouts.length} sessão(ões) agendada(s) para ${scheduledDate}.${
        json.warnings?.length ? ` Atenção: ${json.warnings.length} alerta(s) de revisão.` : ""
      }`,
    );
    void loadDashboard();
  }

  async function handleCreateGroup() {
    if (!groupName.trim()) return;
    const res = await fetch("/api/trainer/running/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: groupName.trim(),
        targetLevel: groupLevel,
        memberStudentIds: groupMemberIds,
      }),
    });
    if (res.ok) {
      setGroupName("");
      setGroupMemberIds([]);
      setMsg("Grupo de corrida criado com sucesso.");
      void loadDashboard();
    }
  }

  async function handleDeleteGroup(groupId: string) {
    const res = await fetch(`/api/trainer/running/groups/${groupId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setMsg("Grupo removido.");
      void loadDashboard();
    }
  }

  async function handleCreateRace() {
    if (!raceStudentId || !raceName.trim() || !raceDate) {
      setErr("Preencha aluno, nome e data da prova.");
      return;
    }
    const res = await fetch("/api/trainer/running/races", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: raceStudentId,
        raceName: raceName.trim(),
        raceDate,
        distanceKm: Number(raceDistanceKm.replace(",", ".")) || 10,
        category: raceCategory,
        objective: raceObjective.trim() || null,
      }),
    });
    if (res.ok) {
      setRaceName("");
      setRaceObjective("");
      setMsg("Prova cadastrada com contagem regressiva ativa.");
      void loadDashboard();
    }
  }

  async function handleResolveAlert(alertId: string) {
    const res = await fetch(`/api/trainer/running/alerts/${alertId}/resolve`, {
      method: "POST",
    });
    if (res.ok) {
      setMsg("Alerta resolvido.");
      void loadDashboard();
    }
  }

  async function handleReply(feedbackId: string) {
    const text = (replyText[feedbackId] ?? "").trim();
    if (!text) return;
    const res = await fetch(`/api/trainer/running/feedbacks/${feedbackId}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply: text }),
    });
    if (res.ok) {
      setReplyText((p) => ({ ...p, [feedbackId]: "" }));
      setMsg("Resposta enviada ao corredor.");
      void loadDashboard();
    }
  }

  return (
    <TrainerShell
      title="Running Pro — Assessoria"
      subtitle="Prescrição por blocos, grupos, provas, feedbacks e relatórios em PDF"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/[0.08] bg-[#161817] p-1.5 text-xs">
          {[
            { id: "dashboard", label: "Dashboard", icon: Footprints },
            { id: "editor", label: "Editor & Agendar", icon: CalendarPlus },
            { id: "groups", label: "Grupos", icon: Users },
            { id: "races", label: "Provas", icon: Trophy },
            { id: "report", label: "Relatório & PDF", icon: BarChart3 },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 font-semibold transition-colors ${
                  active
                    ? "bg-[#CBEF6D] text-[#0B0D0C]"
                    : "text-[#A1A1AA] hover:bg-white/5 hover:text-[#F5F5F5]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>

        {err && (
          <p className="rounded-[14px] border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
            {err}
          </p>
        )}
        {msg && (
          <p className="rounded-[14px] border border-[#CBEF6D]/30 bg-[#1B2115] px-4 py-2.5 text-xs text-[#CBEF6D]">
            {msg}
          </p>
        )}

        {loading || !data ? (
          <div className="h-48 animate-pulse rounded-2xl bg-[#161817]" />
        ) : tab === "dashboard" ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-[16px] border border-white/[0.08] bg-[#161817] p-4">
                <p className="text-xs text-[#A1A1AA]">Corredores ativos</p>
                <p className="mt-1 text-2xl font-black text-[#F5F5F5]">
                  {data.summary.activeStudentsCount}
                </p>
                <p className="text-[11px] text-[#A1A1AA]">
                  {data.summary.groupsCount} grupo(s)
                </p>
              </div>
              <div className="rounded-[16px] border border-white/[0.08] bg-[#161817] p-4">
                <p className="text-xs text-[#A1A1AA]">Volume da semana</p>
                <p className="mt-1 text-2xl font-black text-[#CBEF6D]">
                  {data.summary.weeklyKm.toFixed(1)} km
                </p>
                <p className="text-[11px] text-[#A1A1AA]">
                  {data.summary.completedRunsWeek} corrida(s)
                </p>
              </div>
              <div className="rounded-[16px] border border-white/[0.08] bg-[#161817] p-4">
                <p className="text-xs text-[#A1A1AA]">Aderência semanal</p>
                <p className="mt-1 text-2xl font-black text-[#F5F5F5]">
                  {data.summary.adherencePercent !== null
                    ? `${data.summary.adherencePercent}%`
                    : "—"}
                </p>
                <p className="text-[11px] text-[#A1A1AA]">
                  {data.summary.scheduledWorkoutsWeek} agendado(s)
                </p>
              </div>
              <div className="rounded-[16px] border border-white/[0.08] bg-[#161817] p-4">
                <p className="text-xs text-[#A1A1AA]">Alertas abertos</p>
                <p className="mt-1 text-2xl font-black text-amber-300">
                  {data.summary.openAlertsCount}
                </p>
                <p className="text-[11px] text-[#A1A1AA]">
                  {data.summary.upcomingRacesCount} prova(s) futura(s)
                </p>
              </div>
            </div>

            {data.openAlerts.length > 0 && (
              <section className="space-y-2.5 rounded-[18px] border border-amber-400/25 bg-[#191712] p-4">
                <h2 className="flex items-center gap-2 text-sm font-bold text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  Alertas de acompanhamento (sem diagnóstico médico)
                </h2>
                {data.openAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-white/[0.07] bg-[#111312] p-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#F5F5F5]">
                        {a.studentName ?? "Aluno"} · {a.alertType}
                      </p>
                      <p className="text-[#B4B4BC]">{a.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleResolveAlert(a.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#CBEF6D]/50 px-3 py-1.5 text-[11px] font-semibold text-[#CBEF6D]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Marcar resolvido
                    </button>
                  </div>
                ))}
              </section>
            )}

            <section className="space-y-2.5 rounded-[18px] border border-white/[0.08] bg-[#161817] p-4">
              <h2 className="text-sm font-bold text-[#F5F5F5]">
                Feedbacks recentes pós-corrida
              </h2>
              {data.recentFeedbacks.length === 0 ? (
                <p className="text-xs text-[#A1A1AA]">Nenhum feedback recebido ainda.</p>
              ) : (
                data.recentFeedbacks.map((fb) => {
                  const dm = DIFFICULTY_LEVEL_META.find(
                    (m) => m.value === fb.difficultyLevel,
                  );
                  return (
                    <div
                      key={fb.id}
                      className="space-y-2 rounded-[12px] border border-white/[0.06] bg-[#111312] p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#F5F5F5]">
                          {fb.studentName ?? "Corredor"}
                        </span>
                        <span className={`font-bold ${dm?.textClass ?? ""}`}>
                          {dm?.emoji} {dm?.label}
                          {fb.rpe !== null ? ` · RPE ${fb.rpe}/10` : ""}
                        </span>
                      </div>
                      {fb.comment && <p className="text-[#D4D4D8]">{fb.comment}</p>}
                      {fb.trainerReply ? (
                        <p className="rounded-[10px] border border-[#CBEF6D]/25 bg-[#1B2115] p-2 text-[#CBEF6D]">
                          <strong>Sua resposta: </strong>
                          {fb.trainerReply}
                        </p>
                      ) : (
                        <div className="flex gap-2">
                          <input
                            value={replyText[fb.id] ?? ""}
                            onChange={(e) =>
                              setReplyText((p) => ({ ...p, [fb.id]: e.target.value }))
                            }
                            placeholder="Responder feedback..."
                            className="flex-1 rounded-[10px] border border-white/10 bg-[#181B19] px-2.5 py-1.5 text-[#F5F5F5]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleReply(fb.id)}
                            className="rounded-full bg-[#CBEF6D] px-3 py-1.5 font-bold text-[#0B0D0C]"
                          >
                            Enviar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          </div>
        ) : tab === "editor" ? (
          <div className="space-y-5 rounded-[20px] border border-white/[0.08] bg-[#141715] p-5">
            <RunningBlockEditor value={editor} onChange={setEditor} />

            <div className="grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <label className="space-y-1">
                <span className="text-[#A1A1AA]">Destinatário</span>
                <select
                  value={targetType}
                  onChange={(e) =>
                    setTargetType(e.target.value as "student" | "group")
                  }
                  className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-sm text-[#F5F5F5]"
                >
                  <option value="student">Aluno individual</option>
                  <option value="group">Grupo de corrida</option>
                </select>
              </label>

              {targetType === "student" ? (
                <label className="space-y-1">
                  <span className="text-[#A1A1AA]">Corredor</span>
                  <select
                    value={targetStudentId}
                    onChange={(e) => setTargetStudentId(e.target.value)}
                    className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-sm text-[#F5F5F5]"
                  >
                    {data.students.map((s) => (
                      <option key={s.studentId} value={s.studentId}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="space-y-1">
                  <span className="text-[#A1A1AA]">Grupo</span>
                  <select
                    value={targetGroupId}
                    onChange={(e) => setTargetGroupId(e.target.value)}
                    className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-sm text-[#F5F5F5]"
                  >
                    {data.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.members.length})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="space-y-1">
                <span className="text-[#A1A1AA]">Data do treino</span>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-sm text-[#F5F5F5]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#A1A1AA]">Liberar apenas em (opcional)</span>
                <input
                  type="date"
                  value={lockedUntilDate}
                  onChange={(e) => setLockedUntilDate(e.target.value)}
                  className="w-full rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-sm text-[#F5F5F5]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="inline-flex items-center gap-2 text-[#D4D4D8]">
                <input
                  type="checkbox"
                  checked={rescheduleAllowed}
                  onChange={(e) => setRescheduleAllowed(e.target.checked)}
                  className="accent-[#CBEF6D]"
                />
                Permitir reagendamento pelo aluno
              </label>

              <div className="flex items-center gap-2">
                <input
                  value={cycleName}
                  onChange={(e) => setCycleName(e.target.value)}
                  placeholder="Nome do ciclo"
                  className="rounded-[10px] border border-white/10 bg-[#111312] px-3 py-2 text-[#F5F5F5]"
                />
                <button
                  type="button"
                  onClick={() => void handleScheduleWorkout()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#CBEF6D] px-6 text-sm font-extrabold text-[#0B0D0C]"
                >
                  <Plus className="h-4 w-4" />
                  Publicar treino
                </button>
              </div>
            </div>
          </div>
        ) : tab === "groups" ? (
          <div className="space-y-4">
            <div className="space-y-3 rounded-[18px] border border-white/[0.08] bg-[#161817] p-4">
              <h2 className="text-sm font-bold text-[#F5F5F5]">
                Criar grupo de treinamento
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <input
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Nome do grupo (ex.: Pelotão 10km)"
                  className="rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-[#F5F5F5]"
                />
                <input
                  value={groupLevel}
                  onChange={(e) => setGroupLevel(e.target.value)}
                  placeholder="Nível (Iniciante / Intermediário / Avançado)"
                  className="rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-[#F5F5F5]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {data.students.map((s) => {
                  const selected = groupMemberIds.includes(s.studentId);
                  return (
                    <button
                      key={s.studentId}
                      type="button"
                      onClick={() =>
                        setGroupMemberIds((prev) =>
                          prev.includes(s.studentId)
                            ? prev.filter((id) => id !== s.studentId)
                            : [...prev, s.studentId],
                        )
                      }
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                        selected
                          ? "border-[#CBEF6D] bg-[#CBEF6D]/15 text-[#CBEF6D]"
                          : "border-white/10 bg-[#111312] text-[#A1A1AA]"
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => void handleCreateGroup()}
                className="rounded-full bg-[#CBEF6D] px-5 py-2 text-xs font-extrabold text-[#0B0D0C]"
              >
                Salvar grupo
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {data.groups.map((g) => (
                <div
                  key={g.id}
                  className="rounded-[16px] border border-white/[0.08] bg-[#161817] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-[#F5F5F5]">{g.name}</h3>
                      <p className="text-xs text-[#A1A1AA]">
                        {g.targetLevel ?? "Geral"} · {g.members.length} corredor(es)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteGroup(g.id)}
                      className="rounded-lg p-1.5 text-red-300 hover:bg-red-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : tab === "races" ? (
          <div className="space-y-4">
            <div className="space-y-3 rounded-[18px] border border-white/[0.08] bg-[#161817] p-4 text-xs">
              <h2 className="text-sm font-bold text-[#F5F5F5]">
                Cadastrar prova / objetivo
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <select
                  value={raceStudentId}
                  onChange={(e) => setRaceStudentId(e.target.value)}
                  className="rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-[#F5F5F5]"
                >
                  {data.students.map((s) => (
                    <option key={s.studentId} value={s.studentId}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  value={raceName}
                  onChange={(e) => setRaceName(e.target.value)}
                  placeholder="Nome da prova"
                  className="rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-[#F5F5F5]"
                />
                <input
                  type="date"
                  value={raceDate}
                  onChange={(e) => setRaceDate(e.target.value)}
                  className="rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-[#F5F5F5]"
                />
                <select
                  value={raceCategory}
                  onChange={(e) =>
                    setRaceCategory(e.target.value as typeof raceCategory)
                  }
                  className="rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-[#F5F5F5]"
                >
                  <option value="5K">5 km</option>
                  <option value="10K">10 km</option>
                  <option value="HALF">Meia Maratona (21 km)</option>
                  <option value="MARATHON">Maratona (42 km)</option>
                  <option value="CUSTOM">Personalizada</option>
                </select>
                <input
                  value={raceDistanceKm}
                  onChange={(e) => setRaceDistanceKm(e.target.value)}
                  placeholder="Distância (km)"
                  className="rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-[#F5F5F5]"
                />
                <input
                  value={raceObjective}
                  onChange={(e) => setRaceObjective(e.target.value)}
                  placeholder="Objetivo (ex.: Sub 50min)"
                  className="rounded-[12px] border border-white/10 bg-[#111312] px-3 py-2 text-[#F5F5F5]"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleCreateRace()}
                className="rounded-full bg-[#CBEF6D] px-5 py-2 font-extrabold text-[#0B0D0C]"
              >
                Cadastrar prova
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {data.upcomingRaces.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-[16px] border border-white/[0.08] bg-[#161817] p-4"
                >
                  <div>
                    <p className="text-[11px] font-bold text-[#CBEF6D]">
                      {r.studentName} · {r.category}
                    </p>
                    <h3 className="font-bold text-[#F5F5F5]">{r.raceName}</h3>
                    <p className="text-xs text-[#A1A1AA]">
                      {r.raceDate} · {r.distanceKm.toFixed(1)} km
                      {r.targetTimeSeconds
                        ? ` · ${formatDurationClock(r.targetTimeSeconds)}`
                        : ""}
                    </p>
                  </div>
                  <div className="rounded-[12px] bg-[#CBEF6D] px-3 py-1.5 text-center text-[#0B0D0C]">
                    <p className="text-base font-black leading-none">
                      {r.daysRemaining}
                    </p>
                    <p className="text-[10px] font-bold">dias</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <RunningProPeriodReport students={data.students} />
        )}
      </div>
    </TrainerShell>
  );
}
