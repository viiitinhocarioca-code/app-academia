"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Award,
  CalendarDays,
  CheckCircle2,
  EyeOff,
  Footprints,
  Gauge,
  Map as MapIcon,
  Pause,
  Play,
  Plus,
  Radio,
  Sparkles,
  Square,
  Trash2,
  Trees,
  Volume2,
  VolumeX,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { RunningMascotCanvas, type MascotMotionState } from "@/components/running/RunningMascotCanvas";
import { RunningRouteMap } from "@/components/running/RunningRouteMap";
import { Badge, Button, Card, Input, ProgressBar } from "@/components/ui/primitives";
import {
  DEFAULT_AUDIO_CUE_SETTINGS,
  RunningAudioCueController,
  type AudioCueSettings,
} from "@/modules/running/audio-cues";
import {
  computeLiveElapsedSeconds,
  computePaceSecPerKm,
  formatDurationClock,
  formatPace,
  type RunningReportDTO,
  type RunningSessionDTO,
  type RunningSessionEnvironment,
  type StudentRunningDashboardData,
} from "@/modules/running/contracts";
import {
  createGpsTrackerState,
  evaluatePaceControl,
  ingestGpsSample,
  type GpsTrackerState,
} from "@/modules/running/gps-engine";

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function envLabel(env: string): string {
  if (env === "STREET") return "Rua";
  if (env === "TREADMILL") return "Esteira";
  return "Rua ou Esteira";
}

function workoutTypeLabel(wt: string): string {
  const map: Record<string, string> = {
    CONTINUOUS: "Contínua",
    DISTANCE: "Por distância",
    DURATION: "Por duração",
    RECOVERY: "Regenerativa",
    LONG_RUN: "Longão",
    INTERVAL: "Intervalado",
    FARTLEK: "Fartlek",
    PROGRESSIVE: "Progressiva",
    TEMPO_RUN: "Tempo Run",
    WALK: "Caminhada",
    RUN_WALK: "Corrida + Caminhada",
    TREADMILL: "Esteira",
    HYBRID: "Híbrido",
  };
  return map[wt] ?? wt;
}

