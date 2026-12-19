"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Info,
  SlidersHorizontal,
  VolumeX,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import type { NotificationEventType } from "@/generated/prisma/client";
import type {
  NotificationItemDTO,
  NotificationPreferenceDTO,
} from "@/modules/notifications/service";

interface NotificationsPayload {
  notifications: NotificationItemDTO[];
  scheduledReminders?: Array<{
    id: string;
    type: NotificationEventType;
    title: string;
    body: string;
    linkUrl: string | null;
    scheduledFor: string;
    status: string;
  }>;
  unreadCount: number;
  preference: NotificationPreferenceDTO;
  webPushStatus: {
    vapidConfigured: boolean;
    supportsInAppRealtime: boolean;
    note: string;
  };
}

const CATEGORY_TABS = [
  { id: "ALL", label: "Todas" },
  { id: "WORKOUT", label: "Treinos" },
  { id: "HYDRATION", label: "Água" },
  { id: "NUTRITION", label: "Dieta" },
  { id: "COMMERCIAL", label: "Ofertas" },
  { id: "ACHIEVEMENTS", label: "Conquistas" },
  { id: "ROUTINE", label: "Rotina" },
] as const;

const COMMERCIAL_CATEGORIES = [
  { key: "BOTTLES_SQUEEZES", label: "Garrafas" },
  { key: "SPORTS_APPAREL", label: "Roupas" },
  { key: "RUNNING_GEAR", label: "Corrida" },
  { key: "GYM_ACCESSORIES", label: "Acessórios" },
  { key: "SPORTS_NUTRITION", label: "Suplementos" },
  { key: "EQUIPMENT", label: "Equipamentos" },
] as const;

const EVENT_TYPE_LABELS: Array<{ type: NotificationEventType; label: string }> = [
  { type: "WORKOUT_PUBLISHED", label: "Novo treino publicado" },
  { type: "WORKOUT_UPDATED", label: "Treino atualizado" },
  { type: "RUNNING_SCHEDULED", label: "Corrida programada" },
  { type: "RUNNING_GOAL_COMPLETED", label: "Meta de corrida concluída" },
  { type: "HYDRATION_REMINDER", label: "Lembrete de hidratação" },
  { type: "ASSESSMENT_AVAILABLE", label: "Avaliação física disponível" },
  { type: "REASSESSMENT_UPCOMING", label: "Reavaliação próxima" },
  { type: "PLAN_EXPIRING", label: "Ficha próxima do vencimento" },
];

