"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  Clock,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { Button, Input } from "@/components/ui/primitives";
import type { RoutineReminderDTO } from "@/modules/reminders/service";

export type ReminderPresetTarget = {
  activityType: RoutineReminderDTO["activityType"];
  targetRefType?: string | null;
  targetRefId?: string | null;
  title?: string;
  suggestedTime?: string | null;
};

interface ReminderContextPayload {
  reminders: RoutineReminderDTO[];
  timezone: string;
  todayDate: string;
  hydrationTargetMl: number;
  pushCapabilities: {
    vapidConfigured: boolean;
    vapidPublicKey: string | null;
    note: string;
  };
  availableMeals: Array<{
    id: string;
    planId: string;
    title: string;
    scheduledTime: string | null;
    slotType: string;
  }>;
  availableHabits: Array<{
    id: string;
    title: string;
    scheduledDate: string;
    scheduledTime: string | null;
  }>;
}

const WEEKDAYS = [
  { id: 1, label: "S" },
  { id: 2, label: "T" },
  { id: 3, label: "Q" },
  { id: 4, label: "Q" },
  { id: 5, label: "S" },
  { id: 6, label: "S" },
  { id: 0, label: "D" },
];

const TYPE_META: Record<
  RoutineReminderDTO["activityType"],
  { label: string; defaultTitle: string; defaultMsg: string }
> = {
  HYDRATION: {
    label: "Hidratação",
    defaultTitle: "Pausa para água!",
    defaultMsg: "Registre seu consumo de água para acompanhar sua meta.",
  },
  MEAL: {
    label: "Refeição",
    defaultTitle: "Lembrete de refeição",
    defaultMsg: "Está na hora da sua refeição. Confira seu plano.",
  },
  SLEEP: {
    label: "Hora de dormir",
    defaultTitle: "Hora de dormir",
    defaultMsg: "Hora de desacelerar. Prepare-se para descansar.",
  },
  WORKOUT: {
    label: "Treino",
    defaultTitle: "Hora do treino",
    defaultMsg: "Seu treino está previsto para agora.",
  },
  CHECK_IN: {
    label: "Check-in",
    defaultTitle: "Check-in diário",
    defaultMsg: "Como você está hoje? Registre seu check-in.",
  },
  MEDICATION: {
    label: "Medicamento",
    defaultTitle: "Lembrete do ApexFit",
    defaultMsg: "Você tem um registro para fazer hoje.",
  },
  HABIT: {
    label: "Atividade",
    defaultTitle: "Lembrete da rotina",
    defaultMsg: "Atividade pessoal prevista na sua rotina.",
  },
};

function formatNextTrigger(iso: string | null, tz: string): string {
  if (!iso) return "Sem próximo disparo";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: tz,
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16);
  }
}

interface RoutineRemindersDrawerProps {
  open: boolean;
  preset?: ReminderPresetTarget | null;
  onClose: () => void;
  onChanged?: (activeCount: number) => void;
}

