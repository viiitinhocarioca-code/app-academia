"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Droplets,
  Dumbbell,
  Footprints,
  HeartPulse,
  Moon,
  Plus,
  Stethoscope,
  Utensils,
  WifiOff,
  X,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Button, Card, Input, ProgressBar } from "@/components/ui/primitives";
import {
  enqueueRoutineMutation,
  flushRoutineMutations,
  getPendingRoutineMutations,
  loadRoutineSnapshot,
  saveRoutineSnapshot,
} from "@/modules/routine/offline-store";
import type {
  RoutineActivityStatus,
  RoutineUnifiedActivity,
  StudentRoutineDashboardData,
} from "@/modules/routine/service";

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function createClientMutationId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function monthLabel(prefix: string): string {
  const [y, m] = prefix.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(dt);
}

function categoryIcon(category: RoutineUnifiedActivity["category"]) {
  switch (category) {
    case "WORKOUT":
      return <Dumbbell className="h-4 w-4 text-[#CDFA48]" />;
    case "RUNNING":
      return <Footprints className="h-4 w-4 text-[#CDFA48]" />;
    case "HYDRATION":
      return <Droplets className="h-4 w-4 text-sky-400" />;
    case "CHECK_IN":
      return <HeartPulse className="h-4 w-4 text-emerald-400" />;
    case "PHYSICAL_ASSESSMENT":
    case "REASSESSMENT":
    case "CONSULTATION":
      return <Stethoscope className="h-4 w-4 text-emerald-400" />;
    default:
      return <CalendarDays className="h-4 w-4 text-[#A1A1AA]" />;
  }
}

function statusMeta(status: RoutineActivityStatus): { label: string; cls: string } {
  switch (status) {
    case "COMPLETED":
      return { label: "Concluída", cls: "text-[#CDFA48]" };
    case "IN_PROGRESS":
      return { label: "Em andamento", cls: "text-sky-300" };
    case "PARTIALLY_COMPLETED":
      return { label: "Parcial", cls: "text-amber-300" };
    case "MISSED":
      return { label: "Não realizada", cls: "text-rose-300" };
    case "RESCHEDULED":
      return { label: "Reagendada", cls: "text-violet-300" };
    default:
      return { label: "Pendente", cls: "text-[#A1A1AA]" };
  }
}

