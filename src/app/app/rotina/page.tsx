"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  Droplet,
  Footprints,
  Heart,
  Moon,
  Pencil,
  Plus,
  Scale,
  Stethoscope,
  Trash2,
  Utensils,
  WifiOff,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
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
import { RoutineMascotBanner } from "@/components/student/routine/RoutineMascotBanner";
import { RoutineCalendar } from "@/components/student/routine/RoutineCalendar";
import { RoutineWorkoutCard } from "@/components/student/routine/RoutineWorkoutCard";
import { RoutineActivityCard } from "@/components/student/routine/RoutineActivityCard";
import { RoutineCheckInModal } from "@/components/student/routine/RoutineCheckInModal";
import {
  RoutineAddSheet,
  type EditingHabitDraft,
} from "@/components/student/routine/RoutineAddSheet";
import {
  RoutineRemindersDrawer,
  type ReminderPresetTarget,
} from "@/components/student/routine/RoutineRemindersDrawer";
import { resolveMealBackdrop } from "@/components/student/routine/RoutineResponsiveImage";

const SCROLL_STORAGE_KEY = "apexfit:rotina:scroll";

function createClientMutationId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatMlPt(ml: number): string {
  return Math.round(ml).toLocaleString("pt-BR");
}

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function StudentRoutineContent() {
  const searchParams = useSearchParams();
  const initialDateParam = searchParams.get("date") ?? undefined;
  const openRemindersParam = searchParams.get("reminders") === "1";

  const [routine, setRoutine] = useState<StudentRoutineDashboardData | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | undefined>(initialDateParam);
  const [viewMode, setViewMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addingWater, setAddingWater] = useState(false);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeRemindersCount, setActiveRemindersCount] = useState(0);

  // Modais
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [editingHabit, setEditingHabit] = useState<EditingHabitDraft | null>(null);
  const [showReminders, setShowReminders] = useState(openRemindersParam);
  const [reminderPreset, setReminderPreset] = useState<ReminderPresetTarget | null>(null);

  // Check-in diário e sono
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

  const restoredScrollRef = useRef(false);

  const applyRoutineData = useCallback((data: StudentRoutineDashboardData) => {
    setRoutine(data);
    setActiveRemindersCount(data.activeRemindersCount ?? 0);
    saveRoutineSnapshot(data.selectedDate, data);

    if (data.todayCheckIn) {
      setMood(data.todayCheckIn.mood);
      setEnergyLevel(data.todayCheckIn.energyLevel);
      setSleepQuality(data.todayCheckIn.sleepQuality);
      setSleepHours(
        data.todayCheckIn.sleepHours !== null ? String(data.todayCheckIn.sleepHours) : "",
      );
      setFatigueLevel(data.todayCheckIn.fatigueLevel);
      setMuscleRecovery(data.todayCheckIn.muscleRecovery);
      setMotivationLevel(data.todayCheckIn.motivationLevel);
      setCheckInNotes(data.todayCheckIn.notes ?? "");
      setShareWithTrainer(data.todayCheckIn.shareWithTrainer);
    }
  }, []);

  const loadRoutine = useCallback(
    async (targetDate?: string) => {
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
        applyRoutineData(data);
      } catch {
        const cached = loadRoutineSnapshot<StudentRoutineDashboardData>(targetDate);
        if (cached && cached.hydrationCard && cached.workoutCard) {
          setRoutine(cached);
          setError("Modo offline: exibindo última rotina sincronizada.");
        } else {
          setError("Não foi possível carregar Minha rotina.");
        }
      } finally {
        setLoading(false);
      }
    },
    [applyRoutineData],
  );

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadRoutine(selectedDate);
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadRoutine, selectedDate]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash === "#checkin") {
      const id = window.setTimeout(() => setShowCheckIn(true), 0);
      return () => window.clearTimeout(id);
    }
  }, []);

  // Restore scroll position after returning from Nutrição
  useEffect(() => {
    if (!routine || restoredScrollRef.current || typeof window === "undefined") return;
    restoredScrollRef.current = true;
    const saved = window.sessionStorage.getItem(SCROLL_STORAGE_KEY);
    if (saved) {
      window.sessionStorage.removeItem(SCROLL_STORAGE_KEY);
      const y = Number(saved);
      if (Number.isFinite(y) && y > 0) {
        window.requestAnimationFrame(() => window.scrollTo(0, y));
      }
    }
  }, [routine]);

  function rememberScrollPosition() {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(SCROLL_STORAGE_KEY, String(Math.round(window.scrollY)));
    }
  }

  function openRemindersWithPreset(preset?: ReminderPresetTarget) {
    setReminderPreset(preset ?? null);
    setShowReminders(true);
  }

  async function handleQuickWater250() {
    if (!routine || addingWater) return;
    setAddingWater(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/student/hydration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volumeMl: 250,
          localDate: routine.selectedDate,
          containerLabel: "Copo rápido (Rotina)",
          clientMutationId: createClientMutationId("hyd-rot"),
        }),
      });
      if (res.ok) {
        await loadRoutine(routine.selectedDate);
        setFeedback("+250 ml registrados na hidratação.");
      }
    } catch {
      setError("Sem conexão para registrar água agora.");
    } finally {
      setAddingWater(false);
    }
  }

  async function handleSaveHabit(payload: {
    itemId?: string;
    title: string;
    description: string;
    scheduledDate: string;
    scheduledTime: string;
  }) {
    if (!routine) return;
    try {
      const res = await fetch("/api/student/routine", {
        method: payload.itemId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(payload.itemId ? { itemId: payload.itemId } : {}),
          title: payload.title,
          description: payload.description || null,
          scheduledDate: payload.scheduledDate,
          scheduledTime: payload.scheduledTime || null,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { routine: StudentRoutineDashboardData };
        applyRoutineData(json.routine);
        setFeedback(
          payload.itemId
            ? "Atividade atualizada."
            : "Atividade adicionada à rotina.",
        );
      }
    } catch {
      if (!payload.itemId) {
        enqueueRoutineMutation({
          clientMutationId: createClientMutationId("hab"),
          kind: "CREATE_HABIT",
          payload: {
            title: payload.title,
            description: payload.description || null,
            scheduledDate: payload.scheduledDate,
            scheduledTime: payload.scheduledTime || null,
          },
          queuedAt: new Date().toISOString(),
        });
        setPendingOfflineCount(getPendingRoutineMutations().length);
        setFeedback("Atividade enfileirada offline para sincronização.");
      }
    }
  }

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
        applyRoutineData(data.routine);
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
      setFeedback("Alteração salva offline. Será sincronizada ao reconectar.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteHabit(itemId: string) {
    if (!routine || busyId) return;
    setBusyId(itemId);
    try {
      const res = await fetch(
        `/api/student/routine?itemId=${encodeURIComponent(itemId)}&date=${encodeURIComponent(routine.selectedDate)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        const data = (await res.json()) as { routine: StudentRoutineDashboardData };
        applyRoutineData(data.routine);
        setFeedback("Atividade removida da rotina.");
      }
    } finally {
      setBusyId(null);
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
        applyRoutineData(json.routine);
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

  // Outras atividades (sem duplicar treino, hidratação, check-in nem refeições)
  const extraActivities = routine
    ? routine.activities.filter(
        (a) =>
          a.category !== "WORKOUT" &&
          a.category !== "HYDRATION" &&
          a.category !== "CHECK_IN" &&
          a.category !== "NUTRITION",
      )
    : [];

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/app"
              aria-label="Voltar ao início"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#F5F5F5] transition-colors hover:bg-[#222422]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-bold leading-tight text-[#F5F5F5]">
                Minha rotina
              </h1>
              <p className="truncate text-xs text-[#A1A1AA]">
                {routine?.trainerName
                  ? `Personal ${routine.trainerName}`
                  : "Agenda diária e hábitos"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => openRemindersWithPreset()}
              aria-label="Configurar lembretes da rotina"
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/50 hover:text-[#CBEA77]"
            >
              <Bell className="h-4 w-4" />
              {activeRemindersCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#CBEA77] px-1 text-[9px] font-bold text-[#0D0F0F]">
                  {activeRemindersCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingHabit(null);
                setShowAddSheet(true);
              }}
              aria-label="Adicionar à rotina"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#CBEA77] text-[#0D0F0F] transition-colors hover:bg-[#d6f189]"
            >
              <Plus className="h-5 w-5" strokeWidth={2.4} />
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Controle Diária / Semanal / Mensal */}
        <div
          role="tablist"
          aria-label="Visualização do calendário"
          className="grid grid-cols-3 gap-1 rounded-full border border-[#2D302D] bg-[#181A19] p-1"
        >
          {(
            [
              { id: "daily", label: "Diária" },
              { id: "weekly", label: "Semanal" },
              { id: "monthly", label: "Mensal" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={viewMode === tab.id}
              onClick={() => setViewMode(tab.id)}
              className={`min-h-[38px] rounded-full text-xs font-bold transition-colors ${
                viewMode === tab.id
                  ? "bg-[#CBEA77] text-[#0D0F0F]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F5]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {pendingOfflineCount > 0 && (
          <div className="flex items-center gap-2 rounded-[14px] border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <WifiOff className="h-4 w-4 shrink-0" />
            {pendingOfflineCount} registro(s) aguardando sincronização offline.
          </div>
        )}
        {feedback && (
          <div className="rounded-[14px] border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            {feedback}
          </div>
        )}
        {error && (
          <div className="rounded-[14px] border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {loading && !routine ? (
          <div className="space-y-4">
            <div className="h-32 animate-pulse rounded-[18px] bg-[#181A19]" />
            <div className="h-24 animate-pulse rounded-[18px] bg-[#181A19]" />
            <div className="h-44 animate-pulse rounded-[20px] bg-[#181A19]" />
            <div className="h-24 animate-pulse rounded-[18px] bg-[#181A19]" />
          </div>
        ) : routine ? (
          <>
            {/* Banner com mascote ilustrado e progresso dinâmico */}
            <RoutineMascotBanner
              completedCount={routine.dailyProgress.completedCount}
              totalCount={routine.dailyProgress.totalCount}
              percent={routine.dailyProgress.percent}
              isToday={routine.selectedDate === routine.todayDate}
            />

            {/* Calendário (Diária 7d / Semanal / Mensal) */}
            <RoutineCalendar
              viewMode={viewMode}
              todayDate={routine.todayDate}
              selectedDate={routine.selectedDate}
              weeklyCalendar={routine.weeklyCalendar}
              monthlyCalendar={routine.monthlyCalendar}
              onSelectDate={(d) => setSelectedDate(d)}
              onOpenDailyDate={(d) => {
                setSelectedDate(d);
                setViewMode("daily");
              }}
            />

            {viewMode === "daily" && (
              <>
                {/* Treino do dia (atleta fotográfico sobrepondo borda superior) */}
                <RoutineWorkoutCard
                  card={routine.workoutCard}
                  isToday={routine.selectedDate === routine.todayDate}
                  onConfigureReminder={() =>
                    openRemindersWithPreset({
                      activityType: "WORKOUT",
                      title: routine.workoutCard.dayLabel,
                      suggestedTime: "07:00",
                    })
                  }
                />

                {/* Outras atividades (componente reutilizável) */}
                <section aria-labelledby="other-activities-heading" className="space-y-3 pt-1">
                  <h2
                    id="other-activities-heading"
                    className="text-[17px] font-bold tracking-tight text-[#F5F5F5]"
                  >
                    Outras atividades
                  </h2>

                  <div className="space-y-3">
                    {/* Hidratação */}
                    <RoutineActivityCard
                      icon={<Droplet className="h-5 w-5 text-sky-400" />}
                      title="Hidratação"
                      subtitle={`${formatMlPt(routine.hydrationCard.todayMl)} / ${formatMlPt(routine.hydrationCard.targetMl)} ml · ${
                        routine.hydrationCard.remainingMl > 0
                          ? `Faltam ${formatMlPt(routine.hydrationCard.remainingMl)} ml`
                          : "Meta atingida!"
                      }`}
                      backdrop="hidratacao"
                      progressPercent={routine.hydrationCard.percent}
                      progressLabel={`${routine.hydrationCard.percent}%`}
                      cardHref="/app/hidratacao"
                      secondaryTopAction={{
                        label: addingWater ? "..." : "+250 ml",
                        disabled: addingWater,
                        onClick: () => void handleQuickWater250(),
                      }}
                      onReminderClick={() =>
                        openRemindersWithPreset({
                          activityType: "HYDRATION",
                          title: "Hidratação",
                        })
                      }
                      reminderAriaLabel="Configurar lembrete de hidratação"
                    />

                    {/* Check-in diário e sono (consolidado em um único card) */}
                    <RoutineActivityCard
                      icon={<Heart className="h-5 w-5 text-[#CBEA77]" />}
                      title="Check-in diário e sono"
                      subtitle={
                        routine.todayCheckIn
                          ? `Disposição ${routine.todayCheckIn.energyLevel}/5 · Sono ${routine.todayCheckIn.sleepHours ?? "—"}h (${routine.todayCheckIn.sleepQuality}/5)`
                          : "Humor, sono, disposição e recuperação muscular"
                      }
                      backdrop="sono"
                      primaryAction={{
                        label: routine.todayCheckIn ? "Editar" : "Fazer",
                        onClick: () => setShowCheckIn(true),
                      }}
                      onReminderClick={() =>
                        openRemindersWithPreset({
                          activityType: "SLEEP",
                          title: "Hora de dormir",
                          suggestedTime: "22:30",
                        })
                      }
                      reminderAriaLabel="Configurar lembrete de hora de dormir"
                    />

                    {/* Atividades adicionais (corrida, avaliações, consultas, hábitos personalizados) */}
                    {extraActivities.map((activity) => {
                      const icon =
                        activity.category === "RUNNING" ? (
                          <Footprints className="h-5 w-5 text-[#CBEA77]" />
                        ) : activity.category === "BODY_WEIGHING" ? (
                          <Scale className="h-5 w-5 text-[#CBEA77]" />
                        ) : activity.category === "PHYSICAL_ASSESSMENT" ||
                          activity.category === "REASSESSMENT" ||
                          activity.category === "CONSULTATION" ? (
                          <Stethoscope className="h-5 w-5 text-emerald-400" />
                        ) : (
                          <CalendarDays className="h-5 w-5 text-[#F5F5F5]" />
                        );

                      const isPersonalHabit =
                        Boolean(activity.canToggle) && Boolean(activity.scheduledItemId);

                      return (
                        <RoutineActivityCard
                          key={activity.id}
                          icon={icon}
                          title={activity.title}
                          subtitle={activity.subtitle}
                          status={activity.status}
                          timeLabel={activity.timeLabel}
                          primaryAction={
                            isPersonalHabit
                              ? {
                                  label: activity.completed ? "Desfazer" : "Concluir",
                                  disabled: busyId === activity.scheduledItemId,
                                  onClick: () =>
                                    void handleUpdateStatus(
                                      activity,
                                      activity.completed ? "PENDING" : "COMPLETED",
                                    ),
                                }
                              : {
                                  label: "Abrir",
                                  href: activity.href,
                                }
                          }
                          onReminderClick={
                            isPersonalHabit && activity.scheduledItemId
                              ? () =>
                                  openRemindersWithPreset({
                                    activityType: "HABIT",
                                    targetRefType: "ROUTINE_HABIT",
                                    targetRefId: activity.scheduledItemId,
                                    title: activity.title,
                                    suggestedTime: activity.timeLabel,
                                  })
                              : undefined
                          }
                          footerSlot={
                            isPersonalHabit && activity.scheduledItemId ? (
                              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#2D302D]/70 pt-2">
                                {!activity.completed && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleUpdateStatus(
                                        activity,
                                        "RESCHEDULED",
                                        shiftIsoDate(routine.selectedDate, 1),
                                      )
                                    }
                                    className="rounded-full bg-[#222422] px-2.5 py-1 text-[10px] font-medium text-[#D4D4D8] hover:bg-[#2c2f2c]"
                                  >
                                    Adiar +1d
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingHabit({
                                      id: activity.scheduledItemId!,
                                      title: activity.title,
                                      description:
                                        activity.subtitle === "Compromisso agendado na rotina"
                                          ? ""
                                          : activity.subtitle,
                                      scheduledDate: routine.selectedDate,
                                      scheduledTime: activity.timeLabel ?? "",
                                    });
                                    setShowAddSheet(true);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#222422] px-2.5 py-1 text-[10px] font-medium text-[#D4D4D8] hover:bg-[#2c2f2c]"
                                >
                                  <Pencil className="h-2.5 w-2.5" />
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteHabit(activity.scheduledItemId!)}
                                  className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 px-2.5 py-1 text-[10px] font-medium text-rose-300 hover:bg-rose-500/20"
                                >
                                  <Trash2 className="h-2.5 w-2.5" />
                                  Excluir
                                </button>
                              </div>
                            ) : undefined
                          }
                        />
                      );
                    })}
                  </div>
                </section>

                {/* Refeições do plano (somente quando existe plano ativo válido na data) */}
                {routine.mealPlanSection && routine.mealPlanSection.meals.length > 0 && (
                  <section aria-labelledby="meal-plan-heading" className="space-y-3 pt-1">
                    <div className="flex items-end justify-between gap-2">
                      <div>
                        <h2
                          id="meal-plan-heading"
                          className="text-[17px] font-bold tracking-tight text-[#F5F5F5]"
                        >
                          Refeições do plano
                        </h2>
                        <p className="text-xs text-[#A1A1AA]">
                          {routine.mealPlanSection.planName} · Plano nutricional ativo
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-[#F5F5F5]">
                        {routine.mealPlanSection.completedCount}/
                        {routine.mealPlanSection.totalCount}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {routine.mealPlanSection.meals.map((meal) => {
                        const mealBackdrop = resolveMealBackdrop(meal.slotType, meal.title);
                        return (
                          <RoutineActivityCard
                            key={meal.id}
                            icon={<Utensils className="h-5 w-5 text-[#F5F5F5]" />}
                            title={meal.title}
                            status={meal.status}
                            timeLabel={
                              meal.loggedTime
                                ? `Registrada às ${meal.loggedTime}`
                                : meal.scheduledTime
                            }
                            backdrop={mealBackdrop}
                            cardHref={meal.href}
                            onBeforeNavigate={rememberScrollPosition}
                            primaryAction={{
                              label: meal.completed ? "Ver registro" : "Registrar",
                              href: meal.href,
                            }}
                            onReminderClick={() =>
                              openRemindersWithPreset({
                                activityType: "MEAL",
                                targetRefType: "MEAL_PLAN_MEAL",
                                targetRefId: meal.id,
                                title: meal.title,
                                suggestedTime: meal.scheduledTime,
                              })
                            }
                            reminderAriaLabel={`Configurar lembrete para ${meal.title}`}
                          />
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Nota discreta de sono */}
                <p className="flex items-center justify-center gap-1.5 pt-2 text-[11px] text-[#A1A1AA]">
                  <Moon className="h-3.5 w-3.5" />
                  <span>Sono · Registro manual no check-in</span>
                </p>
              </>
            )}
          </>
        ) : null}
      </div>

      {/* Modais / Drawers */}
      {routine && (
        <>
          <RoutineCheckInModal
            open={showCheckIn}
            selectedDate={routine.selectedDate}
            mood={mood}
            setMood={setMood}
            energyLevel={energyLevel}
            setEnergyLevel={setEnergyLevel}
            sleepQuality={sleepQuality}
            setSleepQuality={setSleepQuality}
            sleepHours={sleepHours}
            setSleepHours={setSleepHours}
            fatigueLevel={fatigueLevel}
            setFatigueLevel={setFatigueLevel}
            muscleRecovery={muscleRecovery}
            setMuscleRecovery={setMuscleRecovery}
            motivationLevel={motivationLevel}
            setMotivationLevel={setMotivationLevel}
            checkInNotes={checkInNotes}
            setCheckInNotes={setCheckInNotes}
            shareWithTrainer={shareWithTrainer}
            setShareWithTrainer={setShareWithTrainer}
            saving={savingCheckIn}
            onSubmit={handleSaveCheckIn}
            onClose={() => setShowCheckIn(false)}
          />

          <RoutineAddSheet
            key={`add-${showAddSheet}-${editingHabit?.id ?? "new"}-${routine.selectedDate}`}
            open={showAddSheet}
            defaultDate={routine.selectedDate}
            hasActiveMealPlan={Boolean(routine.mealPlanSection)}
            editingHabit={editingHabit}
            onClose={() => {
              setShowAddSheet(false);
              setEditingHabit(null);
            }}
            onSaveHabit={handleSaveHabit}
            onOpenReminders={() => openRemindersWithPreset()}
          />
        </>
      )}

      <RoutineRemindersDrawer
        key={`rem-${showReminders}-${reminderPreset?.activityType ?? "none"}-${reminderPreset?.targetRefId ?? ""}`}
        open={showReminders}
        preset={reminderPreset}
        onClose={() => {
          setShowReminders(false);
          setReminderPreset(null);
        }}
        onChanged={(count) => setActiveRemindersCount(count)}
      />
    </StudentShell>
  );
}

export default function StudentRoutinePage() {
  return (
    <Suspense
      fallback={
        <StudentShell>
          <div className="space-y-4 py-2">
            <div className="h-32 animate-pulse rounded-[18px] bg-[#181A19]" />
            <div className="h-24 animate-pulse rounded-[18px] bg-[#181A19]" />
            <div className="h-44 animate-pulse rounded-[20px] bg-[#181A19]" />
          </div>
        </StudentShell>
      }
    >
      <StudentRoutineContent />
    </Suspense>
  );
}
