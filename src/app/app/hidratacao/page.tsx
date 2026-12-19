"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Check,
  CloudOff,
  CupSoda,
  Droplets,
  GlassWater,
  Pencil,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { HydrationGlassOrb } from "@/components/hydration/HydrationGlassOrb";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import {
  computeHydrationProgress,
  type HydrationContainerPreset,
  type HydrationDashboardData,
  type HydrationLogDTO,
} from "@/modules/hydration/contracts";
import {
  enqueueHydrationMutation,
  flushHydrationMutations,
  getPendingHydrationMutations,
  loadCachedHydrationSnapshot,
  saveCachedHydrationSnapshot,
} from "@/modules/hydration/offline-store";

function formatHourTime(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

function formatShortDay(localDate: string): string {
  const [y, m, d] = localDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    weekday: "short",
    day: "2-digit",
  }).format(dt);
}

function createUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `hyd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function StudentHydrationPage() {
  const [dashboard, setDashboard] = useState<HydrationDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [isOnline, setIsOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [historyTab, setHistoryTab] = useState<"today" | "week" | "month">("today");
  const [customMl, setCustomMl] = useState("250");
  const [customLabel, setCustomLabel] = useState("Copo extra");

  // Edição inline de log
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editVolumeMl, setEditVolumeMl] = useState("");
  const [editLabel, setEditLabel] = useState("");

  // Configurações & recipientes personalizados
  const [showSettings, setShowSettings] = useState(false);
  const [goalTargetInput, setGoalTargetInput] = useState("2500");
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderIntervalMin, setReminderIntervalMin] = useState("120");
  const [reminderStartTime, setReminderStartTime] = useState("08:00");
  const [reminderEndTime, setReminderEndTime] = useState("21:00");
  const [reminderDaysOfWeek, setReminderDaysOfWeek] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [suspendWhenGoalMet, setSuspendWhenGoalMet] = useState(true);
  const [quietStartHour, setQuietStartHour] = useState("22");
  const [quietEndHour, setQuietEndHour] = useState("7");
  const [timezoneInput, setTimezoneInput] = useState("America/Sao_Paulo");
  const [pulseKey, setPulseKey] = useState(0);
  const [newPresetLabel, setNewPresetLabel] = useState("");
  const [newPresetMl, setNewPresetMl] = useState("350");
  const [newPresetKind, setNewPresetKind] = useState<"cup" | "bottle" | "custom">("bottle");

  const syncSettingsFromDashboard = useCallback((data: HydrationDashboardData) => {
    setGoalTargetInput(String(data.goal.dailyTargetMl));
    setReminderEnabled(data.goal.reminderEnabled);
    setReminderIntervalMin(String(data.goal.reminderIntervalMin));
    setReminderStartTime(data.goal.reminderStartTime || "08:00");
    setReminderEndTime(data.goal.reminderEndTime || "21:00");
    setReminderDaysOfWeek(
      data.goal.reminderDaysOfWeek && data.goal.reminderDaysOfWeek.length > 0
        ? data.goal.reminderDaysOfWeek
        : [0, 1, 2, 3, 4, 5, 6],
    );
    setSuspendWhenGoalMet(data.goal.suspendWhenGoalMet ?? true);
    setQuietStartHour(String(data.goal.quietStartHour));
    setQuietEndHour(String(data.goal.quietEndHour));
    setTimezoneInput(data.timezone);
  }, []);

  const loadDashboard = useCallback(async () => {
    const cached = loadCachedHydrationSnapshot();
    const pendingTotal = getPendingHydrationMutations().length;

    try {
      if (typeof navigator !== "undefined" && navigator.onLine && pendingTotal > 0) {
        const flushed = await flushHydrationMutations();
        setPendingCount(getPendingHydrationMutations().length);
        if (flushed.dashboard) {
          setError(null);
          setDashboard(flushed.dashboard);
          syncSettingsFromDashboard(flushed.dashboard);
          setLoading(false);
          return;
        }
      }

      const res = await fetch("/api/student/hydration", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setPendingCount(pendingTotal);
        setError("Faça login como aluno para acessar seu controle de hidratação.");
        setLoading(false);
        return;
      }
      if (!res.ok) {
        throw new Error("Falha ao carregar hidratação.");
      }
      const data = (await res.json()) as HydrationDashboardData;
      setError(null);
      setPendingCount(getPendingHydrationMutations().length);
      setDashboard(data);
      saveCachedHydrationSnapshot(data);
      syncSettingsFromDashboard(data);
    } catch {
      setPendingCount(pendingTotal);
      if (cached) {
        setDashboard(cached);
        syncSettingsFromDashboard(cached);
      } else {
        setError("Sem conexão e sem dados em cache no dispositivo.");
      }
    } finally {
      setLoading(false);
    }
  }, [syncSettingsFromDashboard]);

  useEffect(() => {
    const syncInitial = window.setTimeout(() => {
      setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
      const cached = loadCachedHydrationSnapshot();
      if (cached) {
        setDashboard(cached);
        syncSettingsFromDashboard(cached);
      }
      setPendingCount(getPendingHydrationMutations().length);
      void loadDashboard();
    }, 0);

    const handleOnline = () => {
      setIsOnline(true);
      void loadDashboard();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.clearTimeout(syncInitial);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [loadDashboard, syncSettingsFromDashboard]);

  const applyOptimisticCreate = (volumeMl: number, containerLabel: string, mutationId: string) => {
    if (!dashboard) return;
    const nowIso = new Date().toISOString();
    const nextLog: HydrationLogDTO = {
      id: `local-${mutationId}`,
      volumeMl,
      containerLabel,
      localDate: dashboard.todayDate,
      loggedAt: nowIso,
      clientMutationId: mutationId,
      notes: "Pendente de sincronização",
    };
    const nextTotal = dashboard.todayTotalMl + volumeMl;
    const prog = computeHydrationProgress(nextTotal, dashboard.goal.dailyTargetMl);
    const updated: HydrationDashboardData = {
      ...dashboard,
      todayTotalMl: nextTotal,
      todayPercent: prog.percent,
      remainingMl: prog.remainingMl,
      todayLogs: [nextLog, ...dashboard.todayLogs],
    };
    setDashboard(updated);
    saveCachedHydrationSnapshot(updated);
  };

  async function handleQuickLog(volumeMl: number, containerLabel: string) {
    if (!dashboard || busy) return;
    setPulseKey((k) => k + 1);
    const safeVol = Math.max(10, Math.min(5000, Math.round(volumeMl)));
    const clientMutationId = createUuid();
    const nowIso = new Date().toISOString();
    setError(null);
    setFeedback(null);

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueHydrationMutation({
        clientMutationId,
        action: "CREATE",
        queuedAt: nowIso,
        payload: {
          volumeMl: safeVol,
          containerLabel,
          loggedAt: nowIso,
          localDate: dashboard.todayDate,
        },
      });
      setPendingCount(getPendingHydrationMutations().length);
      applyOptimisticCreate(safeVol, containerLabel, clientMutationId);
      setFeedback(`+${safeVol} ml salvos offline neste aparelho.`);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/student/hydration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volumeMl: safeVol,
          containerLabel,
          loggedAt: nowIso,
          localDate: dashboard.todayDate,
          clientMutationId,
        }),
      });
      if (!res.ok) {
        throw new Error("REQUEST_FAILED");
      }
      const data = (await res.json()) as { dashboard: HydrationDashboardData };
      setDashboard(data.dashboard);
      saveCachedHydrationSnapshot(data.dashboard);
      setFeedback(`+${safeVol} ml (${containerLabel}) registrados.`);
    } catch {
      enqueueHydrationMutation({
        clientMutationId,
        action: "CREATE",
        queuedAt: nowIso,
        payload: {
          volumeMl: safeVol,
          containerLabel,
          loggedAt: nowIso,
          localDate: dashboard.todayDate,
        },
      });
      setPendingCount(getPendingHydrationMutations().length);
      applyOptimisticCreate(safeVol, containerLabel, clientMutationId);
      setFeedback(`Sem conexão: +${safeVol} ml enfileirados para sincronizar.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(log: HydrationLogDTO) {
    const parsedVol = Number(editVolumeMl);
    if (!Number.isFinite(parsedVol) || parsedVol < 10) {
      setError("Informe um volume válido (mínimo 10 ml).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/hydration/${log.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volumeMl: Math.round(parsedVol),
          containerLabel: editLabel.trim() || log.containerLabel,
        }),
      });
      if (!res.ok) throw new Error("Falha ao atualizar registro.");
      const data = (await res.json()) as { dashboard: HydrationDashboardData };
      setDashboard(data.dashboard);
      saveCachedHydrationSnapshot(data.dashboard);
      setEditingLogId(null);
      setFeedback("Registro atualizado.");
    } catch {
      setError("Não foi possível editar agora (verifique sua conexão).");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteLog(log: HydrationLogDTO) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/hydration/${log.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Falha ao remover registro.");
      const data = (await res.json()) as { dashboard: HydrationDashboardData };
      setDashboard(data.dashboard);
      saveCachedHydrationSnapshot(data.dashboard);
      setFeedback("Registro removido.");
    } catch {
      setError("Não foi possível remover o registro agora.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveGoal(nextContainers?: HydrationContainerPreset[]) {
    if (!dashboard) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/student/hydration", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dailyTargetMl: Math.max(500, Math.min(8000, Number(goalTargetInput) || 2500)),
          reminderEnabled,
          reminderIntervalMin: Math.max(15, Math.min(480, Number(reminderIntervalMin) || 120)),
          reminderStartTime,
          reminderEndTime,
          reminderDaysOfWeek,
          suspendWhenGoalMet,
          quietStartHour: Math.max(0, Math.min(23, Number(quietStartHour) || 22)),
          quietEndHour: Math.max(0, Math.min(23, Number(quietEndHour) || 7)),
          timezone: timezoneInput.trim() || "America/Sao_Paulo",
          containers: nextContainers,
        }),
      });
      if (!res.ok) throw new Error("Falha ao salvar meta.");
      const data = (await res.json()) as { dashboard: HydrationDashboardData };
      setDashboard(data.dashboard);
      saveCachedHydrationSnapshot(data.dashboard);
      syncSettingsFromDashboard(data.dashboard);
      setFeedback("Configurações de hidratação salvas.");
    } catch {
      setError("Erro ao salvar configurações de hidratação.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddCustomContainer() {
    if (!dashboard) return;
    const vol = Math.round(Number(newPresetMl));
    if (!newPresetLabel.trim() || !Number.isFinite(vol) || vol < 50 || vol > 5000) {
      setError("Informe nome e volume entre 50 ml e 5000 ml.");
      return;
    }
    const nextContainers: HydrationContainerPreset[] = [
      ...dashboard.goal.containers,
      {
        id: `custom-${Date.now()}`,
        label: newPresetLabel.trim().slice(0, 60),
        volumeMl: vol,
        kind: newPresetKind,
      },
    ];
    setNewPresetLabel("");
    await handleSaveGoal(nextContainers);
  }

  async function handleRemoveContainer(id: string) {
    if (!dashboard || dashboard.goal.containers.length <= 1) return;
    const nextContainers = dashboard.goal.containers.filter((c) => c.id !== id);
    await handleSaveGoal(nextContainers);
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/app/rotina"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#171717] text-[#F5F5F5]"
              aria-label="Voltar para Minha Rotina"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-semibold text-[#F5F5F5]">Hidratação</h1>
              <p className="text-xs text-[#A1A1AA]">
                {dashboard ? `Hoje (${dashboard.todayDate})` : "Controle diário"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSettings((prev) => !prev)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#171717] text-[#F5F5F5] hover:border-sky-400/50"
            aria-label="Configurar meta e lembretes"
          >
            <Settings2 className="h-4 w-4" />
          </button>
        </div>
      }
    >
      <div className="space-y-4 py-4">
        {(!isOnline || pendingCount > 0) && (
          <Card className="border-sky-400/30 bg-sky-950/30 py-3">
            <div className="flex items-center justify-between gap-3 text-xs text-sky-200">
              <div className="flex items-center gap-2">
                {isOnline ? <CloudOff className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                <span>
                  {isOnline
                    ? `${pendingCount} registro(s) aguardando sincronização`
                    : "Modo offline ativo — novos registros ficam salvos no celular"}
                </span>
              </div>
              {isOnline && pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => void loadDashboard()}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-400/20 px-2.5 py-1 font-medium text-sky-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sincronizar
                </button>
              )}
            </div>
          </Card>
        )}

        {error && (
          <Card className="border-red-400/30 bg-red-500/10 py-3 text-sm text-red-200">
            {error}
          </Card>
        )}

        {feedback && (
          <Card className="border-sky-400/30 bg-sky-500/10 py-2.5 text-sm text-sky-200">
            {feedback}
          </Card>
        )}

        {loading && !dashboard ? (
          <Card className="py-12 text-center text-sm text-[#A1A1AA]">
            Carregando seu controle de hidratação...
          </Card>
        ) : dashboard ? (
          <>
            {/* Esfera Glassmorphism 3D desacoplada */}
            <Card className="border-sky-400/20 bg-gradient-to-b from-[#0f172a] via-[#101826] to-[#171717]">
              <HydrationGlassOrb
                totalMl={dashboard.todayTotalMl}
                targetMl={dashboard.goal.dailyTargetMl}
                percent={dashboard.todayPercent}
                remainingMl={dashboard.remainingMl}
                pulseKey={pulseKey}
              />

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-[#A1A1AA]">
                <Badge tone="neutral">Fuso: {dashboard.timezone}</Badge>
                {dashboard.lastLoggedAt && (
                  <Badge tone="neutral">
                    Último: {formatHourTime(dashboard.lastLoggedAt, dashboard.timezone)}
                  </Badge>
                )}
                {dashboard.goal.reminderEnabled && (
                  <Badge tone="neutral">
                    <Bell className="h-3 w-3 text-sky-400" />
                    {dashboard.goal.reminderStartTime}–{dashboard.goal.reminderEndTime} ({dashboard.goal.reminderIntervalMin} min)
                  </Badge>
                )}
              </div>
            </Card>

            {/* Configurações de Meta, Fuso, Lembretes e Recipientes */}
            {showSettings && (
              <Card className="space-y-4 border-sky-400/30 bg-[#141a24]">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#F5F5F5]">
                    Meta, Lembretes e Recipientes
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowSettings(false)}
                    className="text-[#A1A1AA] hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Meta diária (ml)"
                    type="number"
                    min={500}
                    max={8000}
                    value={goalTargetInput}
                    onChange={(e) => setGoalTargetInput(e.target.value)}
                  />
                  <Input
                    label="Intervalo lembrete (min)"
                    type="number"
                    min={15}
                    max={480}
                    value={reminderIntervalMin}
                    onChange={(e) => setReminderIntervalMin(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Silêncio início (h)"
                    type="number"
                    min={0}
                    max={23}
                    value={quietStartHour}
                    onChange={(e) => setQuietStartHour(e.target.value)}
                  />
                  <Input
                    label="Silêncio fim (h)"
                    type="number"
                    min={0}
                    max={23}
                    value={quietEndHour}
                    onChange={(e) => setQuietEndHour(e.target.value)}
                  />
                </div>

                <Input
                  label="Fuso horário (reinício à meia-noite local)"
                  value={timezoneInput}
                  onChange={(e) => setTimezoneInput(e.target.value)}
                  hint="Ex.: America/Sao_Paulo, America/Manaus, Europe/Lisbon"
                />

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Lembretes: início"
                    type="time"
                    value={reminderStartTime}
                    onChange={(e) => setReminderStartTime(e.target.value)}
                  />
                  <Input
                    label="Lembretes: fim"
                    type="time"
                    value={reminderEndTime}
                    onChange={(e) => setReminderEndTime(e.target.value)}
                  />
                </div>

                <div>
                  <p className="mb-1.5 text-xs text-[#A1A1AA]">Dias da semana</p>
                  <div className="grid grid-cols-7 gap-1">
                    {["D", "S", "T", "Q", "Q", "S", "S"].map((label, dow) => {
                      const active = reminderDaysOfWeek.includes(dow);
                      return (
                        <button
                          key={`dow-${dow}`}
                          type="button"
                          onClick={() =>
                            setReminderDaysOfWeek((prev) =>
                              prev.includes(dow)
                                ? prev.filter((x) => x !== dow)
                                : [...prev, dow].sort(),
                            )
                          }
                          className={`min-h-[36px] rounded-lg border text-xs font-bold ${
                            active
                              ? "border-sky-400 bg-sky-500/25 text-white"
                              : "border-white/10 bg-[#171717] text-[#71717A]"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#171717] px-3.5 py-3 text-sm text-[#F5F5F5]">
                  <span>Suspender lembretes ao bater a meta</span>
                  <input
                    type="checkbox"
                    checked={suspendWhenGoalMet}
                    onChange={(e) => setSuspendWhenGoalMet(e.target.checked)}
                    className="h-4 w-4 accent-sky-400"
                  />
                </label>

                <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#171717] px-3.5 py-3 text-sm text-[#F5F5F5]">
                  <span>Ativar lembretes de hidratação</span>
                  <input
                    type="checkbox"
                    checked={reminderEnabled}
                    onChange={(e) => setReminderEnabled(e.target.checked)}
                    className="h-4 w-4 accent-sky-400"
                  />
                </label>

                <Button
                  type="button"
                  fullWidth
                  loading={busy}
                  onClick={() => void handleSaveGoal()}
                >
                  Salvar preferências
                </Button>

                <div className="border-t border-white/10 pt-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Recipientes personalizados
                  </p>
                  <div className="space-y-2">
                    {dashboard.goal.containers.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-xl bg-[#171717] px-3 py-2 text-sm"
                      >
                        <span className="text-[#F5F5F5]">
                          {item.label} • <strong className="text-sky-300">{item.volumeMl} ml</strong>
                        </span>
                        {dashboard.goal.containers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveContainer(item.id)}
                            className="p-1 text-[#A1A1AA] hover:text-red-400"
                            aria-label={`Remover ${item.label}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      placeholder="Nome (ex: Garrafa academia)"
                      value={newPresetLabel}
                      onChange={(e) => setNewPresetLabel(e.target.value)}
                      className="min-h-[44px] rounded-xl border border-white/10 bg-[#171717] px-3 text-sm text-white"
                    />
                    <input
                      type="number"
                      placeholder="ml"
                      value={newPresetMl}
                      onChange={(e) => setNewPresetMl(e.target.value)}
                      className="min-h-[44px] rounded-xl border border-white/10 bg-[#171717] px-3 text-sm text-white"
                    />
                    <select
                      value={newPresetKind}
                      onChange={(e) =>
                        setNewPresetKind(e.target.value as "cup" | "bottle" | "custom")
                      }
                      className="min-h-[44px] rounded-xl border border-white/10 bg-[#171717] px-3 text-sm text-white"
                    >
                      <option value="bottle">Garrafa</option>
                      <option value="cup">Copo</option>
                      <option value="custom">Outro</option>
                    </select>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    fullWidth
                    className="mt-2"
                    onClick={() => void handleAddCustomContainer()}
                  >
                    <Plus className="h-4 w-4" />
                    Adicionar recipiente
                  </Button>
                </div>
              </Card>
            )}

            {/* Atalhos rápidos por copos e garrafas */}
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  Registrar consumo rápido
                </h2>
                <Droplets className="h-4 w-4 text-sky-400" />
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {dashboard.goal.containers.map((container) => (
                  <button
                    key={container.id}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleQuickLog(container.volumeMl, container.label)
                    }
                    className="flex min-h-[64px] flex-col items-start justify-between rounded-2xl border border-sky-400/20 bg-[#242424] p-3 text-left transition-colors hover:border-sky-400/60 hover:bg-[#19283c] active:scale-[0.99] disabled:opacity-50"
                  >
                    <div className="flex w-full items-center justify-between text-sky-300">
                      {container.kind === "cup" ? (
                        <GlassWater className="h-4 w-4" />
                      ) : (
                        <CupSoda className="h-4 w-4" />
                      )}
                      <span className="text-xs font-bold tabular-nums">
                        +{container.volumeMl} ml
                      </span>
                    </div>
                    <span className="mt-1 line-clamp-1 text-xs font-medium text-[#F5F5F5]">
                      {container.label}
                    </span>
                  </button>
                ))}
              </div>

              {/* Volume manual personalizado */}
              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="Descrição"
                  className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#111111] px-3 text-sm text-white"
                />
                <input
                  type="number"
                  min={10}
                  max={5000}
                  value={customMl}
                  onChange={(e) => setCustomMl(e.target.value)}
                  placeholder="ml"
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 text-sm text-white sm:w-28"
                />
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleQuickLog(Number(customMl) || 250, customLabel || "Avulso")
                  }
                >
                  <Plus className="h-4 w-4" />
                  Adicionar
                </Button>
              </div>
            </Card>

            {/* Abas de Histórico: Hoje / Semana / Mês */}
            <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-[#171717] p-1">
              {(
                [
                  { id: "today", label: "Hoje" },
                  { id: "week", label: "Semana" },
                  { id: "month", label: "Mês" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHistoryTab(tab.id)}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
                    historyTab === tab.id
                      ? "bg-sky-500 text-[#04101d]"
                      : "text-[#A1A1AA] hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {historyTab === "today" && (
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#F5F5F5]">
                    Registros individuais de hoje
                  </h3>
                  <span className="text-xs text-[#A1A1AA]">
                    {dashboard.todayLogs.length} registro(s)
                  </span>
                </div>

                {dashboard.todayLogs.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#A1A1AA]">
                    Nenhum consumo registrado hoje ainda.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {dashboard.todayLogs.map((log) => {
                      const isEditing = editingLogId === log.id;
                      const isLocalOnly = log.id.startsWith("local-");

                      return (
                        <div
                          key={log.id}
                          className="rounded-xl border border-white/8 bg-[#202020] p-3"
                        >
                          {isEditing ? (
                            <div className="space-y-2">
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={editLabel}
                                  onChange={(e) => setEditLabel(e.target.value)}
                                  className="min-h-[40px] flex-1 rounded-lg border border-white/10 bg-[#121212] px-2.5 text-sm text-white"
                                />
                                <input
                                  type="number"
                                  value={editVolumeMl}
                                  onChange={(e) => setEditVolumeMl(e.target.value)}
                                  className="min-h-[40px] w-24 rounded-lg border border-white/10 bg-[#121212] px-2.5 text-sm text-white"
                                />
                              </div>
                              <div className="flex justify-end gap-2">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  onClick={() => setEditingLogId(null)}
                                >
                                  Cancelar
                                </Button>
                                <Button
                                  type="button"
                                  onClick={() => void handleSaveEdit(log)}
                                >
                                  <Check className="h-4 w-4" />
                                  Salvar
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-[#F5F5F5]">
                                  +{log.volumeMl} ml • {log.containerLabel}
                                </p>
                                <p className="text-xs text-[#A1A1AA]">
                                  {formatHourTime(log.loggedAt, dashboard.timezone)}
                                  {isLocalOnly ? " • Aguardando sincronização" : ""}
                                </p>
                              </div>

                              {!isLocalOnly && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingLogId(log.id);
                                      setEditVolumeMl(String(log.volumeMl));
                                      setEditLabel(log.containerLabel);
                                    }}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/5 hover:text-white"
                                    aria-label="Corrigir registro"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteLog(log)}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-red-500/10 hover:text-red-400"
                                    aria-label="Excluir registro"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            )}

            {historyTab === "week" && (
              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#F5F5F5]">
                    Matriz semanal
                  </h3>
                  <span className="text-xs tabular-nums text-sky-300">
                    Média: {dashboard.weeklyStats.averageDailyMl} ml/dia
                    {dashboard.weeklyStats.deltaPercent !== null && (
                      <span className="ml-1.5 text-[#A1A1AA]">
                        ({dashboard.weeklyStats.deltaPercent >= 0 ? "+" : ""}
                        {dashboard.weeklyStats.deltaPercent}% vs ant.)
                      </span>
                    )}
                  </span>
                </div>

                {/* Matriz de blocos 25%/50%/75%/100% inspirada na ref 1 */}
                <div className="grid grid-cols-7 gap-2 pt-1">
                  {dashboard.weeklySummary.map((day) => {
                    const isToday = day.localDate === dashboard.todayDate;
                    return (
                      <div key={`mx-${day.localDate}`} className="flex flex-col items-center gap-1.5">
                        <div className="flex flex-col-reverse gap-1">
                          {[25, 50, 75, 100].map((threshold) => {
                            const lit = day.percent >= threshold;
                            return (
                              <span
                                key={threshold}
                                className={`h-4 w-7 rounded-[5px] transition-colors ${
                                  lit
                                    ? threshold === 100
                                      ? "bg-[#CDFA48]"
                                      : "bg-sky-400"
                                    : "bg-[#242424]"
                                }`}
                              />
                            );
                          })}
                        </div>
                        <span
                          className={`text-[10px] ${
                            isToday ? "font-bold text-sky-300" : "text-[#A1A1AA]"
                          }`}
                        >
                          {formatShortDay(day.localDate).slice(0, 3)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-2.5 border-t border-white/8 pt-3">
                  {dashboard.weeklySummary.map((day) => {
                    const widthPct = Math.min(100, day.percent);
                    const isToday = day.localDate === dashboard.todayDate;
                    return (
                      <div key={day.localDate} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className={isToday ? "font-semibold text-sky-300" : "text-[#A1A1AA]"}>
                            {formatShortDay(day.localDate)} {isToday ? "(Hoje)" : ""}
                          </span>
                          <span className="tabular-nums text-[#F5F5F5]">
                            {day.totalMl} / {day.targetMl} ml ({day.percent}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#242424]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {historyTab === "month" && (
              <Card className="space-y-4">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[#202020] p-3">
                    <p className="text-[11px] text-[#A1A1AA]">Total mês</p>
                    <p className="mt-1 text-base font-bold tabular-nums text-sky-300">
                      {(dashboard.monthlySummary.totalMl / 1000).toFixed(1)} L
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#202020] p-3">
                    <p className="text-[11px] text-[#A1A1AA]">Média/dia</p>
                    <p className="mt-1 text-base font-bold tabular-nums text-white">
                      {dashboard.monthlySummary.averageDailyMl} ml
                    </p>
                    {dashboard.monthlySummary.deltaPercent !== null && (
                      <p className="text-[10px] text-[#A1A1AA]">
                        {dashboard.monthlySummary.deltaPercent >= 0 ? "+" : ""}
                        {dashboard.monthlySummary.deltaPercent}% vs ant.
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl bg-[#202020] p-3">
                    <p className="text-[11px] text-[#A1A1AA]">Metas batidas</p>
                    <p className="mt-1 text-base font-bold tabular-nums text-[#CDFA48]">
                      {dashboard.monthlySummary.daysGoalMet} d ({dashboard.monthlySummary.goalMetPercent}%)
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {dashboard.monthlySummary.days.map((day) => {
                    const dayNum = day.localDate.slice(8, 10);
                    const hit = day.percent >= 100;
                    const hasSome = day.totalMl > 0;
                    return (
                      <div
                        key={day.localDate}
                        title={`${day.localDate}: ${day.totalMl} ml (${day.percent}%)`}
                        className={`flex flex-col items-center justify-center rounded-xl border py-2 text-xs ${
                          hit
                            ? "border-sky-400/50 bg-sky-500/25 text-white"
                            : hasSome
                              ? "border-sky-400/20 bg-sky-950/30 text-sky-200"
                              : "border-white/5 bg-[#1b1b1b] text-[#71717A]"
                        }`}
                      >
                        <span className="font-semibold tabular-nums">{dayNum}</span>
                        <span className="text-[10px] tabular-nums">{day.percent}%</span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </>
        ) : null}
      </div>
    </StudentShell>
  );
}