function ScaleSelector({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#F5F5F5]">{label}</span>
        <span className="font-semibold tabular-nums text-[#CDFA48]">{value}/5</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className={`min-h-[38px] rounded-xl border text-xs font-bold transition-colors ${
              value === n
                ? "border-[#CDFA48] bg-[#CDFA48] text-[#090909]"
                : "border-white/10 bg-[#242424] text-[#A1A1AA] hover:text-[#F5F5F5]"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function StudentRoutinePage() {
  const [routine, setRoutine] = useState<StudentRoutineDashboardData | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | undefined>(undefined);
  const [viewMode, setViewMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Hábito personalizado
  const [showHabitForm, setShowHabitForm] = useState(false);
  const [habitTitle, setHabitTitle] = useState("");
  const [habitDesc, setHabitDesc] = useState("");
  const [habitTime, setHabitTime] = useState("");

  // Check-in diário & sono
  const [showCheckIn, setShowCheckIn] = useState(false);
  const [mood, setMood] = useState(4);
  const [energyLevel, setEnergyLevel] = useState(4);
  const [sleepQuality, setSleepQuality] = useState(4);
  const [sleepHours, setSleepHours] = useState("7.5");
  const [fatigueLevel, setFatigueLevel] = useState(2);
  const [muscleRecovery, setMuscleRecovery] = useState(4);
  const [motivationLevel, setMotivationLevel] = useState(4);
  const [checkInNotes, setCheckInNotes] = useState("");
  const [shareWithTrainer, setShareWithTrainer] = useState(true);
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  const loadRoutine = useCallback(async (targetDate?: string) => {
    setPendingOfflineCount(getPendingRoutineMutations().length);
    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.onLine &&
        getPendingRoutineMutations().length > 0
      ) {
        await flushRoutineMutations();
        setPendingOfflineCount(getPendingRoutineMutations().length);
      }

      const qs = targetDate ? `?date=${encodeURIComponent(targetDate)}` : "";
      const res = await fetch(`/api/student/routine${qs}`, { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setError("Faça login como aluno para visualizar sua rotina.");
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error("Falha ao carregar rotina.");
      const data = (await res.json()) as StudentRoutineDashboardData;
      setError(null);
      setRoutine(data);
      saveRoutineSnapshot(data.selectedDate, data);

      if (data.todayCheckIn) {
        setMood(data.todayCheckIn.mood);
        setEnergyLevel(data.todayCheckIn.energyLevel);
        setSleepQuality(data.todayCheckIn.sleepQuality);
        setSleepHours(
          data.todayCheckIn.sleepHours !== null
            ? String(data.todayCheckIn.sleepHours)
            : "",
        );
        setFatigueLevel(data.todayCheckIn.fatigueLevel);
        setMuscleRecovery(data.todayCheckIn.muscleRecovery);
        setMotivationLevel(data.todayCheckIn.motivationLevel);
        setCheckInNotes(data.todayCheckIn.notes ?? "");
        setShareWithTrainer(data.todayCheckIn.shareWithTrainer);
      }
    } catch {
      const cached = loadRoutineSnapshot<StudentRoutineDashboardData>(targetDate);
      if (cached) {
        setRoutine(cached);
        setError("Modo offline: exibindo última rotina sincronizada.");
      } else {
        setError("Não foi possível carregar Minha Rotina.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadRoutine(selectedDate);
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadRoutine, selectedDate]);

  async function handleUpdateStatus(
    activity: RoutineUnifiedActivity,
    nextStatus: RoutineActivityStatus,
    rescheduleDate?: string,
  ) {
    if (!activity.scheduledItemId || busyId) return;
    setBusyId(activity.scheduledItemId);
    try {
      const res = await fetch("/api/student/routine", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: activity.scheduledItemId,
          status: nextStatus,
          ...(rescheduleDate ? { scheduledDate: rescheduleDate } : {}),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { routine: StudentRoutineDashboardData };
        setRoutine(data.routine);
        saveRoutineSnapshot(data.routine.selectedDate, data.routine);
      }
    } catch {
      enqueueRoutineMutation({
        clientMutationId: createClientMutationId("rt"),
        kind: "TOGGLE_ITEM",
        payload: {
          itemId: activity.scheduledItemId,
          status: nextStatus,
          ...(rescheduleDate ? { scheduledDate: rescheduleDate } : {}),
        },
        queuedAt: new Date().toISOString(),
      });
      setPendingOfflineCount(getPendingRoutineMutations().length);
      setFeedback("Alteração salva offline. Será sincronizada quando voltar a conexão.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateHabit(e: React.FormEvent) {
    e.preventDefault();
    if (!habitTitle.trim() || !routine) return;
    const targetDate = routine.selectedDate;
    try {
      const res = await fetch("/api/student/routine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: habitTitle.trim(),
          description: habitDesc.trim() || null,
          scheduledDate: targetDate,
          scheduledTime: habitTime.trim() || null,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { routine: StudentRoutineDashboardData };
        setRoutine(json.routine);
        setHabitTitle("");
        setHabitDesc("");
        setHabitTime("");
        setShowHabitForm(false);
        setFeedback("Hábito adicionado à rotina.");
      }
    } catch {
      enqueueRoutineMutation({
        clientMutationId: createClientMutationId("hab"),
        kind: "CREATE_HABIT",
        payload: {
          title: habitTitle.trim(),
          description: habitDesc.trim() || null,
          scheduledDate: targetDate,
          scheduledTime: habitTime.trim() || null,
        },
        queuedAt: new Date().toISOString(),
      });
      setPendingOfflineCount(getPendingRoutineMutations().length);
      setShowHabitForm(false);
      setFeedback("Hábito enfileirado offline para sincronização.");
    }
  }

  async function handleSaveCheckIn(e: React.FormEvent) {
    e.preventDefault();
    if (!routine || savingCheckIn) return;
    setSavingCheckIn(true);
    setFeedback(null);
    const payload = {
      localDate: routine.selectedDate,
      mood,
      energyLevel,
      sleepQuality,
      sleepHours: sleepHours.trim() ? Number(sleepHours.replace(",", ".")) : null,
      fatigueLevel,
      muscleRecovery,
      motivationLevel,
      notes: checkInNotes.trim() || null,
      shareWithTrainer,
    };
    const mutationId = createClientMutationId(`ci-${routine.selectedDate}`);
    try {
      const res = await fetch("/api/student/routine/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, clientMutationId: mutationId }),
      });
      if (res.ok) {
        const json = (await res.json()) as { routine: StudentRoutineDashboardData };
        setRoutine(json.routine);
        saveRoutineSnapshot(json.routine.selectedDate, json.routine);
        setShowCheckIn(false);
        setFeedback("Check-in diário salvo!");
      }
    } catch {
      enqueueRoutineMutation({
        clientMutationId: mutationId,
        kind: "CHECK_IN",
        payload,
        queuedAt: new Date().toISOString(),
      });
      setPendingOfflineCount(getPendingRoutineMutations().length);
      setShowCheckIn(false);
      setFeedback("Check-in salvo offline. Sincronizará ao reconectar.");
    } finally {
      setSavingCheckIn(false);
    }
  }

  // Offset de primeiro dia da semana no calendário mensal
  const monthFirstDow = routine
    ? (routine.monthlyCalendar.days[0]?.dayOfWeek ?? 0)
    : 0;

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/app"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#171717] text-[#F5F5F5]"
              aria-label="Voltar ao início"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-semibold text-[#F5F5F5]">
                Minha Rotina
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                {routine
                  ? `${routine.selectedDate}${routine.trainerName ? ` • Personal ${routine.trainerName}` : ""}`
                  : "Calendário inteligente e check-in"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowHabitForm((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CDFA48] text-[#090909]"
            aria-label="Adicionar hábito personalizado"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
      }
    >
      <div className="space-y-4 py-3">
        {/* Seletor Diária / Semanal / Mensal */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/8 bg-[#171717] p-1">
          {[
            { id: "daily" as const, label: "Diária" },
            { id: "weekly" as const, label: "Semanal" },
            { id: "monthly" as const, label: "Mensal" },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
                viewMode === m.id
                  ? "bg-[#CDFA48] text-[#090909]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F5]"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {pendingOfflineCount > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <WifiOff className="h-4 w-4 shrink-0" />
            {pendingOfflineCount} registro(s) aguardando sincronização offline.
          </div>
        )}
        {feedback && (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {feedback}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {loading && !routine ? (
          <div className="space-y-3">
            <div className="h-28 animate-pulse rounded-2xl bg-[#171717]" />
            <div className="h-44 animate-pulse rounded-2xl bg-[#171717]" />
          </div>
        ) : routine ? (
          <>
            {/* Hero Progresso do Dia (inspirado na ref 1) */}
            <Card className="border-[#CDFA48]/25 bg-gradient-to-br from-[#232b12] via-[#171717] to-[#121212] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CDFA48]">
                    Progresso de {routine.selectedDate === routine.todayDate ? "Hoje" : routine.selectedDate}
                  </span>
                  <p className="mt-1 text-3xl font-extrabold tabular-nums text-[#F5F5F5]">
                    {routine.dailyProgress.percent}%
                  </p>
                  <p className="text-xs text-[#A1A1AA]">
                    {routine.dailyProgress.completedCount} de {routine.dailyProgress.totalCount} atividades concluídas
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(shiftIsoDate(routine.selectedDate, -1))}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#242424] text-[#F5F5F5]"
                    aria-label="Dia anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(shiftIsoDate(routine.selectedDate, 1))}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#242424] text-[#F5F5F5]"
                    aria-label="Próximo dia"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="mt-3">
                <ProgressBar value={routine.dailyProgress.percent} />
              </div>
            </Card>

            {/* Formulário de Novo Hábito Personalizado */}
            {showHabitForm && (
              <Card className="space-y-3 border-[#CDFA48]/30 p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#F5F5F5]">
                    Novo hábito / meta pessoal
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowHabitForm(false)}
                    className="text-[#A1A1AA]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <form onSubmit={handleCreateHabit} className="space-y-2.5">
                  <Input
                    value={habitTitle}
                    onChange={(e) => setHabitTitle(e.target.value)}
                    placeholder="Ex.: Alongamento 10 min ou Ler 15 páginas"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      value={habitTime}
                      onChange={(e) => setHabitTime(e.target.value)}
                      placeholder="Horário (ex.: 20:00)"
                    />
                    <Input
                      value={habitDesc}
                      onChange={(e) => setHabitDesc(e.target.value)}
                      placeholder="Observação opcional"
                    />
                  </div>
                  <Button type="submit" fullWidth>
                    Salvar hábito na rotina
                  </Button>
                </form>
              </Card>
            )}

            {/* Visão Semanal */}
            {(viewMode === "daily" || viewMode === "weekly") && (
              <Card className="p-3">
                <div className="grid grid-cols-7 gap-1.5">
                  {routine.weeklyCalendar.map((day) => {
                    const selected = day.localDate === routine.selectedDate;
                    const dayNum = Number(day.localDate.slice(8, 10));
                    return (
                      <button
                        key={day.localDate}
                        type="button"
                        onClick={() => setSelectedDate(day.localDate)}
                        className={`flex min-h-[68px] flex-col items-center justify-between rounded-xl border py-2 transition-colors ${
                          selected
                            ? "border-[#CDFA48] bg-[#CDFA48]/14 text-[#F5F5F5]"
                            : "border-white/6 bg-[#242424]/60 text-[#A1A1AA] hover:border-white/15"
                        }`}
                      >
                        <span className="text-[10px] font-medium">
                          {WEEKDAY_SHORT[day.dayOfWeek]}
                        </span>
                        <span className="text-sm font-bold tabular-nums text-[#F5F5F5]">
                          {dayNum}
                        </span>
                        <div className="flex gap-1">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              day.workoutDone ? "bg-[#CDFA48]" : "bg-white/15"
                            }`}
                          />
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              day.hydrationMet ? "bg-sky-400" : "bg-white/15"
                            }`}
                          />
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              day.checkInDone ? "bg-emerald-400" : "bg-white/15"
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Visão Mensal com círculos de progresso (inspirado na ref 1) */}
            {viewMode === "monthly" && (
              <Card className="space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(shiftIsoDate(routine.selectedDate, -30))}
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#242424] text-[#F5F5F5]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <div className="text-center">
                    <h2 className="text-sm font-semibold capitalize text-[#F5F5F5]">
                      {monthLabel(routine.monthlyCalendar.monthPrefix)}
                    </h2>
                    <p className="text-[11px] text-[#A1A1AA]">
                      Média: {routine.monthlyCalendar.averageCompletionPercent}% • {routine.monthlyCalendar.activeDays} dia(s) ativos
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(shiftIsoDate(routine.selectedDate, 30))}
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#242424] text-[#F5F5F5]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-[#A1A1AA]">
                  {WEEKDAY_SHORT.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: monthFirstDow }).map((_, idx) => (
                    <div key={`pad-${idx}`} />
                  ))}
                  {routine.monthlyCalendar.days.map((day) => {
                    const dayNum = Number(day.localDate.slice(8, 10));
                    const isSelected = day.localDate === routine.selectedDate;
                    const bgClass =
                      day.percent >= 80
                        ? "bg-[#CDFA48] text-[#090909]"
                        : day.percent >= 40
                          ? "bg-[#CDFA48]/35 text-[#F5F5F5]"
                          : day.completedCount > 0
                            ? "bg-emerald-500/25 text-emerald-100"
                            : "bg-[#242424] text-[#A1A1AA]";
                    return (
                      <button
                        key={day.localDate}
                        type="button"
                        onClick={() => {
                          setSelectedDate(day.localDate);
                          setViewMode("daily");
                        }}
                        className={`flex h-10 w-full flex-col items-center justify-center rounded-full text-xs font-bold tabular-nums transition-transform hover:scale-105 ${bgClass} ${
                          isSelected ? "ring-2 ring-white" : ""
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Lista de Atividades Unificadas */}
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Atividades do dia
              </h2>
              {routine.activities.map((activity) => {
                const st = statusMeta(activity.status);
                const isCheckInRow = activity.category === "CHECK_IN";
                return (
                  <Card
                    key={activity.id}
                    className="space-y-2.5 border-white/8 bg-[#171717] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#242424]">
                          {categoryIcon(activity.category)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F5F5F5]">
                            {activity.title}
                          </p>
                          <p className="text-xs text-[#A1A1AA]">
                            {activity.subtitle}
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-[11px]">
                            <span className={`font-medium ${st.cls}`}>
                              {st.label}
                            </span>
                            {activity.timeLabel && (
                              <span className="inline-flex items-center gap-1 text-[#A1A1AA]">
                                <Clock className="h-3 w-3" /> {activity.timeLabel}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {activity.canToggle && activity.scheduledItemId ? (
                        <button
                          type="button"
                          disabled={busyId === activity.scheduledItemId}
                          onClick={() =>
                            void handleUpdateStatus(
                              activity,
                              activity.completed ? "PENDING" : "COMPLETED",
                            )
                          }
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#242424]"
                          aria-label={
                            activity.completed
                              ? "Marcar como pendente"
                              : "Marcar como concluída"
                          }
                        >
                          {activity.completed ? (
                            <CheckCircle2 className="h-5 w-5 text-[#CDFA48]" />
                          ) : (
                            <Circle className="h-5 w-5 text-[#A1A1AA]" />
                          )}
                        </button>
                      ) : isCheckInRow ? (
                        <button
                          type="button"
                          onClick={() => setShowCheckIn((v) => !v)}
                          className="rounded-xl bg-[#CDFA48]/15 px-3 py-2 text-xs font-semibold text-[#CDFA48]"
                        >
                          {activity.completed ? "Editar" : "Fazer"}
                        </button>
                      ) : (
                        <Link
                          href={activity.href}
                          className="rounded-xl border border-white/10 bg-[#242424] px-3 py-2 text-xs font-semibold text-[#F5F5F5]"
                        >
                          Abrir
                        </Link>
                      )}
                    </div>

                    {/* Ações rápidas para itens agendados (6 status + reagendamento) */}
                    {activity.canToggle && activity.scheduledItemId && !activity.completed && (
                      <div className="flex flex-wrap gap-1.5 border-t border-white/6 pt-2">
                        <button
                          type="button"
                          onClick={() => void handleUpdateStatus(activity, "IN_PROGRESS")}
                          className="rounded-lg bg-sky-500/12 px-2.5 py-1 text-[11px] font-medium text-sky-200"
                        >
                          Em andamento
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateStatus(activity, "PARTIALLY_COMPLETED")
                          }
                          className="rounded-lg bg-amber-500/12 px-2.5 py-1 text-[11px] font-medium text-amber-200"
                        >
                          Parcial
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateStatus(
                              activity,
                              "RESCHEDULED",
                              shiftIsoDate(routine.selectedDate, 1),
                            )
                          }
                          className="rounded-lg bg-violet-500/12 px-2.5 py-1 text-[11px] font-medium text-violet-200"
                        >
                          Reagendar +1d
                        </button>
                      </div>
                    )}
                  </Card>
                );
              })}
            </section>

            {/* Check-in Diário e Sono */}
            <section id="checkin" className="space-y-2.5">
              <Card className="p-4">
                <button
                  type="button"
                  onClick={() => setShowCheckIn((v) => !v)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15">
                      <HeartPulse className="h-4 w-4 text-emerald-400" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-[#F5F5F5]">
                        Check-in diário & Sono
                      </h2>
                      <p className="text-xs text-[#A1A1AA]">
                        {routine.todayCheckIn
                          ? "Registrado — toque para atualizar"
                          : "Registre disposição, sono e recuperação muscular"}
                      </p>
                    </div>
                  </div>
                  <Badge tone={routine.todayCheckIn ? "accent" : "neutral"}>
                    {routine.todayCheckIn ? "Feito" : "Pendente"}
                  </Badge>
                </button>

                {showCheckIn && (
                  <form onSubmit={handleSaveCheckIn} className="mt-4 space-y-3 border-t border-white/8 pt-4">
                    <ScaleSelector label="Como está se sentindo (Humor)" value={mood} onChange={setMood} />
                    <ScaleSelector label="Nível de disposição" value={energyLevel} onChange={setEnergyLevel} />
                    <ScaleSelector label="Qualidade do sono" value={sleepQuality} onChange={setSleepQuality} />
                    <div className="space-y-1">
                      <label className="text-xs text-[#F5F5F5]">Horas dormidas</label>
                      <Input
                        type="number"
                        step="0.5"
                        min="0"
                        max="24"
                        value={sleepHours}
                        onChange={(e) => setSleepHours(e.target.value)}
                        placeholder="Ex.: 7.5"
                      />
                    </div>
                    <ScaleSelector label="Nível de cansaço (1 baixo, 5 alto)" value={fatigueLevel} onChange={setFatigueLevel} />
                    <ScaleSelector label="Recuperação muscular" value={muscleRecovery} onChange={setMuscleRecovery} />
                    <ScaleSelector label="Motivação para treinar" value={motivationLevel} onChange={setMotivationLevel} />
                    <Input
                      value={checkInNotes}
                      onChange={(e) => setCheckInNotes(e.target.value)}
                      placeholder="Observações opcionais (não altera seus treinos automaticamente)"
                    />
                    <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                      <input
                        type="checkbox"
                        checked={shareWithTrainer}
                        onChange={(e) => setShareWithTrainer(e.target.checked)}
                        className="h-4 w-4 accent-[#CDFA48]"
                      />
                      Compartilhar este check-in com meu personal trainer
                    </label>
                    <Button type="submit" fullWidth disabled={savingCheckIn}>
                      {savingCheckIn ? "Salvando..." : "Salvar check-in"}
                    </Button>
                  </form>
                )}
              </Card>
            </section>

            {/* Extensões futuras */}
            <Card className="space-y-2 border-dashed border-white/10 bg-[#121212] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
                Preparado para futuras fases
              </p>
              <div className="space-y-2">
                {routine.futureHabitPlaceholders.map((p) => (
                  <div
                    key={p.key}
                    className="flex items-start gap-2.5 text-xs text-[#A1A1AA]"
                  >
                    {p.key === "nutrition" ? (
                      <Utensils className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#CDFA48]/70" />
                    ) : (
                      <Moon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400/70" />
                    )}
                    <div>
                      <p className="font-medium text-[#F5F5F5]/90">{p.title}</p>
                      <p>{p.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </>
        ) : null}
      </div>
    </StudentShell>
  );
}