export default function StudentRunningPage() {
  const [pageTab, setPageTab] = useState<"run" | "report">("run");
  const [dashboard, setDashboard] = useState<StudentRunningDashboardData | null>(null);
  const [report, setReport] = useState<RunningReportDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedEnv, setSelectedEnv] = useState<RunningSessionEnvironment>("STREET");
  const [liveSeconds, setLiveSeconds] = useState(0);

  // Running Mode 3 visualizações
  const [viewMode, setViewMode] = useState<"indicators" | "map" | "mascot">("indicators");

  // GPS real (apenas rua) + Auto-Pause + Áudio PT-BR
  const [gpsEnabled, setGpsEnabled] = useState(true);
  const [autoPauseEnabled, setAutoPauseEnabled] = useState(true);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string>("Pronto para rastrear (Rua)");
  const [gpsState, setGpsState] = useState<GpsTrackerState>(() =>
    createGpsTrackerState({ enabled: true }),
  );
  const [currentPaceSec, setCurrentPaceSec] = useState<number | null>(null);
  const [avgPaceSec, setAvgPaceSec] = useState<number | null>(null);
  const [audioSettings, setAudioSettings] = useState<AudioCueSettings>(
    DEFAULT_AUDIO_CUE_SETTINGS,
  );
  const audioCtrlRef = useRef<RunningAudioCueController | null>(null);
  const gpsStateRef = useRef<GpsTrackerState>(gpsState);

  useEffect(() => {
    gpsStateRef.current = gpsState;
  }, [gpsState]);

  // Finalização de sessão
  const [finishDistanceKm, setFinishDistanceKm] = useState("5.0");
  const [treadmillSpeed, setTreadmillSpeed] = useState("");
  const [treadmillIncline, setTreadmillIncline] = useState("");
  const [finishRpe, setFinishRpe] = useState("6");
  const [finishNotes, setFinishNotes] = useState("");

  // Registro manual
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualDistanceKm, setManualDistanceKm] = useState("3.5");
  const [manualMinutes, setManualMinutes] = useState("22");
  const [manualSpeedKmH, setManualSpeedKmH] = useState("");
  const [manualInclinePct, setManualInclinePct] = useState("");
  const [manualNotes, setManualNotes] = useState("");

  const [previewPrivateMapId, setPreviewPrivateMapId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const [dashRes, repRes] = await Promise.all([
        fetch("/api/student/running", { cache: "no-store" }),
        fetch("/api/student/running/report", { cache: "no-store" }),
      ]);
      if (dashRes.status === 401 || dashRes.status === 403) {
        setError("Faça login como aluno vinculado a um personal para acessar sua corrida.");
        setLoading(false);
        return;
      }
      if (!dashRes.ok) throw new Error("Falha ao carregar dados de corrida.");
      const data = (await dashRes.json()) as StudentRunningDashboardData;
      setError(null);
      setDashboard(data);
      if (data.prescription?.allowedEnvironment === "TREADMILL") {
        setSelectedEnv("TREADMILL");
      } else if (data.prescription?.allowedEnvironment === "STREET") {
        setSelectedEnv("STREET");
      }
      if (repRes.ok) {
        setReport((await repRes.json()) as RunningReportDTO);
      }
    } catch {
      setError("Não foi possível carregar os dados de corrida.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      audioCtrlRef.current = new RunningAudioCueController();
      void loadDashboard();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadDashboard]);

  // Cronômetro real por timestamps persistidos
  useEffect(() => {
    const active = dashboard?.activeSession;
    if (!active) return;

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

  // GPS real via navigator.geolocation (APENAS STREET em sessão IN_PROGRESS)
  useEffect(() => {
    const active = dashboard?.activeSession;
    if (
      !active ||
      active.status !== "IN_PROGRESS" ||
      active.environment !== "STREET" ||
      !gpsEnabled ||
      typeof navigator === "undefined" ||
      !("geolocation" in navigator)
    ) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const current = {
          ...gpsStateRef.current,
          config: { ...gpsStateRef.current.config, enabled: autoPauseEnabled },
        };
        const result = ingestGpsSample(current, {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
          timestampMs: pos.timestamp || Date.now(),
          altitudeMeters: pos.coords.altitude,
          speedMps: pos.coords.speed,
        });
        setGpsState(result.state);
        setCurrentPaceSec(result.currentPaceSecPerKm);
        setAvgPaceSec(result.averagePaceSecPerKm);

        if (result.accepted) {
          setGpsStatusMsg(
            result.state.isAutoPaused
              ? "Auto-Pause ativo (parada confirmada)"
              : `GPS ativo (±${Math.round(pos.coords.accuracy)}m)`,
          );
          if (result.state.totalDistanceMeters >= 50) {
            setFinishDistanceKm((result.state.totalDistanceMeters / 1000).toFixed(2));
          }
          if (result.completedSplit) {
            audioCtrlRef.current?.speak(
              {
                type: "KM_COMPLETED",
                kmNumber: result.completedSplit.kmNumber,
                paceText: formatPace(result.completedSplit.paceSecPerKm),
              },
              audioSettings,
            );
          }
          if (result.autoPauseTransition === "AUTO_PAUSED") {
            audioCtrlRef.current?.speak({ type: "AUTO_PAUSED" }, audioSettings);
          } else if (result.autoPauseTransition === "RESUMED") {
            audioCtrlRef.current?.speak({ type: "RESUMED" }, audioSettings);
          }

          const paceEval = evaluatePaceControl({
            currentPaceSecPerKm: result.currentPaceSecPerKm,
            averagePaceSecPerKm: result.averagePaceSecPerKm,
            targetPaceSecPerKm: dashboard?.prescription?.targetPaceSecPerKm,
            paceMinSecPerKm: dashboard?.prescription?.paceMinSecPerKm,
            paceMaxSecPerKm: dashboard?.prescription?.paceMaxSecPerKm,
          });
          if (paceEval.status === "FASTER" || paceEval.status === "SLOWER") {
            audioCtrlRef.current?.speak(
              { type: "PACE_ALERT", message: paceEval.labelPt },
              audioSettings,
            );
          }
        }
      },
      (geoErr) => {
        setGpsStatusMsg(
          `GPS indisponível (${geoErr.message || "sem permissão"}). Cronômetro segue ativo com registro manual ao finalizar.`,
        );
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [
    dashboard?.activeSession,
    dashboard?.prescription,
    gpsEnabled,
    autoPauseEnabled,
    audioSettings,
  ]);

  async function handleStartTimer() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const freshGps = createGpsTrackerState({ enabled: autoPauseEnabled });
      setGpsState(freshGps);
      setCurrentPaceSec(null);
      setAvgPaceSec(null);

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
      audioCtrlRef.current?.speak(
        { type: "RUN_STARTED", environmentLabel: envLabel(selectedEnv) },
        audioSettings,
      );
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
        payload.rpe = finishRpe ? Number(finishRpe) : null;
        payload.feedbackComment = finishNotes.trim() || null;

        if (dashboard.activeSession.environment === "TREADMILL") {
          payload.treadmillSpeedKmH = treadmillSpeed.trim()
            ? Number(treadmillSpeed.replace(",", "."))
            : null;
          payload.treadmillInclinePct = treadmillIncline.trim()
            ? Number(treadmillIncline.replace(",", "."))
            : null;
        } else if (gpsState.points.length > 0) {
          payload.routePoints = gpsState.points;
          payload.splits = gpsState.splits;
          payload.elevationGainM = gpsState.elevationGainM;
          payload.autoPausedSeconds = Math.round(gpsState.autoPausedSeconds);
          payload.activeDurationSeconds = Math.max(
            1,
            Math.round(gpsState.activeDurationSeconds || liveSeconds),
          );
          payload.dataQualityFlag = gpsState.dataQualityFlag;
        }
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
        audioCtrlRef.current?.speak(
          {
            type: "RUN_FINISHED",
            distanceKm: Number(finishDistanceKm.replace(",", ".")) || 0,
            durationText: formatDurationClock(liveSeconds),
          },
          audioSettings,
        );
        setFinishNotes("");
        setFeedback("Corrida concluída e salva no histórico!");
        void loadDashboard();
      }
    } catch {
      setError("Erro de conexão ao atualizar corrida.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePrivacyAction(
    session: RunningSessionDTO,
    action: "UPDATE_PRIVACY" | "DELETE_LOCATION_HISTORY",
  ) {
    setBusy(true);
    try {
      const body =
        action === "UPDATE_PRIVACY"
          ? {
              action,
              hideStartEndOnShare: !session.hideStartEndOnShare,
            }
          : { action };
      const res = await fetch(`/api/student/running/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const json = await res.json();
        setDashboard(json.dashboard);
        setFeedback(
          action === "DELETE_LOCATION_HISTORY"
            ? "Histórico de coordenadas GPS apagado desta atividade."
            : "Configuração de privacidade da rota atualizada.",
        );
      }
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
          treadmillSpeedKmH:
            selectedEnv === "TREADMILL" && manualSpeedKmH.trim()
              ? Number(manualSpeedKmH.replace(",", "."))
              : null,
          treadmillInclinePct:
            selectedEnv === "TREADMILL" && manualInclinePct.trim()
              ? Number(manualInclinePct.replace(",", "."))
              : null,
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
      void loadDashboard();
    } catch {
      setError("Erro de conexão ao salvar corrida manual.");
    } finally {
      setBusy(false);
    }
  }

  const allowedEnv = dashboard?.prescription?.allowedEnvironment ?? "BOTH";
  const paceControl = evaluatePaceControl({
    currentPaceSecPerKm: currentPaceSec,
    averagePaceSecPerKm: avgPaceSec,
    targetPaceSecPerKm: dashboard?.prescription?.targetPaceSecPerKm,
    paceMinSecPerKm: dashboard?.prescription?.paceMinSecPerKm,
    paceMaxSecPerKm: dashboard?.prescription?.paceMaxSecPerKm,
  });

  const mascotMotionState: MascotMotionState = !dashboard?.activeSession
    ? "WAITING"
    : dashboard.activeSession.status === "PAUSED" || gpsState.isAutoPaused
      ? "PAUSED"
      : dashboard.prescription?.workoutType === "WALK"
        ? "WALKING"
        : "RUNNING";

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
              <h1 className="text-base font-semibold text-[#F5F5F5]">
                Running Mode
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                Rua, esteira, etapas, GPS real e evolução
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
      <div className="space-y-4 py-2">
        {/* Abas Corrida / Relatórios */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-[#171717] p-1">
          <button
            type="button"
            onClick={() => setPageTab("run")}
            className={`min-h-[40px] rounded-xl text-xs font-semibold ${
              pageTab === "run"
                ? "bg-[#CDFA48] text-[#090909]"
                : "text-[#A1A1AA] hover:text-white"
            }`}
          >
            Treino & Sessão
          </button>
          <button
            type="button"
            onClick={() => setPageTab("report")}
            className={`min-h-[40px] rounded-xl text-xs font-semibold ${
              pageTab === "report"
                ? "bg-[#CDFA48] text-[#090909]"
                : "text-[#A1A1AA] hover:text-white"
            }`}
          >
            Relatórios & Recordes
          </button>
        </div>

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
        ) : pageTab === "report" && report ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Card padding="sm">
                <p className="text-xs text-[#A1A1AA]">Semana atual</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#CDFA48]">
                  {report.summary.weeklyKm.toFixed(2)} km
                </p>
                {report.prescribedVsActual.adherencePercent !== null && (
                  <p className="text-[11px] text-[#A1A1AA]">
                    {report.prescribedVsActual.adherencePercent}% da meta semanal (
                    {report.prescribedVsActual.weeklyGoalKm} km)
                  </p>
                )}
              </Card>
              <Card padding="sm">
                <p className="text-xs text-[#A1A1AA]">Mês atual</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white">
                  {report.summary.monthlyKm.toFixed(2)} km
                </p>
                <p className="text-[11px] text-[#A1A1AA]">
                  Pace médio: {formatPace(report.summary.averagePaceSecPerKm)}
                </p>
              </Card>
            </div>

            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                  <Award className="h-4 w-4 text-[#CDFA48]" />
                  Recordes Pessoais Verificados
                </h2>
                <Badge tone="neutral">
                  {report.summary.completeQualitySessions} completas
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#202020] p-3">
                  <p className="text-[#A1A1AA]">Maior distância</p>
                  <p className="mt-1 text-base font-bold text-white">
                    {report.records.longestDistanceKm !== null
                      ? `${report.records.longestDistanceKm.toFixed(2)} km`
                      : "--"}
                  </p>
                </div>
                <div className="rounded-xl bg-[#202020] p-3">
                  <p className="text-[#A1A1AA]">Melhor pace médio</p>
                  <p className="mt-1 text-base font-bold text-[#CDFA48]">
                    {formatPace(report.records.bestPaceSecPerKm)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#202020] p-3">
                  <p className="text-[#A1A1AA]">Melhor 5 km</p>
                  <p className="mt-1 text-base font-bold text-white">
                    {report.records.best5kSeconds
                      ? formatDurationClock(report.records.best5kSeconds)
                      : "--"}
                  </p>
                </div>
                <div className="rounded-xl bg-[#202020] p-3">
                  <p className="text-[#A1A1AA]">Melhor 10 km</p>
                  <p className="mt-1 text-base font-bold text-white">
                    {report.records.best10kSeconds
                      ? formatDurationClock(report.records.best10kSeconds)
                      : "--"}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-[#A1A1AA]">{report.records.notes}</p>
            </Card>
          </div>
        ) : dashboard ? (
          <>
            {/* Resumo diário & prescrição estruturada */}
            <Card className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#A1A1AA]">
                    Objetivo de hoje
                  </p>
                  <p className="mt-1 text-3xl font-bold tabular-nums text-[#F5F5F5]">
                    {dashboard.todayCompletedKm.toFixed(2)}{" "}
                    <span className="text-base font-medium text-[#A1A1AA]">
                      /{" "}
                      {dashboard.todayTargetKm > 0
                        ? `${dashboard.todayTargetKm.toFixed(1)} km`
                        : "Livre"}
                    </span>
                  </p>
                </div>

                <Badge
                  tone={
                    dashboard.todayRemainingKm === 0 && dashboard.todayTargetKm > 0
                      ? "success"
                      : "neutral"
                  }
                >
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
                <div className="space-y-2 rounded-xl border border-white/8 bg-[#202020] p-3 text-xs text-[#A1A1AA]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#F5F5F5]">
                      {dashboard.prescription.title || "Prescrição do personal"} (v
                      {dashboard.prescription.version})
                    </span>
                    <Badge tone="neutral">
                      {workoutTypeLabel(dashboard.prescription.workoutType)}
                    </Badge>
                  </div>
                  <p>
                    Ambiente:{" "}
                    <strong className="text-white">
                      {envLabel(dashboard.prescription.allowedEnvironment)}
                    </strong>
                    {" · "}Semana:{" "}
                    <strong className="text-[#CDFA48]">
                      {dashboard.weeklyCompletedKm.toFixed(1)}
                    </strong>{" "}
                    / {dashboard.weeklyTargetKm.toFixed(1)} km
                    {dashboard.prescription.paceMinSecPerKm &&
                    dashboard.prescription.paceMaxSecPerKm
                      ? ` · Faixa pace: ${formatPace(dashboard.prescription.paceMinSecPerKm)} – ${formatPace(dashboard.prescription.paceMaxSecPerKm)}`
                      : dashboard.prescription.targetPaceSecPerKm
                        ? ` · Pace alvo: ${formatPace(dashboard.prescription.targetPaceSecPerKm)}`
                        : ""}
                  </p>
                  {dashboard.prescription.stages.length > 0 && (
                    <div className="space-y-1 border-t border-white/8 pt-2">
                      <p className="font-semibold text-[#F5F5F5]">
                        Etapas do treino:
                      </p>
                      {dashboard.prescription.stages.map((st, idx) => (
                        <div
                          key={st.id}
                          className="flex items-center justify-between rounded-lg bg-[#151515] px-2.5 py-1.5"
                        >
                          <span className="text-[#F5F5F5]">
                            {idx + 1}. {st.label}
                          </span>
                          <span className="tabular-nums text-[#CDFA48]">
                            {st.distanceKm ? `${st.distanceKm} km` : ""}
                            {st.durationSeconds
                              ? ` ${Math.round(st.durationSeconds / 60)} min`
                              : ""}
                            {st.repetitions && st.repetitions > 1
                              ? ` (${st.repetitions}x)`
                              : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {dashboard.prescription.notes && (
                    <p className="border-t border-white/8 pt-1.5 text-[#D4D4D8]">
                      {dashboard.prescription.notes}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#A1A1AA]">
                  Sem prescrição ativa do personal. Você pode executar corridas livres.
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

            {/* Área Ativa: Running Mode 3 Visões */}
            {dashboard.activeSession ? (
              <Card className="space-y-4 border-[#CDFA48]/35 bg-[#151811]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Badge tone="accent">
                      {dashboard.activeSession.status === "PAUSED"
                        ? "Pausada manualmente"
                        : gpsState.isAutoPaused
                          ? "Auto-Pause ativo"
                          : "Em andamento"}
                    </Badge>
                    <p className="mt-1 text-sm font-semibold text-[#F5F5F5]">
                      Corrida na {envLabel(dashboard.activeSession.environment)}
                    </p>
                  </div>

                  {/* Controles rápidos Áudio & GPS */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setAudioSettings((s) => ({ ...s, enabled: !s.enabled }))
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#202020] text-[#F5F5F5]"
                      aria-label="Alternar orientações por voz"
                    >
                      {audioSettings.enabled ? (
                        <Volume2 className="h-4 w-4 text-[#CDFA48]" />
                      ) : (
                        <VolumeX className="h-4 w-4 text-[#A1A1AA]" />
                      )}
                    </button>
                    {dashboard.activeSession.environment === "STREET" && (
                      <button
                        type="button"
                        onClick={() => setGpsEnabled((g) => !g)}
                        className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-semibold ${
                          gpsEnabled
                            ? "border-[#CDFA48]/40 bg-[#CDFA48]/15 text-[#CDFA48]"
                            : "border-white/10 bg-[#202020] text-[#A1A1AA]"
                        }`}
                      >
                        <Radio className="h-3.5 w-3.5" />
                        {gpsEnabled ? "GPS ON" : "GPS OFF"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Alternador das 3 visualizações sem interromper a corrida */}
                <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-[#111111] p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode("indicators")}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold ${
                      viewMode === "indicators"
                        ? "bg-[#CDFA48] text-[#090909]"
                        : "text-[#A1A1AA]"
                    }`}
                  >
                    <Gauge className="h-3.5 w-3.5" />
                    Indicadores
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("map")}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold ${
                      viewMode === "map"
                        ? "bg-[#CDFA48] text-[#090909]"
                        : "text-[#A1A1AA]"
                    }`}
                  >
                    <MapIcon className="h-3.5 w-3.5" />
                    Mapa
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("mascot")}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold ${
                      viewMode === "mascot"
                        ? "bg-[#CDFA48] text-[#090909]"
                        : "text-[#A1A1AA]"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Personagem
                  </button>
                </div>

                {viewMode === "indicators" && (
                  <div className="space-y-3 py-2 text-center">
                    <p className="text-5xl font-bold tracking-tight tabular-nums text-white">
                      {formatDurationClock(liveSeconds)}
                    </p>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-xl bg-[#1d1d1d] p-2.5">
                        <p className="text-[#A1A1AA]">Distância GPS</p>
                        <p className="mt-0.5 text-base font-bold tabular-nums text-[#CDFA48]">
                          {dashboard.activeSession.environment === "TREADMILL"
                            ? "Esteira"
                            : `${(gpsState.totalDistanceMeters / 1000).toFixed(2)} km`}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#1d1d1d] p-2.5">
                        <p className="text-[#A1A1AA]">Pace atual</p>
                        <p className="mt-0.5 text-base font-bold tabular-nums text-white">
                          {formatPace(currentPaceSec)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#1d1d1d] p-2.5">
                        <p className="text-[#A1A1AA]">Auto-pause</p>
                        <p className="mt-0.5 text-base font-bold tabular-nums text-white">
                          {Math.round(gpsState.autoPausedSeconds)}s
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-[#A1A1AA]">
                      <Badge
                        tone={
                          paceControl.status === "ON_TARGET"
                            ? "success"
                            : paceControl.status === "FASTER" ||
                                paceControl.status === "SLOWER"
                              ? "warning"
                              : "neutral"
                        }
                      >
                        <Activity className="h-3 w-3" />
                        {paceControl.labelPt}
                      </Badge>
                    </div>
                  </div>
                )}

                {viewMode === "map" && (
                  <RunningRouteMap
                    points={
                      dashboard.activeSession.environment === "TREADMILL"
                        ? []
                        : gpsState.points
                    }
                    isPrivate
                    dataQualityFlag={gpsState.dataQualityFlag}
                  />
                )}

                {viewMode === "mascot" && (
                  <RunningMascotCanvas
                    state={mascotMotionState}
                    distanceKm={
                      dashboard.activeSession.environment === "STREET" &&
                      gpsState.totalDistanceMeters > 0
                        ? gpsState.totalDistanceMeters / 1000
                        : Number(finishDistanceKm.replace(",", ".")) || 0
                    }
                    clockText={formatDurationClock(liveSeconds)}
                    paceText={formatPace(currentPaceSec ?? avgPaceSec)}
                  />
                )}

                {dashboard.activeSession.environment === "STREET" ? (
                  <div className="flex items-center justify-between rounded-xl bg-[#1a1a1a] px-3 py-2 text-xs text-[#A1A1AA]">
                    <span>{gpsStatusMsg}</span>
                    <label className="flex items-center gap-1.5 text-white">
                      <input
                        type="checkbox"
                        checked={autoPauseEnabled}
                        onChange={(e) => setAutoPauseEnabled(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#CDFA48]"
                      />
                      Auto-pause
                    </label>
                  </div>
                ) : (
                  <p className="rounded-xl bg-[#1a1a1a] px-3 py-2 text-xs text-[#A1A1AA]">
                    Esteira: GPS desativado propositalmente. Informe distância, velocidade e inclinação reais do painel.
                  </p>
                )}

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
                  <div className="grid grid-cols-2 gap-2.5">
                    <Input
                      label="Distância para concluir (km)"
                      type="number"
                      step="0.01"
                      min="0.05"
                      value={finishDistanceKm}
                      onChange={(e) => setFinishDistanceKm(e.target.value)}
                    />
                    <Input
                      label="Esforço RPE (1–10)"
                      type="number"
                      min="1"
                      max="10"
                      value={finishRpe}
                      onChange={(e) => setFinishRpe(e.target.value)}
                    />
                  </div>

                  {dashboard.activeSession.environment === "TREADMILL" && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <Input
                        label="Velocidade média (km/h)"
                        type="number"
                        step="0.1"
                        value={treadmillSpeed}
                        onChange={(e) => setTreadmillSpeed(e.target.value)}
                      />
                      <Input
                        label="Inclinação (%)"
                        type="number"
                        step="0.5"
                        value={treadmillIncline}
                        onChange={(e) => setTreadmillIncline(e.target.value)}
                      />
                    </div>
                  )}

                  <Input
                    label="Feedback / observações"
                    value={finishNotes}
                    onChange={(e) => setFinishNotes(e.target.value)}
                    placeholder="Sensação de ritmo, respiração, terreno..."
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
                    Iniciar Running Mode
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
                    {selectedEnv === "TREADMILL" && (
                      <div className="grid grid-cols-2 gap-3">
                        <Input
                          label="Velocidade (km/h)"
                          type="number"
                          step="0.1"
                          value={manualSpeedKmH}
                          onChange={(e) => setManualSpeedKmH(e.target.value)}
                        />
                        <Input
                          label="Inclinação (%)"
                          type="number"
                          step="0.5"
                          value={manualInclinePct}
                          onChange={(e) => setManualInclinePct(e.target.value)}
                        />
                      </div>
                    )}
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

            {/* Histórico individual preservado com privacidade */}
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
                <div className="space-y-2.5">
                  {dashboard.history.map((item) => {
                    const pace =
                      item.telemetry?.calculatedPaceSecPerKm ??
                      computePaceSecPerKm(item.distanceKm, item.durationSeconds);
                    const hasRoute = Boolean(item.routePoints && item.routePoints.length >= 2);
                    const showingMap = previewPrivateMapId === item.id;

                    return (
                      <div
                        key={item.id}
                        className="space-y-2 rounded-xl border border-white/8 bg-[#202020] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[#F5F5F5]">
                              {item.distanceKm.toFixed(2)} km • {envLabel(item.environment)} (
                              {workoutTypeLabel(item.workoutType)})
                            </p>
                            <p className="text-xs text-[#A1A1AA]">
                              {item.localDate} • Tempo:{" "}
                              {formatDurationClock(
                                item.activeDurationSeconds || item.durationSeconds,
                              )}{" "}
                              • Pace: {formatPace(pace)}
                              {item.treadmillSpeedKmH
                                ? ` · ${item.treadmillSpeedKmH} km/h`
                                : ""}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <Badge tone="neutral">{item.dataSource}</Badge>
                            {item.dataQualityFlag !== "COMPLETE" && (
                              <Badge tone="warning">Sinal parcial</Badge>
                            )}
                          </div>
                        </div>

                        {item.splits.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 text-[10px]">
                            {item.splits.map((sp) => (
                              <span
                                key={sp.kmNumber}
                                className="rounded-md bg-[#141414] px-2 py-0.5 text-[#D4D4D8]"
                              >
                                Km {sp.kmNumber}: {formatPace(sp.paceSecPerKm)}
                              </span>
                            ))}
                          </div>
                        )}

                        {hasRoute && (
                          <div className="space-y-2 border-t border-white/8 pt-2">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewPrivateMapId(showingMap ? null : item.id)
                                }
                                className="rounded-lg bg-[#141414] px-2.5 py-1 text-[#CDFA48]"
                              >
                                {showingMap ? "Ocultar mapa" : "Ver percurso"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePrivacyAction(item, "UPDATE_PRIVACY")
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[#141414] px-2.5 py-1 text-[#A1A1AA]"
                              >
                                <EyeOff className="h-3 w-3" />
                                {item.hideStartEndOnShare
                                  ? "Início/fim ocultos"
                                  : "Rota completa"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePrivacyAction(
                                    item,
                                    "DELETE_LOCATION_HISTORY",
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[#141414] px-2.5 py-1 text-red-300"
                              >
                                <Trash2 className="h-3 w-3" />
                                Apagar GPS
                              </button>
                            </div>

                            {showingMap && item.routePoints && (
                              <RunningRouteMap
                                points={item.routePoints}
                                isPrivate={item.routePrivate}
                                hideStartEndOnPreview={item.hideStartEndOnShare}
                                dataQualityFlag={item.dataQualityFlag}
                              />
                            )}
                          </div>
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