export function RoutineRemindersDrawer({
  open,
  preset = null,
  onClose,
  onChanged,
}: RoutineRemindersDrawerProps) {
  const [context, setContext] = useState<ReminderContextPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [permState, setPermState] = useState<string>("unknown");

  // Form state (initialized cleanly from preset; parent remounts via key on open/preset change)
  const initialType = preset?.activityType ?? "HYDRATION";
  const [showForm, setShowForm] = useState(Boolean(preset));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activityType, setActivityType] =
    useState<RoutineReminderDTO["activityType"]>(initialType);
  const [title, setTitle] = useState(
    preset?.title ? `Lembrete: ${preset.title}` : TYPE_META[initialType].defaultTitle,
  );
  const [message, setMessage] = useState(TYPE_META[initialType].defaultMsg);
  const [scheduleMode, setScheduleMode] = useState<"FIXED_TIMES" | "INTERVAL">(
    initialType === "HYDRATION" ? "INTERVAL" : "FIXED_TIMES",
  );
  const [timesInput, setTimesInput] = useState(
    preset?.suggestedTime ||
      (initialType === "SLEEP"
        ? "22:30"
        : initialType === "CHECK_IN"
          ? "21:00"
          : "08:00, 14:00, 19:00"),
  );
  const [intervalMinutes, setIntervalMinutes] = useState("60");
  const [windowStartTime, setWindowStartTime] = useState("08:00");
  const [windowEndTime, setWindowEndTime] = useState("20:00");
  const [leadMinutes, setLeadMinutes] = useState("0");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [recurrence, setRecurrence] = useState<"ONCE" | "DAILY" | "WEEKLY">("WEEKLY");
  const [suppressIfCompleted, setSuppressIfCompleted] = useState(true);
  const [allowDuringQuietHours, setAllowDuringQuietHours] = useState(initialType === "SLEEP");
  const [targetRefType, setTargetRefType] = useState<string | null>(preset?.targetRefType ?? null);
  const [targetRefId, setTargetRefId] = useState<string | null>(preset?.targetRefId ?? null);
  const [saving, setSaving] = useState(false);

  const loadContext = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/student/reminders", { cache: "no-store" });
      if (!res.ok) throw new Error("Falha ao carregar lembretes.");
      const data = (await res.json()) as ReminderContextPayload;
      setContext(data);
      onChanged?.(data.reminders.filter((r) => r.enabled).length);
    } catch {
      setError("Não foi possível carregar os lembretes.");
    } finally {
      setLoading(false);
    }
  }, [onChanged]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      if (typeof window !== "undefined" && "Notification" in window) {
        setPermState(Notification.permission);
      } else {
        setPermState("unsupported");
      }
      void loadContext();
    }, 0);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, loadContext, onClose]);

  if (!open) return null;

  async function requestNotificationPermission() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPermState("unsupported");
      setFeedback("Este navegador não suporta notificações do sistema. O centro interno segue ativo.");
      return;
    }
    const result = await Notification.requestPermission();
    setPermState(result);
    if (result === "granted") {
      setFeedback("Permissão concedida! Quando o push estiver configurado, os alertas serão exibidos pelo aparelho.");
      await fetch("/api/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pushEnabled: true }),
      }).catch(() => undefined);
    } else if (result === "denied") {
      setFeedback("Permissão negada no navegador. Você ainda receberá os lembretes na central interna do app.");
    }
  }

  async function handleTestNotification(reminderId?: string) {
    setError(null);
    try {
      const res = await fetch("/api/student/reminders/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reminderId ? { reminderId } : {}),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as {
        note: string;
        browserPreviewPayload?: { title: string; body: string; url: string };
      };
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted" &&
        data.browserPreviewPayload
      ) {
        try {
          new Notification(data.browserPreviewPayload.title, {
            body: data.browserPreviewPayload.body,
            icon: "/icons/icon-192.png",
          });
        } catch {
          // Alguns navegadores móveis exigem ServiceWorkerRegistration.showNotification
        }
      }
      setFeedback(data.note);
    } catch {
      setError("Erro ao enviar teste de notificação.");
    }
  }

  function startNewReminder() {
    setEditingId(null);
    setActivityType("HYDRATION");
    setTitle(TYPE_META.HYDRATION.defaultTitle);
    setMessage(TYPE_META.HYDRATION.defaultMsg);
    setScheduleMode("INTERVAL");
    setIntervalMinutes("60");
    setWindowStartTime("08:00");
    setWindowEndTime("20:00");
    setTimesInput("09:00, 14:00, 19:00");
    setLeadMinutes("0");
    setDaysOfWeek([0, 1, 2, 3, 4, 5, 6]);
    setRecurrence("WEEKLY");
    setSuppressIfCompleted(true);
    setAllowDuringQuietHours(false);
    setTargetRefType(null);
    setTargetRefId(null);
    setShowForm(true);
  }

  function startEditReminder(rem: RoutineReminderDTO) {
    setEditingId(rem.id);
    setActivityType(rem.activityType);
    setTitle(rem.title);
    setMessage(rem.message);
    setScheduleMode(rem.scheduleMode);
    setTimesInput(rem.times.join(", ") || "09:00");
    setIntervalMinutes(String(rem.intervalMinutes ?? 60));
    setWindowStartTime(rem.windowStartTime ?? "08:00");
    setWindowEndTime(rem.windowEndTime ?? "20:00");
    setLeadMinutes(String(rem.leadMinutes));
    setDaysOfWeek(rem.daysOfWeek.length > 0 ? rem.daysOfWeek : [0, 1, 2, 3, 4, 5, 6]);
    setRecurrence(rem.recurrence);
    setSuppressIfCompleted(rem.suppressIfCompleted);
    setAllowDuringQuietHours(rem.allowDuringQuietHours);
    setTargetRefType(rem.targetRefType);
    setTargetRefId(rem.targetRefId);
    setShowForm(true);
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const parsedTimes = timesInput
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter((s) => /^([01]\d|2[0-3]):([0-5]\d)$/.test(s));

      if (scheduleMode === "FIXED_TIMES" && parsedTimes.length === 0) {
        setError("Informe ao menos um horário válido no formato HH:MM (ex.: 08:30).");
        return;
      }

      const payload = {
        activityType,
        title: title.trim() || TYPE_META[activityType].defaultTitle,
        message: message.trim() || TYPE_META[activityType].defaultMsg,
        scheduleMode,
        times: scheduleMode === "FIXED_TIMES" ? parsedTimes : [],
        intervalMinutes: scheduleMode === "INTERVAL" ? Number(intervalMinutes) : null,
        windowStartTime: scheduleMode === "INTERVAL" ? windowStartTime : null,
        windowEndTime: scheduleMode === "INTERVAL" ? windowEndTime : null,
        leadMinutes: Number(leadMinutes) || 0,
        daysOfWeek,
        recurrence,
        suppressIfCompleted,
        allowDuringQuietHours,
        targetRefType,
        targetRefId,
      };

      const res = await fetch(
        editingId ? `/api/student/reminders/${editingId}` : "/api/student/reminders",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Não foi possível salvar o lembrete.");
        return;
      }
      setContext(data as ReminderContextPayload);
      onChanged?.((data as ReminderContextPayload).reminders.filter((r) => r.enabled).length);
      setShowForm(false);
      setEditingId(null);
      setFeedback(editingId ? "Lembrete atualizado." : "Lembrete criado com sucesso.");
      if (permState === "default") {
        setFeedback("Lembrete salvo! Toque em \"Ativar notificações\" para permitir avisos no aparelho.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(rem: RoutineReminderDTO) {
    const res = await fetch(`/api/student/reminders/${rem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !rem.enabled }),
    });
    if (res.ok) {
      const data = (await res.json()) as ReminderContextPayload;
      setContext(data);
      onChanged?.(data.reminders.filter((r) => r.enabled).length);
    }
  }

  async function handleSnooze(rem: RoutineReminderDTO, mins: 5 | 10 | 15) {
    const res = await fetch(`/api/student/reminders/${rem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ snoozeMinutes: mins }),
    });
    if (res.ok) {
      const data = (await res.json()) as ReminderContextPayload;
      setContext(data);
      setFeedback(`Adiado por ${mins} min.`);
    }
  }

  async function handleDelete(rem: RoutineReminderDTO) {
    const res = await fetch(`/api/student/reminders/${rem.id}`, { method: "DELETE" });
    if (res.ok) {
      const data = (await res.json()) as ReminderContextPayload;
      setContext(data);
      onChanged?.(data.reminders.filter((r) => r.enabled).length);
      setFeedback("Lembrete excluído.");
    }
  }

  function toggleDay(day: number) {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminders-drawer-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2.5 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-[22px] border border-[#2D302D] bg-[#141615] p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#CBEA77]/15 text-[#CBEA77]">
              <Bell className="h-4 w-4" />
            </span>
            <div>
              <h2 id="reminders-drawer-title" className="text-base font-bold text-[#F5F5F5]">
                Lembretes da rotina
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                {context ? `Fuso: ${context.timezone}` : "Carregando preferências..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar lembretes"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Permission & platform status banner */}
        <div className="mt-4 space-y-2 rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#F5F5F5]">
              Notificações do aparelho:{" "}
              <span
                className={
                  permState === "granted"
                    ? "text-[#CBEA77]"
                    : permState === "denied"
                      ? "text-rose-300"
                      : "text-amber-200"
                }
              >
                {permState === "granted"
                  ? "Ativadas"
                  : permState === "denied"
                    ? "Bloqueadas"
                    : permState === "unsupported"
                      ? "Não suportadas"
                      : "Aguardando permissão"}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              {permState === "default" && (
                <button
                  type="button"
                  onClick={() => void requestNotificationPermission()}
                  className="rounded-full bg-[#CBEA77] px-2.5 py-1 text-[11px] font-bold text-[#0D0F0F]"
                >
                  Ativar notificações
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleTestNotification()}
                className="inline-flex items-center gap-1 rounded-full border border-[#2D302D] bg-[#222422] px-2.5 py-1 text-[11px] font-semibold text-[#F5F5F5] hover:bg-[#2a2d2a]"
              >
                <Send className="h-3 w-3" />
                Testar
              </button>
            </div>
          </div>
          <p className="leading-relaxed text-[#A1A1AA]">
            {context?.pushCapabilities.note ??
              "Avisos em segundo plano dependem da permissão do aparelho, instalação PWA (iOS >= 16.4) e chaves VAPID."}
          </p>
        </div>

        {feedback && (
          <div className="mt-3 rounded-[12px] border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {feedback}
          </div>
        )}
        {error && (
          <div className="mt-3 rounded-[12px] border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {showForm ? (
          <form onSubmit={handleSaveForm} className="mt-4 space-y-3 rounded-[16px] border border-[#2D302D] bg-[#181A19] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F5F5F5]">
                {editingId ? "Editar lembrete" : "Novo lembrete"}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-xs text-[#A1A1AA] hover:text-[#F5F5F5]"
              >
                Cancelar
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(["HYDRATION", "MEAL", "SLEEP", "WORKOUT", "CHECK_IN", "HABIT"] as const).map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setActivityType(t);
                      setTitle(TYPE_META[t].defaultTitle);
                      setMessage(TYPE_META[t].defaultMsg);
                      setScheduleMode(t === "HYDRATION" ? "INTERVAL" : "FIXED_TIMES");
                      setAllowDuringQuietHours(t === "SLEEP");
                      if (t !== "MEAL" && t !== "HABIT") {
                        setTargetRefType(null);
                        setTargetRefId(null);
                      }
                    }}
                    className={`rounded-xl border px-2 py-2 text-[11px] font-semibold transition-colors ${
                      activityType === t
                        ? "border-[#CBEA77] bg-[#CBEA77] text-[#0D0F0F]"
                        : "border-[#2D302D] bg-[#222422] text-[#A1A1AA]"
                    }`}
                  >
                    {TYPE_META[t].label}
                  </button>
                ),
              )}
            </div>

            {activityType === "MEAL" && context && context.availableMeals.length > 0 && (
              <div className="space-y-1">
                <label className="text-xs text-[#F5F5F5]">Refeição do plano ativo</label>
                <select
                  value={targetRefId ?? ""}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    setTargetRefId(id);
                    setTargetRefType(id ? "MEAL_PLAN_MEAL" : null);
                    const meal = context.availableMeals.find((m) => m.id === id);
                    if (meal) {
                      setTitle(`Lembrete: ${meal.title}`);
                      if (meal.scheduledTime) setTimesInput(meal.scheduledTime);
                    }
                  }}
                  className="w-full rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 py-2 text-xs text-[#F5F5F5]"
                >
                  <option value="">Qualquer refeição</option>
                  {context.availableMeals.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                      {m.scheduledTime ? ` (${m.scheduledTime})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs text-[#F5F5F5]">Título</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#F5F5F5]">Mensagem (privada e curta)</label>
              <Input value={message} onChange={(e) => setMessage(e.target.value)} required />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setScheduleMode("FIXED_TIMES")}
                className={`rounded-xl border py-2 text-xs font-semibold ${
                  scheduleMode === "FIXED_TIMES"
                    ? "border-[#CBEA77] bg-[#CBEA77]/15 text-[#CBEA77]"
                    : "border-[#2D302D] bg-[#222422] text-[#A1A1AA]"
                }`}
              >
                Horários fixos
              </button>
              <button
                type="button"
                onClick={() => setScheduleMode("INTERVAL")}
                className={`rounded-xl border py-2 text-xs font-semibold ${
                  scheduleMode === "INTERVAL"
                    ? "border-[#CBEA77] bg-[#CBEA77]/15 text-[#CBEA77]"
                    : "border-[#2D302D] bg-[#222422] text-[#A1A1AA]"
                }`}
              >
                Intervalo
              </button>
            </div>

            {scheduleMode === "FIXED_TIMES" ? (
              <div className="grid grid-cols-[1fr_92px] gap-2">
                <div className="space-y-1">
                  <label className="text-xs text-[#F5F5F5]">Horários (HH:MM, separados por vírgula)</label>
                  <Input
                    value={timesInput}
                    onChange={(e) => setTimesInput(e.target.value)}
                    placeholder="08:00, 14:00, 20:00"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[#F5F5F5]">Anteced. (m)</label>
                  <Input
                    type="number"
                    min={0}
                    max={120}
                    value={leadMinutes}
                    onChange={(e) => setLeadMinutes(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="text-xs text-[#F5F5F5]">A cada (min)</label>
                  <Input
                    type="number"
                    min={15}
                    max={360}
                    value={intervalMinutes}
                    onChange={(e) => setIntervalMinutes(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[#F5F5F5]">Início</label>
                  <Input
                    type="time"
                    value={windowStartTime}
                    onChange={(e) => setWindowStartTime(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[#F5F5F5]">Fim</label>
                  <Input
                    type="time"
                    value={windowEndTime}
                    onChange={(e) => setWindowEndTime(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#F5F5F5]">Dias da semana</span>
                <select
                  value={recurrence}
                  onChange={(e) =>
                    setRecurrence(e.target.value as "ONCE" | "DAILY" | "WEEKLY")
                  }
                  className="rounded-lg border border-[#2D302D] bg-[#222422] px-2 py-1 text-[11px] text-[#F5F5F5]"
                >
                  <option value="WEEKLY">Semanal</option>
                  <option value="DAILY">Todos os dias</option>
                  <option value="ONCE">Uma vez</option>
                </select>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAYS.map((d) => {
                  const active = recurrence === "DAILY" || daysOfWeek.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      disabled={recurrence === "DAILY"}
                      onClick={() => toggleDay(d.id)}
                      className={`h-8 rounded-lg text-xs font-bold ${
                        active
                          ? "bg-[#CBEA77] text-[#0D0F0F]"
                          : "border border-[#2D302D] bg-[#222422] text-[#A1A1AA]"
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 text-xs text-[#A1A1AA]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={suppressIfCompleted}
                  onChange={(e) => setSuppressIfCompleted(e.target.checked)}
                  className="h-4 w-4 accent-[#CBEA77]"
                />
                Não avisar se a atividade já foi concluída hoje
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={allowDuringQuietHours}
                  onChange={(e) => setAllowDuringQuietHours(e.target.checked)}
                  className="h-4 w-4 accent-[#CBEA77]"
                />
                Permitir durante o horário de silêncio
              </label>
            </div>

            <Button type="submit" fullWidth loading={saving}>
              {editingId ? "Salvar lembrete" : "Criar lembrete"}
            </Button>
          </form>
        ) : (
          <div className="mt-4 space-y-3">
            <Button fullWidth onClick={startNewReminder}>
              <Plus className="h-4 w-4" />
              Novo lembrete
            </Button>

            {loading ? (
              <div className="h-24 animate-pulse rounded-[16px] bg-[#181A19]" />
            ) : !context || context.reminders.length === 0 ? (
              <div className="rounded-[16px] border border-[#2D302D] bg-[#181A19] p-4 text-center text-xs text-[#A1A1AA]">
                Nenhum lembrete configurado ainda. Crie lembretes para água, refeições, sono ou treino.
              </div>
            ) : (
              <div className="space-y-2.5">
                {context.reminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="space-y-2 rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#F5F5F5]">
                          {rem.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#A1A1AA]">
                          {TYPE_META[rem.activityType].label} ·{" "}
                          {rem.scheduleMode === "INTERVAL"
                            ? `A cada ${rem.intervalMinutes} min (${rem.windowStartTime}–${rem.windowEndTime})`
                            : rem.times.join(", ")}
                        </p>
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#CBEA77]">
                          <Clock className="h-3 w-3" />
                          Próximo: {rem.enabled ? formatNextTrigger(rem.nextTriggerAt, rem.timezone) : "Pausado"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleToggle(rem)}
                        aria-label={rem.enabled ? "Pausar lembrete" : "Ativar lembrete"}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                          rem.enabled
                            ? "border-[#CBEA77]/40 bg-[#CBEA77]/15 text-[#CBEA77]"
                            : "border-[#2D302D] bg-[#222422] text-[#A1A1AA]"
                        }`}
                      >
                        {rem.enabled ? (
                          <Bell className="h-4 w-4" />
                        ) : (
                          <BellOff className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#2D302D]/70 pt-2">
                      <div className="flex items-center gap-1">
                        {([5, 10, 15] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => void handleSnooze(rem, m)}
                            className="rounded-full border border-[#2D302D] bg-[#222422] px-2 py-0.5 text-[10px] font-medium text-[#D4D4D8] hover:border-[#CBEA77]/40"
                          >
                            +{m}m
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditReminder(rem)}
                          aria-label="Editar lembrete"
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-[#222422] text-[#D4D4D8] hover:text-[#F5F5F5]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(rem)}
                          aria-label="Excluir lembrete"
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-[#222422] text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
