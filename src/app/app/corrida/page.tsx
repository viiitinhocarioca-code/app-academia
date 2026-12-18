"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Footprints,
  Pause,
  Play,
  Plus,
  Square,
  Timer,
  Trees,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Button, Card, Input, ProgressBar } from "@/components/ui/primitives";
import {
  computeLiveElapsedSeconds,
  computePaceSecPerKm,
  formatDurationClock,
  formatPace,
  type RunningSessionEnvironment,
  type StudentRunningDashboardData,
} from "@/modules/running/contracts";

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function envLabel(env: string): string {
  if (env === "STREET") return "Rua";
  if (env === "TREADMILL") return "Esteira";
  return "Rua ou Esteira";
}

export default function StudentRunningPage() {
  const [dashboard, setDashboard] = useState<StudentRunningDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedEnv, setSelectedEnv] = useState<RunningSessionEnvironment>("STREET");
  const [liveSeconds, setLiveSeconds] = useState(0);

  // Finalização de cronômetro
  const [finishDistanceKm, setFinishDistanceKm] = useState("5.0");
  const [finishNotes, setFinishNotes] = useState("");

  // Registro manual completo
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualDistanceKm, setManualDistanceKm] = useState("3.5");
  const [manualMinutes, setManualMinutes] = useState("22");
  const [manualNotes, setManualNotes] = useState("");

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/student/running", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setError("Faça login como aluno vinculado a um personal para acessar sua corrida.");
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error("Falha ao carregar dados de corrida.");
      const data = (await res.json()) as StudentRunningDashboardData;
      setError(null);
      setDashboard(data);
      if (data.prescription?.allowedEnvironment === "TREADMILL") {
        setSelectedEnv("TREADMILL");
      } else if (data.prescription?.allowedEnvironment === "STREET") {
        setSelectedEnv("STREET");
      }
    } catch {
      setError("Não foi possível carregar os dados de corrida.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadDashboard]);

  // Atualiza cronômetro baseado em timestamps persistidos (nunca apenas decremento/incremento local isolado)
  useEffect(() => {
    const active = dashboard?.activeSession;
    if (!active) {
      return;
    }

    const syncClock = () => {
      setLiveSeconds(computeLiveElapsedSeconds(active));
    };

    const initialTick = window.setTimeout(syncClock, 0);
    if (active.status !== "IN_PROGRESS") {
      return () => window.clearTimeout(initialTick);
    }

    const id = window.setInterval(syncClock, 500);
    const onVisibility = () => syncClock();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(initialTick);
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [dashboard?.activeSession]);

  async function handleStartTimer() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/student/running/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "TIMER",
          environment: selectedEnv,
          clientSessionUuid:
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível iniciar a corrida.");
        return;
      }
      setDashboard(data.dashboard);
      setFeedback(`Corrida iniciada (${envLabel(selectedEnv)}).`);
    } catch {
      setError("Erro de conexão ao iniciar corrida.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTimerAction(action: "PAUSE" | "RESUME" | "FINISH" | "CANCEL") {
    if (!dashboard?.activeSession || busy) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = { action };
      if (action === "FINISH") {
        const dist = Number(finishDistanceKm.replace(",", "."));
        if (!Number.isFinite(dist) || dist <= 0) {
          setError("Informe a distância percorrida (km) antes de concluir.");
          setBusy(false);
          return;
        }
        payload.distanceKm = dist;
        payload.notes = finishNotes.trim() || null;
      }

      const res = await fetch(
        `/api/student/running/sessions/${dashboard.activeSession.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao atualizar corrida.");
        return;
      }
      setDashboard(data.dashboard);
      if (action === "FINISH") {
        setFinishNotes("");
        setFeedback("Corrida concluída e salva no seu histórico!");
      }
    } catch {
      setError("Erro de conexão ao atualizar corrida.");
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const dist = Number(manualDistanceKm.replace(",", "."));
    const mins = Number(manualMinutes.replace(",", "."));
    if (!Number.isFinite(dist) || dist < 0.05 || !Number.isFinite(mins) || mins < 1) {
      setError("Informe distância (>= 0.05 km) e tempo (>= 1 min).");
      return;
    }

    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/student/running/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "MANUAL",
          environment: selectedEnv,
          distanceKm: Number(dist.toFixed(2)),
          durationSeconds: Math.round(mins * 60),
          notes: manualNotes.trim() || null,
          clientSessionUuid:
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível salvar o registro manual.");
        return;
      }
      setDashboard(data.dashboard);
      setShowManualForm(false);
      setManualNotes("");
      setFeedback(`Corrida de ${dist.toFixed(2)} km registrada manualmente.`);
    } catch {
      setError("Erro de conexão ao salvar corrida manual.");
    } finally {
      setBusy(false);
    }
  }

  const allowedEnv = dashboard?.prescription?.allowedEnvironment ?? "BOTH";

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
              <h1 className="text-base font-semibold text-[#F5F5F5]">Corrida</h1>
              <p className="text-xs text-[#A1A1AA]">
                Metas diárias, cronômetro e histórico real
              </p>
            </div>
          </div>

          <Badge tone="accent">
            <Footprints className="h-3.5 w-3.5" />
            {dashboard ? `${dashboard.todayCompletedKm.toFixed(1)} km` : "--"}
          </Badge>
        </div>
      }
    >
      <div className="space-y-4 py-4">
        {error && (
          <Card className="border-red-400/30 bg-red-500/10 py-3 text-sm text-red-200">
            {error}
          </Card>
        )}
        {feedback && (
          <Card className="border-[#CDFA48]/30 bg-[#CDFA48]/10 py-2.5 text-sm text-[#e8ff9c]">
            {feedback}
          </Card>
        )}

        {loading ? (
          <Card className="py-12 text-center text-sm text-[#A1A1AA]">
            Carregando seu módulo de corrida...
          </Card>
        ) : dashboard ? (
          <>
            {/* Resumo diário & prescrição */}
            <Card className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#A1A1AA]">
                    Objetivo de hoje
                  </p>
                  <p className="mt-1 text-3xl font-bold tabular-nums text-[#F5F5F5]">
                    {dashboard.todayCompletedKm.toFixed(2)}{" "}
                    <span className="text-base font-medium text-[#A1A1AA]">
                      / {dashboard.todayTargetKm > 0 ? `${dashboard.todayTargetKm.toFixed(1)} km` : "Livre"}
                    </span>
                  </p>
                </div>

                <Badge tone={dashboard.todayRemainingKm === 0 && dashboard.todayTargetKm > 0 ? "success" : "neutral"}>
                  {dashboard.todayTargetKm > 0
                    ? dashboard.todayRemainingKm > 0
                      ? `Faltam ${dashboard.todayRemainingKm.toFixed(2)} km`
                      : "Meta diária concluída"
                    : "Sem meta fixa"}
                </Badge>
              </div>

              {dashboard.todayTargetKm > 0 && (
                <ProgressBar
                  value={dashboard.todayCompletedKm}
                  max={dashboard.todayTargetKm}
                  label="Progresso diário"
                />
              )}

              {dashboard.prescription ? (
                <div className="rounded-xl border border-white/8 bg-[#202020] p-3 text-xs text-[#A1A1AA] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#F5F5F5]">
                      Prescrição do personal
                    </span>
                    <span>
                      Semana: <strong className="text-[#CDFA48]">{dashboard.weeklyCompletedKm.toFixed(1)}</strong> /{" "}
                      {dashboard.weeklyTargetKm.toFixed(1)} km
                    </span>
                  </div>
                  <p>
                    Ambiente autorizado:{" "}
                    <strong className="text-white">{envLabel(dashboard.prescription.allowedEnvironment)}</strong>
                    {dashboard.prescription.expectedDurationMin
                      ? ` • Duração prevista: ${dashboard.prescription.expectedDurationMin} min`
                      : ""}
                    {dashboard.prescription.targetPaceSecPerKm
                      ? ` • Pace alvo: ${formatPace(dashboard.prescription.targetPaceSecPerKm)}`
                      : ""}
                  </p>
                  <p>
                    {dashboard.prescription.allowMultipleSessions
                      ? "Permitido dividir a distância em múltiplas sessões no mesmo dia."
                      : "Sessão única por dia configurada pelo personal."}
                  </p>
                  {dashboard.prescription.notes && (
                    <p className="border-t border-white/8 pt-1.5 text-[#D4D4D8]">
                      Orientações: {dashboard.prescription.notes}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#A1A1AA]">
                  Seu personal ainda não cadastrou uma prescrição fixa de corrida. Você já pode registrar treinos livres manualmente ou via cronômetro.
                </p>
              )}
            </Card>

            {/* Calendário semanal */}
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                  <CalendarDays className="h-4 w-4 text-[#CDFA48]" />
                  Semana atual
                </h2>
                <span className="text-xs text-[#A1A1AA]">
                  {dashboard.weeklyCompletedKm.toFixed(1)} km acumulados
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {dashboard.weeklyCalendar.map((day) => {
                  const isToday = day.localDate === dashboard.todayDate;
                  return (
                    <div
                      key={day.localDate}
                      className={`flex flex-col items-center rounded-xl border p-2 text-center ${
                        isToday
                          ? "border-[#CDFA48] bg-[#CDFA48]/12"
                          : day.completedKm > 0
                            ? "border-emerald-400/35 bg-emerald-500/10"
                            : "border-white/8 bg-[#1b1b1b]"
                      }`}
                    >
                      <span className="text-[10px] font-medium text-[#A1A1AA]">
                        {WEEKDAY_SHORT[day.dayOfWeek]}
                      </span>
                      <span className="mt-0.5 text-xs font-bold text-[#F5F5F5]">
                        {day.localDate.slice(8, 10)}
                      </span>
                      <span className="mt-1 text-[10px] font-semibold tabular-nums text-[#CDFA48]">
                        {day.completedKm > 0
                          ? `${day.completedKm.toFixed(1)}k`
                          : day.isRunDay
                            ? "Correr"
                            : day.isRestDay
                              ? "Desc."
                              : "--"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Área de Execução: Cronômetro ou Seleção Rua/Esteira + Manual */}
            {dashboard.activeSession ? (
              <Card className="space-y-4 border-[#CDFA48]/35 bg-[#151811]">
                <div className="flex items-center justify-between">
                  <div>
                    <Badge tone="accent">
                      {dashboard.activeSession.status === "PAUSED"
                        ? "Pausada"
                        : "Em andamento"}
                    </Badge>
                    <p className="mt-1 text-sm font-semibold text-[#F5F5F5]">
                      Corrida na {envLabel(dashboard.activeSession.environment)}
                    </p>
                  </div>
                  <Timer className="h-6 w-6 text-[#CDFA48]" />
                </div>

                <div className="py-3 text-center">
                  <p className="text-5xl font-bold tracking-tight tabular-nums text-white">
                    {formatDurationClock(liveSeconds)}
                  </p>
                  <p className="mt-1 text-xs text-[#A1A1AA]">
                    Tempo real persistido no servidor (sobrevive a bloqueio de tela e recarregamento)
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {dashboard.activeSession.status === "IN_PROGRESS" ? (
                    <Button
                      type="button"
                      variant="secondary"
                      loading={busy}
                      onClick={() => void handleTimerAction("PAUSE")}
                    >
                      <Pause className="h-4 w-4" />
                      Pausar
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      loading={busy}
                      onClick={() => void handleTimerAction("RESUME")}
                    >
                      <Play className="h-4 w-4" />
                      Retomar
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="danger"
                    loading={busy}
                    onClick={() => void handleTimerAction("CANCEL")}
                  >
                    <Square className="h-4 w-4" />
                    Descartar
                  </Button>
                </div>

                <div className="space-y-2.5 border-t border-white/10 pt-3">
                  <Input
                    label="Distância percorrida para concluir (km)"
                    type="number"
                    step="0.01"
                    min="0.05"
                    value={finishDistanceKm}
                    onChange={(e) => setFinishDistanceKm(e.target.value)}
                  />
                  <Input
                    label="Observações opcionais"
                    value={finishNotes}
                    onChange={(e) => setFinishNotes(e.target.value)}
                    placeholder="Sensação de esforço, terreno, etc."
                  />
                  <Button
                    type="button"
                    fullWidth
                    size="lg"
                    loading={busy}
                    onClick={() => void handleTimerAction("FINISH")}
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    Finalizar corrida
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="space-y-4">
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  Escolher ambiente e iniciar
                </h2>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={allowedEnv === "TREADMILL"}
                    onClick={() => setSelectedEnv("STREET")}
                    className={`flex min-h-[58px] items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-semibold transition-colors ${
                      selectedEnv === "STREET"
                        ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                        : "border-white/10 bg-[#202020] text-[#F5F5F5]"
                    } disabled:opacity-35`}
                  >
                    <Trees className="h-4 w-4" />
                    Corrida na Rua
                  </button>

                  <button
                    type="button"
                    disabled={allowedEnv === "STREET"}
                    onClick={() => setSelectedEnv("TREADMILL")}
                    className={`flex min-h-[58px] items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-semibold transition-colors ${
                      selectedEnv === "TREADMILL"
                        ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                        : "border-white/10 bg-[#202020] text-[#F5F5F5]"
                    } disabled:opacity-35`}
                  >
                    <Footprints className="h-4 w-4" />
                    Esteira
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <Button
                    type="button"
                    size="lg"
                    loading={busy}
                    onClick={() => void handleStartTimer()}
                  >
                    <Play className="h-4 w-4" />
                    Iniciar cronômetro
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => setShowManualForm((prev) => !prev)}
                  >
                    <Plus className="h-4 w-4" />
                    Registro manual
                  </Button>
                </div>

                {showManualForm && (
                  <form
                    onSubmit={handleManualSubmit}
                    className="space-y-3 border-t border-white/10 pt-3"
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        label="Distância (km)"
                        type="number"
                        step="0.01"
                        min="0.05"
                        value={manualDistanceKm}
                        onChange={(e) => setManualDistanceKm(e.target.value)}
                      />
                      <Input
                        label="Duração (min)"
                        type="number"
                        min="1"
                        value={manualMinutes}
                        onChange={(e) => setManualMinutes(e.target.value)}
                      />
                    </div>
                    <Input
                      label="Notas da atividade (opcional)"
                      value={manualNotes}
                      onChange={(e) => setManualNotes(e.target.value)}
                    />
                    <Button type="submit" fullWidth loading={busy}>
                      Salvar corrida manual
                    </Button>
                  </form>
                )}
              </Card>
            )}

            {/* Histórico individual preservado */}
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  Histórico de corridas
                </h2>
                <span className="text-xs text-[#A1A1AA]">
                  {dashboard.history.length} atividade(s)
                </span>
              </div>

              {dashboard.history.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#A1A1AA]">
                  Nenhuma corrida concluída ainda.
                </p>
              ) : (
                <div className="space-y-2">
                  {dashboard.history.map((item) => {
                    const pace =
                      item.telemetry?.calculatedPaceSecPerKm ??
                      computePaceSecPerKm(item.distanceKm, item.durationSeconds);
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-white/8 bg-[#202020] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[#F5F5F5]">
                              {item.distanceKm.toFixed(2)} km • {envLabel(item.environment)}
                            </p>
                            <p className="text-xs text-[#A1A1AA]">
                              {item.localDate} • Tempo:{" "}
                              {formatDurationClock(item.durationSeconds)} • Pace médio:{" "}
                              {formatPace(pace)}
                            </p>
                          </div>
                          <Badge tone="neutral">
                            {item.telemetry?.source === "MANUAL_LOG"
                              ? "Manual"
                              : "Cronômetro"}
                          </Badge>
                        </div>
                        {item.notes && (
                          <p className="mt-1.5 text-xs text-[#D4D4D8]">{item.notes}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </>
        ) : null}
      </div>
    </StudentShell>
  );
}