export default function NotificationsPage() {
  const [data, setData] = useState<NotificationsPayload | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filterUnread, setFilterUnread] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [showPrefs, setShowPrefs] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [inAppEnabled, setInAppEnabled] = useState(true);
  const [hydrationReminderEnabled, setHydrationReminderEnabled] = useState(true);
  const [hydrationFrequencyMin, setHydrationFrequencyMin] = useState("120");
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(true);
  const [quietStartTime, setQuietStartTime] = useState("22:00");
  const [quietEndTime, setQuietEndTime] = useState("07:00");
  const [mutedTypes, setMutedTypes] = useState<NotificationEventType[]>([]);
  const [mealRemindersEnabled, setMealRemindersEnabled] = useState(true);
  const [commercialOffersEnabled, setCommercialOffersEnabled] = useState(false);
  const [commercialCategories, setCommercialCategories] = useState<string[]>([]);
  const [commercialMaxPerWeek, setCommercialMaxPerWeek] = useState("3");

  const [browserPushPermission, setBrowserPushPermission] = useState<string>("unknown");
  const [swReady, setSwReady] = useState(false);

  const syncPrefs = useCallback((pref: NotificationPreferenceDTO) => {
    setInAppEnabled(pref.inAppEnabled);
    setHydrationReminderEnabled(pref.hydrationReminderEnabled);
    setHydrationFrequencyMin(String(pref.hydrationFrequencyMin));
    setMealRemindersEnabled(pref.mealRemindersEnabled ?? true);
    setQuietHoursEnabled(pref.quietHoursEnabled);
    setQuietStartTime(pref.quietStartTime);
    setQuietEndTime(pref.quietEndTime);
    setMutedTypes(pref.mutedTypes);
    setCommercialOffersEnabled(pref.commercialOffersEnabled ?? false);
    setCommercialCategories(pref.commercialCategories ?? []);
    setCommercialMaxPerWeek(String(pref.commercialMaxPerWeek ?? 3));
  }, []);

  const loadNotifications = useCallback(
    async (onlyUnread: boolean, category: string = "ALL") => {
      try {
        const params = new URLSearchParams();
        if (onlyUnread) params.set("unread", "1");
        if (category && category !== "ALL") params.set("category", category);
        const qs = params.toString() ? `?${params.toString()}` : "";
        const res = await fetch(`/api/notifications${qs}`, { cache: "no-store" });
        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          return;
        }
        if (!res.ok) return;
        const json = (await res.json()) as NotificationsPayload;
        setNeedsAuth(false);
        setData(json);
        syncPrefs(json.preference);
      } finally {
        setLoading(false);
      }
    },
    [syncPrefs],
  );

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (typeof window !== "undefined" && "Notification" in window) {
        setBrowserPushPermission(Notification.permission);
      } else {
        setBrowserPushPermission("unsupported");
      }
      setSwReady(
        typeof navigator !== "undefined" && "serviceWorker" in navigator,
      );
      void loadNotifications(filterUnread, filterCategory);
    }, 0);
    return () => window.clearTimeout(id);
  }, [filterCategory, filterUnread, loadNotifications]);

  async function handleMarkRead(notificationId?: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          notificationId ? { notificationId } : { markAll: true },
        ),
      });
      if (res.ok) {
        const json = (await res.json()) as NotificationsPayload;
        setData(json);
      }
    } finally {
      setBusy(false);
    }
  }

  function toggleMutedType(type: NotificationEventType) {
    setMutedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  }

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inAppEnabled,
          hydrationReminderEnabled,
          hydrationFrequencyMin: Math.max(
            15,
            Math.min(720, Number(hydrationFrequencyMin) || 120),
          ),
          quietHoursEnabled,
          quietStartTime,
          quietEndTime,
          mealRemindersEnabled,
          mutedTypes,
          commercialOffersEnabled,
          commercialCategories,
          commercialMaxPerWeek: Math.max(1, Math.min(14, Number(commercialMaxPerWeek) || 3)),
        }),
      });
      if (res.ok) {
        setFeedback("Preferências de notificação salvas.");
        setShowPrefs(false);
        await loadNotifications(filterUnread);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestBrowserPermission() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setBrowserPushPermission(perm);
      if (perm === "granted") {
        await fetch("/api/notifications/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pushEnabled: true }),
        });
        setFeedback("Permissão concedida no navegador.");
      }
    } catch {
      // Usuário ou política bloqueou solicitação
    }
  }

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
                Central de Notificações
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                {data ? `${data.unreadCount} não lida(s)` : "Avisos e preferências"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowPrefs((prev) => !prev)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#171717] text-[#F5F5F5]"
            aria-label="Configurar preferências de notificações"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      }
    >
      <div className="space-y-4 py-2">
        {needsAuth ? (
          <StudentAuthPrompt onAuthenticated={() => void loadNotifications(filterUnread)} />
        ) : loading ? (
          <Card className="py-12 text-center text-sm text-[#A1A1AA]">
            Carregando notificações...
          </Card>
        ) : data ? (
          <>
            {feedback && (
              <Card className="border-[#CDFA48]/30 bg-[#CDFA48]/10 py-2.5 text-xs text-[#e8ff9c]">
                {feedback}
              </Card>
            )}

            {/* Status honesto de Web Push */}
            <Card className="space-y-2 border-white/10 bg-[#141414]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F5F5]">
                  <Info className="h-4 w-4 text-[#CDFA48]" />
                  Infraestrutura Push & Permissões
                </div>
                <Badge
                  tone={
                    browserPushPermission === "granted" && data.webPushStatus.vapidConfigured
                      ? "success"
                      : "neutral"
                  }
                >
                  {browserPushPermission === "granted"
                    ? "Browser: Permitido"
                    : browserPushPermission === "denied"
                      ? "Browser: Bloqueado"
                      : browserPushPermission === "unsupported"
                        ? "Sem API Web"
                        : "Browser: Pendente"}
                </Badge>
              </div>
              <p className="text-xs text-[#A1A1AA]">
                {data.webPushStatus.note}{" "}
                {swReady
                  ? "Service Worker ativo para entrega no navegador."
                  : "Service Worker indisponível neste navegador."}{" "}
                No iOS Safari, notificações push exigem iOS 16.4+ com o PWA adicionado à Tela de Início.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {browserPushPermission === "default" && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void handleRequestBrowserPermission()}
                  >
                    <Bell className="h-4 w-4" />
                    Permitir notificações neste dispositivo
                  </Button>
                )}
                <Link
                  href="/app/permissoes"
                  className="inline-flex min-h-[44px] items-center rounded-[12px] border border-white/10 bg-[#1b1b1b] px-3 text-xs font-medium text-[#F5F5F5]"
                >
                  Central de Permissões
                </Link>
              </div>
            </Card>

            {/* Preferências */}
            {showPrefs && (
              <Card className="space-y-4 border-[#CDFA48]/30">
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  Preferências e Horário de Silêncio
                </h2>
                <form onSubmit={handleSavePreferences} className="space-y-3">
                  <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#202020] px-3 py-2.5 text-sm">
                    <span>Receber notificações dentro do app</span>
                    <input
                      type="checkbox"
                      checked={inAppEnabled}
                      onChange={(e) => setInAppEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#CDFA48]"
                    />
                  </label>

                  <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#202020] px-3 py-2.5 text-sm">
                    <span>Lembretes automáticos de hidratação</span>
                    <input
                      type="checkbox"
                      checked={hydrationReminderEnabled}
                      onChange={(e) => setHydrationReminderEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#CDFA48]"
                    />
                  </label>

                  <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#202020] px-3 py-2.5 text-sm">
                    <span>Lembretes de refeições</span>
                    <input
                      type="checkbox"
                      checked={mealRemindersEnabled}
                      onChange={(e) => setMealRemindersEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#CDFA48]"
                    />
                  </label>

                  <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#141414] p-3">
                    <label className="flex items-center justify-between gap-2 text-sm">
                      <div>
                        <p className="font-medium text-[#F5F5F5]">
                          Ofertas Comerciais (Opcional)
                        </p>
                        <p className="text-[11px] text-[#A1A1AA]">
                          Desligado por padrão. Nunca usamos dados de saúde para segmentação.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={commercialOffersEnabled}
                        onChange={(e) => setCommercialOffersEnabled(e.target.checked)}
                        className="h-4 w-4 accent-[#CDFA48]"
                      />
                    </label>
                    {commercialOffersEnabled && (
                      <div className="space-y-2 pt-1">
                        <div className="flex flex-wrap gap-1.5">
                          {COMMERCIAL_CATEGORIES.map((c) => {
                            const active = commercialCategories.includes(c.key);
                            return (
                              <button
                                key={c.key}
                                type="button"
                                onClick={() =>
                                  setCommercialCategories((prev) =>
                                    prev.includes(c.key)
                                      ? prev.filter((x) => x !== c.key)
                                      : [...prev, c.key],
                                  )
                                }
                                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                                  active
                                    ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                                    : "border-white/10 bg-[#1c1c1c] text-[#A1A1AA]"
                                }`}
                              >
                                {c.label}
                              </button>
                            );
                          })}
                        </div>
                        <Input
                          label="Limite máximo de ofertas por semana"
                          type="number"
                          min={1}
                          max={14}
                          value={commercialMaxPerWeek}
                          onChange={(e) => setCommercialMaxPerWeek(e.target.value)}
                        />
                      </div>
                    )}
                  </div>

                  <Input
                    label="Frequência mínima dos lembretes (minutos)"
                    type="number"
                    min={15}
                    max={720}
                    value={hydrationFrequencyMin}
                    onChange={(e) => setHydrationFrequencyMin(e.target.value)}
                  />

                  <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#202020] px-3 py-2.5 text-sm">
                    <span className="flex items-center gap-2">
                      <VolumeX className="h-4 w-4 text-[#A1A1AA]" />
                      Ativar horário de silêncio
                    </span>
                    <input
                      type="checkbox"
                      checked={quietHoursEnabled}
                      onChange={(e) => setQuietHoursEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#CDFA48]"
                    />
                  </label>

                  {quietHoursEnabled && (
                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        label="Início silêncio"
                        type="time"
                        value={quietStartTime}
                        onChange={(e) => setQuietStartTime(e.target.value)}
                      />
                      <Input
                        label="Fim silêncio"
                        type="time"
                        value={quietEndTime}
                        onChange={(e) => setQuietEndTime(e.target.value)}
                      />
                    </div>
                  )}

                  <div>
                    <p className="mb-1.5 text-xs font-medium text-[#A1A1AA]">
                      Silenciar tipos específicos:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {EVENT_TYPE_LABELS.map((item) => {
                        const muted = mutedTypes.includes(item.type);
                        return (
                          <button
                            key={item.type}
                            type="button"
                            onClick={() => toggleMutedType(item.type)}
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                              muted
                                ? "border-red-400/40 bg-red-500/15 text-red-200"
                                : "border-white/10 bg-[#1c1c1c] text-[#A1A1AA]"
                            }`}
                          >
                            {muted ? `Silenciado: ${item.label}` : item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Button type="submit" fullWidth loading={busy}>
                    Salvar preferências
                  </Button>
                </form>
              </Card>
            )}

            {/* Filtros por categoria */}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {CATEGORY_TABS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilterCategory(cat.id)}
                  className={`min-h-[34px] shrink-0 rounded-full border px-3 text-xs font-medium transition-colors ${
                    filterCategory === cat.id
                      ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                      : "border-white/10 bg-[#171717] text-[#A1A1AA]"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Próximos lembretes agendados */}
            {data.scheduledReminders && data.scheduledReminders.length > 0 && (
              <Card className="space-y-2 border-sky-400/20 bg-[#121923] p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                  Lembretes agendados ({data.scheduledReminders.length})
                </p>
                {data.scheduledReminders.slice(0, 3).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between text-xs text-[#E4E4E7]"
                  >
                    <span className="truncate">{s.title}</span>
                    <span className="shrink-0 text-[#A1A1AA]">
                      {new Date(s.scheduledFor).toLocaleString("pt-BR")}
                    </span>
                  </div>
                ))}
              </Card>
            )}

            {/* Barra de Filtros & Marcar Todas */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilterUnread(false)}
                  className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold ${
                    !filterUnread
                      ? "bg-[#CDFA48] text-[#090909]"
                      : "bg-[#171717] text-[#A1A1AA]"
                  }`}
                >
                  Todas
                </button>
                <button
                  type="button"
                  onClick={() => setFilterUnread(true)}
                  className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold ${
                    filterUnread
                      ? "bg-[#CDFA48] text-[#090909]"
                      : "bg-[#171717] text-[#A1A1AA]"
                  }`}
                >
                  Não lidas ({data.unreadCount})
                </button>
              </div>

              {data.unreadCount > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleMarkRead()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#171717] px-3 text-xs font-medium text-[#CDFA48]"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Ler todas
                </button>
              )}
            </div>

            {/* Lista de Notificações */}
            {data.notifications.length === 0 ? (
              <Card className="flex flex-col items-center py-10 text-center">
                <BellOff className="h-7 w-7 text-[#A1A1AA]" />
                <p className="mt-2 text-sm font-semibold text-[#F5F5F5]">
                  Nenhuma notificação por aqui
                </p>
                <p className="mt-1 text-xs text-[#A1A1AA]">
                  Novos treinos, metas de corrida, hidratação e avaliações aparecerão aqui.
                </p>
              </Card>
            ) : (
              <div className="space-y-2.5">
                {data.notifications.map((item) => {
                  const isUnread = !item.readAt;
                  return (
                    <Card
                      key={item.id}
                      className={`space-y-2 ${
                        isUnread
                          ? "border-[#CDFA48]/35 bg-[#181b12]"
                          : "border-white/8 bg-[#171717]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            {isUnread && (
                              <span className="h-2 w-2 rounded-full bg-[#CDFA48]" />
                            )}
                            <p className="text-sm font-semibold text-[#F5F5F5]">
                              {item.title}
                            </p>
                          </div>
                          <p className="mt-1 text-xs text-[#D4D4D8]">{item.body}</p>
                        </div>

                        {isUnread && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(item.id)}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#202020] text-[#CDFA48]"
                            aria-label="Marcar como lida"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[#A1A1AA]">
                        <span>
                          {new Date(item.createdAt).toLocaleString("pt-BR")}
                        </span>
                        {item.linkUrl && (
                          <Link
                            href={item.linkUrl}
                            className="font-semibold text-[#CDFA48] hover:underline"
                          >
                            Abrir tela →
                          </Link>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        ) : null}
      </div>
    </StudentShell>
  );
}
