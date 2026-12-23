"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronLeft } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { RunningBottomSheet } from "@/components/running/RunningBottomSheet";
import { RunningExecuteTab } from "@/components/running/RunningExecuteTab";
import { RunningFeedbackThermometer } from "@/components/running/RunningFeedbackThermometer";
import { RunningHistoryTab } from "@/components/running/RunningHistoryTab";
import type {
  MascotGender,
  MascotMotionState,
} from "@/components/running/RunningMascotCanvas";
import { RunningMonthlyDashboard } from "@/components/running/RunningMonthlyDashboard";
import { RunningPrepScreen } from "@/components/running/RunningPrepScreen";
import { RunningSessionReportModal } from "@/components/running/RunningSessionReportModal";
import { RunningTreinosTab } from "@/components/running/RunningTreinosTab";
import { TrainingModeSwitcher } from "@/components/student/TrainingModeSwitcher";
import {
  formatPtMonthYear,
  parseIsoDateParts,
  validateManualRunInput,
} from "@/modules/running/calendar-utils";
import {
  computeLiveElapsedSeconds,
  computePaceSecPerKm,
  formatDurationClock,
  type RunningExecutedStageInput,
  type RunningMonthlyDashboardDTO,
  type RunningRaceGoalDTO,
  type RunningScheduledWorkoutDTO,
  type RunningSessionDTO,
  type RunningSessionEnvironment,
  type RunningStageTimesBreakdown,
  type StudentRunningDashboardData,
} from "@/modules/running/contracts";
import {
  DEFAULT_AUDIO_CUE_SETTINGS,
  RunningAudioCueController,
  type AudioCueSettings,
} from "@/modules/running/audio-cues";
import {
  createGpsTrackerState,
  evaluatePaceControl,
  ingestGpsSample,
  type GpsTrackerState,
} from "@/modules/running/gps-engine";
import { expandStages, paceToSpeedKmH } from "@/modules/running/pro-engine";

const OFFLINE_RUN_KEY = "apexfit_running_pro_backup_v1";
const PREFS_KEY = "apexfit_running_prefs_v1";

function stageTypeToMascot(stageType?: string): MascotMotionState {
  switch (stageType) {
    case "WALK":
      return "WALKING";
    case "SPRINT":
    case "INTERVAL":
      return "SPRINTING";
    case "RECOVERY":
    case "ACTIVE_RECOVERY":
    case "REST":
      return "RECOVERY";
    case "WARMUP":
    case "COOLDOWN":
    case "RUN":
    default:
      return "RUNNING";
  }
}

export default function StudentRunningPage() {
  const initialNow = new Date();
  const [pageTab, setPageTab] = useState<"calendar" | "run" | "monthly" | "history">(
    "calendar",
  );
  const [viewYear, setViewYear] = useState(initialNow.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialNow.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>("");

  const [dashboard, setDashboard] = useState<StudentRunningDashboardData | null>(null);
  const [monthly, setMonthly] = useState<RunningMonthlyDashboardDTO | null>(null);
  const [monthlyLoading, setMonthlyLoading] = useState(false);
  const [calendarWorkouts, setCalendarWorkouts] = useState<RunningScheduledWorkoutDTO[]>([]);
  const [calendarSessions, setCalendarSessions] = useState<RunningSessionDTO[]>([]);
  const [raceGoals, setRaceGoals] = useState<RunningRaceGoalDTO[]>([]);
  const [todayDate, setTodayDate] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedWorkout, setSelectedWorkout] = useState<RunningScheduledWorkoutDTO | null>(
    null,
  );
  const [selectedEnv, setSelectedEnv] = useState<RunningSessionEnvironment>("STREET");
  const [liveSeconds, setLiveSeconds] = useState(0);

  // Preferências persistidas (visão, mascote M/F, economia e redução de movimento)
  const [viewMode, setViewMode] = useState<"mascot" | "map" | "indicators">("mascot");
  const [mascotGender, setMascotGender] = useState<MascotGender>("male");
  const [batterySaver, setBatterySaver] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const initializedPrefsRef = useRef(false);
  const initializedMonthRef = useRef(false);
  const appliedWorkoutParamRef = useRef(false);

  useEffect(() => {
    if (initializedPrefsRef.current) return;
    initializedPrefsRef.current = true;
    const tId = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<{
            viewMode: "mascot" | "map" | "indicators";
            mascotGender: MascotGender;
            batterySaver: boolean;
            reducedMotion: boolean;
          }>;
          if (parsed.viewMode === "mascot" || parsed.viewMode === "map" || parsed.viewMode === "indicators") {
            setViewMode(parsed.viewMode);
          }
          if (parsed.mascotGender === "male" || parsed.mascotGender === "female") {
            setMascotGender(parsed.mascotGender);
          }
          if (typeof parsed.batterySaver === "boolean") setBatterySaver(parsed.batterySaver);
          if (typeof parsed.reducedMotion === "boolean") setReducedMotion(parsed.reducedMotion);
        }
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
          setReducedMotion(true);
        }
      } catch {
        // noop
      }
    }, 0);
    return () => window.clearTimeout(tId);
  }, []);

  useEffect(() => {
    if (!initializedPrefsRef.current) return;
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ viewMode, mascotGender, batterySaver, reducedMotion }),
      );
    } catch {
      // noop
    }
  }, [viewMode, mascotGender, batterySaver, reducedMotion]);

  // Execução guiada por etapas
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [stageStartElapsedSec, setStageStartElapsedSec] = useState(0);
  const [executedStages, setExecutedStages] = useState<RunningExecutedStageInput[]>([]);
  const [stageTimes, setStageTimes] = useState<RunningStageTimesBreakdown>({
    warmupSec: 0,
    walkSec: 0,
    runSec: 0,
    sprintSec: 0,
    recoverySec: 0,
    restSec: 0,
    cooldownSec: 0,
  });
  const announced30sStageRef = useRef<number | null>(null);

  // GPS real (apenas rua) + Auto-Pause + Áudio/Vibração PT-BR
  const [gpsEnabled, setGpsEnabled] = useState(true);
  const [gpsRetryTick, setGpsRetryTick] = useState(0);
  const [autoPauseEnabled, setAutoPauseEnabled] = useState(true);
  const [gpsStatusMsg, setGpsStatusMsg] = useState("Pronto para rastrear (Rua)");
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

  // Finalização e feedback pós-treino
  const [finishDistanceKm, setFinishDistanceKm] = useState("");
  const [treadmillSpeed, setTreadmillSpeed] = useState("");
  const [treadmillIncline, setTreadmillIncline] = useState("");
  const [finishNotes, setFinishNotes] = useState("");
  const [feedbackModalSession, setFeedbackModalSession] = useState<{
    id: string;
    distanceKm: number;
    durationSeconds: number;
  } | null>(null);
  const [reportSession, setReportSession] = useState<RunningSessionDTO | null>(null);

  // Registro manual (em Bottom Sheet)
  const [manualSheetOpen, setManualSheetOpen] = useState(false);
  const [manualDistanceKm, setManualDistanceKm] = useState("");
  const [manualMinutes, setManualMinutes] = useState("");
  const [manualSpeedKmH, setManualSpeedKmH] = useState("");
  const [manualInclinePct, setManualInclinePct] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);

  const monthQueryStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;

  const loadMonthData = useCallback(async (ym: string, useTodayAnchor = false) => {
    setMonthlyLoading(true);
    try {
      const calQuery = useTodayAnchor ? "" : `?anchorDate=${ym}-15`;
      const [calRes, moRes] = await Promise.all([
        fetch(`/api/student/running/calendar${calQuery}`, { cache: "no-store" }),
        fetch(`/api/student/running/monthly?month=${ym}`, { cache: "no-store" }),
      ]);
      if (calRes.ok) {
        const calJson = (await calRes.json()) as {
          workouts: RunningScheduledWorkoutDTO[];
          completedSessions?: RunningSessionDTO[];
          raceGoals: RunningRaceGoalDTO[];
        };
        setCalendarWorkouts(calJson.workouts ?? []);
        setCalendarSessions(calJson.completedSessions ?? []);
        setRaceGoals(calJson.raceGoals ?? []);
      }
      if (moRes.ok) {
        setMonthly((await moRes.json()) as RunningMonthlyDashboardDTO);
      }
    } finally {
      setMonthlyLoading(false);
    }
  }, []);

  async function loadAll() {
    try {
      const dashRes = await fetch("/api/student/running", { cache: "no-store" });
      if (dashRes.status === 401 || dashRes.status === 403) {
        setError(
          "Faça login como aluno vinculado a um treinador para acessar a Corrida.",
        );
        setLoading(false);
        return;
      }
      if (!dashRes.ok) throw new Error("Falha ao carregar dados de corrida.");
      const dashJson = (await dashRes.json()) as StudentRunningDashboardData;
      setDashboard(dashJson);
      setTodayDate(dashJson.todayDate);
      setError(null);

      let targetYm = monthQueryStr;
      if (!initializedMonthRef.current && dashJson.todayDate) {
        initializedMonthRef.current = true;
        const parts = parseIsoDateParts(dashJson.todayDate);
        setViewYear(parts.year);
        setViewMonth(parts.monthIndex0);
        setSelectedDate(dashJson.todayDate);
        targetYm = `${parts.year}-${String(parts.monthIndex0 + 1).padStart(2, "0")}`;
      }

      if (dashJson.prescription?.allowedEnvironment === "TREADMILL") {
        setSelectedEnv("TREADMILL");
      } else if (dashJson.prescription?.allowedEnvironment === "STREET") {
        setSelectedEnv("STREET");
      }

      const [calRes, moRes] = await Promise.all([
        fetch(`/api/student/running/calendar?anchorDate=${targetYm}-15`, {
          cache: "no-store",
        }),
        fetch(`/api/student/running/monthly?month=${targetYm}`, {
          cache: "no-store",
        }),
      ]);

      let loadedWorkouts: RunningScheduledWorkoutDTO[] = [];
      if (calRes.ok) {
        const calJson = (await calRes.json()) as {
          workouts: RunningScheduledWorkoutDTO[];
          completedSessions?: RunningSessionDTO[];
          raceGoals: RunningRaceGoalDTO[];
        };
        loadedWorkouts = calJson.workouts ?? [];
        setCalendarWorkouts(loadedWorkouts);
        setCalendarSessions(calJson.completedSessions ?? []);
        setRaceGoals(calJson.raceGoals ?? []);
      }

      if (moRes.ok) {
        setMonthly((await moRes.json()) as RunningMonthlyDashboardDTO);
      }

      if (!appliedWorkoutParamRef.current && typeof window !== "undefined") {
        appliedWorkoutParamRef.current = true;
        const targetId = new URLSearchParams(window.location.search).get("workoutId");
        if (targetId && !dashJson.activeSession) {
          const found = loadedWorkouts.find((w) => w.id === targetId);
          if (found && !found.isLocked && !found.isRestDay) {
            setSelectedWorkout(found);
            if (found.allowedEnvironment === "TREADMILL") setSelectedEnv("TREADMILL");
            else if (found.allowedEnvironment === "STREET") setSelectedEnv("STREET");
            setPageTab("calendar");
          }
        }
      }
    } catch {
      setError("Não foi possível carregar os dados de corrida.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const id = window.setTimeout(() => {
      audioCtrlRef.current = new RunningAudioCueController();
      void loadAll();
    }, 0);
    return () => window.clearTimeout(id);
    // Carregamento inicial único; navegações de mês chamam loadMonthData
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handlePrevMonth() {
    const nextYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const nextMonth = viewMonth === 0 ? 11 : viewMonth - 1;
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    void loadMonthData(`${nextYear}-${String(nextMonth + 1).padStart(2, "0")}`);
  }

  function handleNextMonth() {
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    void loadMonthData(`${nextYear}-${String(nextMonth + 1).padStart(2, "0")}`);
  }

  // Lista expandida de etapas para execução guiada
  const expandedStages = useMemo(() => {
    const active = dashboard?.activeSession;
    const matchWorkout = active?.scheduledWorkoutId
      ? calendarWorkouts.find((w) => w.id === active.scheduledWorkoutId)
      : selectedWorkout;
    const rawStages =
      matchWorkout?.stages && matchWorkout.stages.length > 0
        ? matchWorkout.stages
        : dashboard?.prescription?.stages ?? [];
    return expandStages(rawStages);
  }, [calendarWorkouts, dashboard, selectedWorkout]);

  const currentStage = expandedStages[activeStageIdx] ?? null;
  const nextStage = expandedStages[activeStageIdx + 1] ?? null;
  const stageElapsedSec = Math.max(0, liveSeconds - stageStartElapsedSec);
  const stageRemainingSec =
    currentStage?.durationSeconds != null
      ? Math.max(0, currentStage.durationSeconds - stageElapsedSec)
      : null;

  // Backup offline leve do estado guiado
  useEffect(() => {
    const active = dashboard?.activeSession;
    if (!active) return;
    try {
      localStorage.setItem(
        OFFLINE_RUN_KEY,
        JSON.stringify({
          sessionId: active.id,
          activeStageIdx,
          stageStartElapsedSec,
          executedStages,
          stageTimes,
          finishDistanceKm,
          updatedAt: Date.now(),
        }),
      );
    } catch {
      // noop
    }
  }, [
    dashboard?.activeSession,
    activeStageIdx,
    stageStartElapsedSec,
    executedStages,
    stageTimes,
    finishDistanceKm,
  ]);

  // Restaura progresso guiado se a página for recarregada durante uma sessão ativa
  const restoredSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    const active = dashboard?.activeSession;
    if (!active || restoredSessionIdRef.current === active.id) return;
    restoredSessionIdRef.current = active.id;
    const tId = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(OFFLINE_RUN_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw) as {
          sessionId?: string;
          activeStageIdx?: number;
          stageStartElapsedSec?: number;
          executedStages?: RunningExecutedStageInput[];
          stageTimes?: RunningStageTimesBreakdown;
          finishDistanceKm?: string;
        };
        if (saved.sessionId === active.id) {
          if (typeof saved.activeStageIdx === "number") setActiveStageIdx(saved.activeStageIdx);
          if (typeof saved.stageStartElapsedSec === "number") {
            setStageStartElapsedSec(saved.stageStartElapsedSec);
          }
          if (Array.isArray(saved.executedStages)) setExecutedStages(saved.executedStages);
          if (saved.stageTimes) setStageTimes(saved.stageTimes);
          if (typeof saved.finishDistanceKm === "string") {
            setFinishDistanceKm(saved.finishDistanceKm);
          }
        }
      } catch {
        // noop
      }
    }, 0);
    return () => window.clearTimeout(tId);
  }, [dashboard?.activeSession]);

  // Cronômetro real por timestamps persistidos
  useEffect(() => {
    const active = dashboard?.activeSession;
    if (!active) return;

    const syncClock = () => setLiveSeconds(computeLiveElapsedSeconds(active));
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

  // Alertas de 30s restantes e transição automática por tempo
  useEffect(() => {
    const active = dashboard?.activeSession;
    if (!active || active.status !== "IN_PROGRESS" || !currentStage) return;

    if (
      stageRemainingSec !== null &&
      stageRemainingSec <= 30 &&
      stageRemainingSec > 25 &&
      announced30sStageRef.current !== activeStageIdx
    ) {
      announced30sStageRef.current = activeStageIdx;
      audioCtrlRef.current?.speak(
        { type: "STAGE_COUNTDOWN_30S", stageLabel: currentStage.label },
        audioSettings,
      );
    }

    if (stageRemainingSec === 0 && nextStage) {
      const tId = window.setTimeout(() => {
        setExecutedStages((prev) => [
          ...prev,
          {
            stageIndex: currentStage.stageIndex,
            stageId: currentStage.stageId,
            label: currentStage.label,
            type: currentStage.type,
            repetitionNumber: currentStage.repetitionNumber,
            actualDurationSeconds: stageElapsedSec,
            actualDistanceKm: null,
            status: "COMPLETED",
          },
        ]);
        setActiveStageIdx((i) => i + 1);
        setStageStartElapsedSec(liveSeconds);
        audioCtrlRef.current?.speak(
          { type: "STAGE_CHANGED", stageLabel: nextStage.label },
          audioSettings,
        );
      }, 0);
      return () => window.clearTimeout(tId);
    }
  }, [
    dashboard?.activeSession,
    currentStage,
    nextStage,
    stageRemainingSec,
    activeStageIdx,
    stageElapsedSec,
    liveSeconds,
    audioSettings,
  ]);

  // Rastreamento GPS real APENAS em modo Rua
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
        const prev = gpsStateRef.current;
        const result = ingestGpsSample(
          { ...prev, config: { ...prev.config, enabled: autoPauseEnabled } },
          {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
            altitudeMeters: pos.coords.altitude,
            speedMps: pos.coords.speed,
            timestampMs: pos.timestamp,
          },
        );
        setGpsState(result.state);
        setCurrentPaceSec(result.currentPaceSecPerKm);
        setAvgPaceSec(result.averagePaceSecPerKm);
        if (result.state.totalDistanceMeters >= 50) {
          setFinishDistanceKm((result.state.totalDistanceMeters / 1000).toFixed(2));
        }

        if (result.accepted) {
          setGpsStatusMsg(
            result.state.isAutoPaused
              ? "Auto-Pause ativo (parado)"
              : `GPS ativo · ±${Math.round(pos.coords.accuracy)} m`,
          );

          if (result.completedSplit) {
            audioCtrlRef.current?.speak(
              {
                type: "KM_COMPLETED",
                kmNumber: result.completedSplit.kmNumber,
                paceText: formatDurationClock(result.completedSplit.paceSecPerKm),
              },
              audioSettings,
            );
          }

          const targetPace =
            currentStage?.targetPaceSecPerKm ?? dashboard?.prescription?.targetPaceSecPerKm;
          const paceEval = evaluatePaceControl({
            currentPaceSecPerKm: result.currentPaceSecPerKm,
            averagePaceSecPerKm: result.averagePaceSecPerKm,
            targetPaceSecPerKm: targetPace,
            paceMinSecPerKm:
              currentStage?.paceMinSecPerKm ?? dashboard?.prescription?.paceMinSecPerKm,
            paceMaxSecPerKm:
              currentStage?.paceMaxSecPerKm ?? dashboard?.prescription?.paceMaxSecPerKm,
          });
          if (paceEval.status === "FASTER" || paceEval.status === "SLOWER") {
            audioCtrlRef.current?.speak(
              { type: "PACE_ALERT", message: paceEval.labelPt },
              audioSettings,
            );
          }
        }
      },
      (err) => {
        setGpsStatusMsg(
          err.code === 1
            ? "Permissão de GPS negada. Permita localização nas configurações."
            : "GPS indisponível no momento — cronômetro segue ativo.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [
    dashboard?.activeSession,
    dashboard?.prescription,
    currentStage,
    gpsEnabled,
    gpsRetryTick,
    autoPauseEnabled,
    audioSettings,
  ]);

  function addStageTime(
    prev: RunningStageTimesBreakdown,
    type: string,
    sec: number,
  ): RunningStageTimesBreakdown {
    const next = { ...prev };
    const safe = Math.max(0, Math.round(sec));
    if (type === "WARMUP") next.warmupSec += safe;
    else if (type === "WALK") next.walkSec += safe;
    else if (type === "RUN") next.runSec += safe;
    else if (type === "SPRINT" || type === "INTERVAL") next.sprintSec += safe;
    else if (type === "RECOVERY" || type === "ACTIVE_RECOVERY") next.recoverySec += safe;
    else if (type === "REST") next.restSec += safe;
    else if (type === "COOLDOWN") next.cooldownSec += safe;
    return next;
  }

  function handleAdvanceStage(status: "COMPLETED" | "SKIPPED") {
    if (!currentStage) return;
    setExecutedStages((prev) => [
      ...prev,
      {
        stageIndex: currentStage.stageIndex,
        stageId: currentStage.stageId,
        label: currentStage.label,
        type: currentStage.type,
        repetitionNumber: currentStage.repetitionNumber,
        actualDurationSeconds: stageElapsedSec,
        actualDistanceKm: null,
        status,
      },
    ]);
    if (status === "COMPLETED") {
      setStageTimes((prev) => addStageTime(prev, currentStage.type, stageElapsedSec));
    }
    if (nextStage) {
      setActiveStageIdx((i) => i + 1);
      setStageStartElapsedSec(liveSeconds);
      audioCtrlRef.current?.speak(
        { type: "STAGE_CHANGED", stageLabel: nextStage.label },
        audioSettings,
      );
    }
  }

  async function handleStartSession(scheduledWorkout?: RunningScheduledWorkoutDTO | null) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const envToUse =
        scheduledWorkout?.allowedEnvironment === "TREADMILL"
          ? "TREADMILL"
          : scheduledWorkout?.allowedEnvironment === "STREET"
            ? "STREET"
            : selectedEnv;
      setSelectedEnv(envToUse);

      const res = await fetch("/api/student/running/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "TIMER",
          environment: envToUse,
          workoutType: scheduledWorkout?.workoutType,
          scheduledWorkoutId: scheduledWorkout?.id ?? null,
          clientSessionUuid: `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Não foi possível iniciar a corrida.");
        return;
      }
      setDashboard(json.dashboard);
      setActiveStageIdx(0);
      setStageStartElapsedSec(0);
      setExecutedStages([]);
      setFinishDistanceKm("");
      setCurrentPaceSec(null);
      setAvgPaceSec(null);
      announced30sStageRef.current = null;
      setGpsState(createGpsTrackerState({ enabled: autoPauseEnabled }));
      setStageTimes({
        warmupSec: 0,
        walkSec: 0,
        runSec: 0,
        sprintSec: 0,
        recoverySec: 0,
        restSec: 0,
        cooldownSec: 0,
      });
      setSelectedWorkout(null);
      setPageTab("run");
      audioCtrlRef.current?.speak(
        {
          type: "RUN_STARTED",
          environmentLabel: envToUse === "TREADMILL" ? "esteira" : "rua",
        },
        audioSettings,
      );
    } catch {
      setError("Sem conexão para iniciar a corrida.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTimerAction(
    action: "PAUSE" | "RESUME" | "FINISH" | "CANCEL",
  ): Promise<boolean> {
    if (!dashboard?.activeSession || busy) return false;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = { action };
      if (action === "FINISH") {
        const dist = Number(finishDistanceKm.replace(",", "."));
        if (!Number.isFinite(dist) || dist <= 0) {
          setError("Informe a distância percorrida (km) antes de salvar.");
          return false;
        }
        payload.distanceKm = dist;
        payload.notes = finishNotes.trim() || null;
        payload.stageTimes = stageTimes;
        if (executedStages.length > 0) {
          payload.executedStages = executedStages;
        }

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
        return false;
      }

      setDashboard(data.dashboard);
      if (action === "FINISH") {
        try {
          localStorage.removeItem(OFFLINE_RUN_KEY);
        } catch {
          // noop
        }
        const saved = data.session as RunningSessionDTO;
        audioCtrlRef.current?.speak(
          {
            type: "RUN_FINISHED",
            distanceKm: saved.distanceKm,
            durationText: formatDurationClock(saved.durationSeconds),
          },
          audioSettings,
        );
        setFinishNotes("");
        setFinishDistanceKm("");
        setFeedbackModalSession({
          id: saved.id,
          distanceKm: saved.distanceKm,
          durationSeconds: saved.durationSeconds,
        });
        setFeedback("Corrida salva! Registre como foi seu esforço.");
        void loadMonthData(monthQueryStr);
      } else if (action === "CANCEL") {
        try {
          localStorage.removeItem(OFFLINE_RUN_KEY);
        } catch {
          // noop
        }
        setFinishDistanceKm("");
        setFeedback("Sessão encerrada.");
      }
      return true;
    } catch {
      setError("Erro de conexão ao salvar. Seus dados continuam aqui — tente novamente.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseCurrentAndOpenWorkout(w: RunningScheduledWorkoutDTO) {
    const ok = await handleTimerAction("CANCEL");
    if (ok) {
      setSelectedWorkout(w);
      if (w.allowedEnvironment === "TREADMILL") setSelectedEnv("TREADMILL");
      else if (w.allowedEnvironment === "STREET") setSelectedEnv("STREET");
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setManualError(null);

    const validation = validateManualRunInput(manualDistanceKm, manualMinutes);
    if (!validation.valid || !validation.distanceKm || !validation.durationSeconds) {
      setManualError(validation.error ?? "Dados inválidos.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/student/running/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "MANUAL",
          environment: selectedEnv,
          distanceKm: validation.distanceKm,
          durationSeconds: validation.durationSeconds,
          treadmillSpeedKmH:
            selectedEnv === "TREADMILL" && manualSpeedKmH.trim()
              ? Number(manualSpeedKmH.replace(",", "."))
              : null,
          treadmillInclinePct:
            selectedEnv === "TREADMILL" && manualInclinePct.trim()
              ? Number(manualInclinePct.replace(",", "."))
              : null,
          notes: manualNotes.trim() || null,
          clientSessionUuid: `run_man_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setManualError(json.error ?? "Erro ao salvar registro manual.");
        return;
      }
      setDashboard(json.dashboard);
      setManualSheetOpen(false);
      setManualDistanceKm("");
      setManualMinutes("");
      setManualSpeedKmH("");
      setManualInclinePct("");
      setManualNotes("");
      const saved = json.session as RunningSessionDTO;
      setFeedbackModalSession({
        id: saved.id,
        distanceKm: saved.distanceKm,
        durationSeconds: saved.durationSeconds,
      });
      void loadMonthData(monthQueryStr);
    } catch {
      setManualError("Sem conexão. Seus dados foram preservados — tente novamente.");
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
          ? { action, hideStartEndOnShare: !session.hideStartEndOnShare }
          : { action };
      const res = await fetch(`/api/student/running/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const json = await res.json();
        setDashboard(json.dashboard);
        setReportSession(json.session as RunningSessionDTO);
        setFeedback(
          action === "DELETE_LOCATION_HISTORY"
            ? "Coordenadas GPS apagadas; histórico preservado."
            : "Privacidade da rota atualizada.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  const activeSession = dashboard?.activeSession ?? null;

  // Distância e pace estritamente honestos durante a execução:
  // - Rua com GPS >= 50 m: usa distância/pace reais do GPS
  // - Esteira ou GPS sem sinal válido: null (renderiza "—", nunca velocidade/distância prevista!)
  const measuredDistanceKm: number | null =
    activeSession?.environment === "STREET" && gpsState.totalDistanceMeters >= 50
      ? gpsState.totalDistanceMeters / 1000
      : null;
  const computedLiveAvgPace: number | null =
    measuredDistanceKm !== null
      ? avgPaceSec ?? computePaceSecPerKm(measuredDistanceKm, liveSeconds)
      : null;

  const mascotState: MascotMotionState = !activeSession
    ? "WAITING"
    : activeSession.status === "PAUSED"
      ? "PAUSED"
      : activeSession.status === "COMPLETED"
        ? "FINISHED"
        : currentStage
          ? stageTypeToMascot(currentStage.type)
          : "RUNNING";

  const targetSpeedKmH = paceToSpeedKmH(
    currentStage?.targetPaceSecPerKm ?? dashboard?.prescription?.targetPaceSecPerKm,
  );

  const resolvedToday = todayDate || new Date().toISOString().slice(0, 10);
  const resolvedSelectedDate = selectedDate || resolvedToday;

  return (
    <StudentShell
      surfaceClassName="bg-[#111510]"
      containerClassName="max-w-[520px] md:max-w-[680px]"
      header={
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Link
              href="/app/treinos"
              aria-label="Voltar para treinos"
              className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#F4F5F1] transition-colors hover:bg-[#20281D]"
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </Link>
            <h1 className="truncate text-[24px] font-bold leading-tight tracking-tight text-[#F4F5F1]">
              Corrida
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              setManualError(null);
              setManualSheetOpen(true);
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full px-2.5 text-[14px] font-semibold text-[#D0ED83] hover:bg-[#20281D]"
          >
            + Manual
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <TrainingModeSwitcher active="running" variant="v2" />

        {/* 4 abas principais com sublinhado curto (sem repetir cápsula verde em 3 níveis) */}
        <div
          role="tablist"
          aria-label="Seções de corrida"
          className="grid grid-cols-4 border-b border-white/[0.08]"
        >
          {[
            { id: "calendar", label: "Treinos" },
            { id: "run", label: "Executar" },
            { id: "monthly", label: "Mensal" },
            { id: "history", label: "Histórico" },
          ].map((tab) => {
            const active = pageTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPageTab(tab.id as typeof pageTab)}
                className={`relative flex min-h-[44px] min-w-0 items-center justify-center px-1 text-[13px] transition-colors min-[360px]:text-[14px] ${
                  active ? "font-semibold text-[#F4F5F1]" : "font-medium text-[#A6AFA8]"
                }`}
              >
                <span className="truncate">{tab.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 h-[3px] w-10 rounded-full bg-[#D0ED83]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[14px] bg-red-500/12 p-3 text-[12px] text-red-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {feedback && (
          <div className="flex items-center gap-2 rounded-[14px] bg-[#20281D] px-3.5 py-2.5 text-[12px] text-[#D0ED83]">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-4" aria-busy="true">
            <div className="h-40 animate-pulse rounded-[24px] bg-[#20281D]/60" />
            <div className="h-64 animate-pulse rounded-[20px] bg-[#20281D]/40" />
          </div>
        ) : pageTab === "calendar" ? (
          selectedWorkout && !activeSession ? (
            <RunningPrepScreen
              workout={selectedWorkout}
              selectedEnv={selectedEnv}
              onEnvChange={setSelectedEnv}
              onBack={() => setSelectedWorkout(null)}
              onStart={() => void handleStartSession(selectedWorkout)}
              busy={busy}
            />
          ) : (
            <RunningTreinosTab
              todayDate={resolvedToday}
              viewYear={viewYear}
              viewMonth={viewMonth}
              onPrevMonth={handlePrevMonth}
              onNextMonth={handleNextMonth}
              selectedDate={resolvedSelectedDate}
              onSelectDate={setSelectedDate}
              workouts={calendarWorkouts}
              completedSessions={calendarSessions}
              activeSession={activeSession}
              liveSeconds={liveSeconds}
              weeklyCompletedKm={dashboard?.weeklyCompletedKm ?? 0}
              weeklyTargetKm={dashboard?.weeklyTargetKm ?? 0}
              raceGoals={raceGoals}
              mascotGender={mascotGender}
              onResumeActiveSession={() => setPageTab("run")}
              onPrepareWorkout={(w) => {
                setSelectedWorkout(w);
                if (w.allowedEnvironment === "TREADMILL") setSelectedEnv("TREADMILL");
                else if (w.allowedEnvironment === "STREET") setSelectedEnv("STREET");
              }}
              onStartFreeRun={() => {
                setSelectedWorkout(null);
                setPageTab("run");
              }}
              onViewSessionReport={(s) => setReportSession(s)}
              onCloseCurrentAndOpenWorkout={(w) =>
                void handleCloseCurrentAndOpenWorkout(w)
              }
            />
          )
        ) : pageTab === "run" ? (
          <RunningExecuteTab
            activeSession={activeSession}
            selectedEnv={selectedEnv}
            onEnvChange={setSelectedEnv}
            onStartFreeRun={() => void handleStartSession(null)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            mascotGender={mascotGender}
            onGenderChange={setMascotGender}
            mascotState={mascotState}
            batterySaver={batterySaver}
            onToggleBatterySaver={() => setBatterySaver((v) => !v)}
            reducedMotion={reducedMotion}
            onToggleReducedMotion={() => setReducedMotion((v) => !v)}
            liveSeconds={liveSeconds}
            measuredDistanceKm={measuredDistanceKm}
            currentPaceSec={measuredDistanceKm !== null ? currentPaceSec : null}
            avgPaceSec={computedLiveAvgPace}
            targetSpeedKmH={targetSpeedKmH}
            gpsPoints={gpsState.points}
            gpsStatusMsg={gpsStatusMsg}
            gpsEnabled={gpsEnabled}
            onToggleGps={() => setGpsEnabled((v) => !v)}
            onRetryGps={() => {
              setGpsEnabled(true);
              setGpsRetryTick((n) => n + 1);
            }}
            autoPauseEnabled={autoPauseEnabled}
            onToggleAutoPause={() => setAutoPauseEnabled((v) => !v)}
            expandedStages={expandedStages}
            activeStageIdx={activeStageIdx}
            stageRemainingSec={stageRemainingSec}
            executedStages={executedStages}
            onAdvanceStage={handleAdvanceStage}
            audioSettings={audioSettings}
            onAudioSettingsChange={setAudioSettings}
            finishDistanceKm={finishDistanceKm}
            onFinishDistanceChange={setFinishDistanceKm}
            treadmillSpeed={treadmillSpeed}
            onTreadmillSpeedChange={setTreadmillSpeed}
            treadmillIncline={treadmillIncline}
            onTreadmillInclineChange={setTreadmillIncline}
            finishNotes={finishNotes}
            onFinishNotesChange={setFinishNotes}
            onTimerAction={handleTimerAction}
            busy={busy}
            error={error}
          />
        ) : pageTab === "monthly" ? (
          <RunningMonthlyDashboard
            monthYearLabel={formatPtMonthYear(viewYear, viewMonth)}
            onPrevMonth={handlePrevMonth}
            onNextMonth={handleNextMonth}
            data={monthly}
            loading={monthlyLoading}
            onOpenPendingFeedback={(s) => setFeedbackModalSession(s)}
          />
        ) : (
          <RunningHistoryTab
            history={dashboard?.history ?? []}
            onOpenManualForm={() => {
              setManualError(null);
              setManualSheetOpen(true);
            }}
            onOpenReport={(s) => setReportSession(s)}
          />
        )}
      </div>

      {/* Bottom Sheet: Registro manual (acessível por + Manual e + Adicionar) */}
      <RunningBottomSheet
        open={manualSheetOpen}
        onClose={() => setManualSheetOpen(false)}
        title="Registro manual"
        subtitle="Atividade manual — não é marcada como GPS"
      >
        <form onSubmit={(e) => void handleManualSubmit(e)} className="space-y-3.5 text-[13px]">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSelectedEnv("STREET")}
              className={`min-h-[44px] rounded-full font-semibold ${
                selectedEnv === "STREET"
                  ? "bg-[#D0ED83] text-[#111510]"
                  : "bg-[#20281D] text-[#A6AFA8]"
              }`}
            >
              Rua
            </button>
            <button
              type="button"
              onClick={() => setSelectedEnv("TREADMILL")}
              className={`min-h-[44px] rounded-full font-semibold ${
                selectedEnv === "TREADMILL"
                  ? "bg-[#D0ED83] text-[#111510]"
                  : "bg-[#20281D] text-[#A6AFA8]"
              }`}
            >
              Esteira
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[#A6AFA8]">Distância (km)</span>
              <input
                inputMode="decimal"
                value={manualDistanceKm}
                onChange={(e) => setManualDistanceKm(e.target.value)}
                placeholder="Ex.: 5.0"
                className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#A6AFA8]">Duração (min)</span>
              <input
                inputMode="decimal"
                value={manualMinutes}
                onChange={(e) => setManualMinutes(e.target.value)}
                placeholder="Ex.: 30"
                className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
              />
            </label>
          </div>

          {selectedEnv === "TREADMILL" && (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[#A6AFA8]">Velocidade (km/h)</span>
                <input
                  inputMode="decimal"
                  value={manualSpeedKmH}
                  onChange={(e) => setManualSpeedKmH(e.target.value)}
                  placeholder="Ex.: 10.0"
                  className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#A6AFA8]">Inclinação (%)</span>
                <input
                  inputMode="decimal"
                  value={manualInclinePct}
                  onChange={(e) => setManualInclinePct(e.target.value)}
                  placeholder="Ex.: 1.0"
                  className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
                />
              </label>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-[#A6AFA8]">Observações (opcional)</span>
            <input
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="Como foi o treino?"
              className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#111510] px-3.5 text-[#F4F5F1]"
            />
          </label>

          {manualError && (
            <p role="alert" className="rounded-[12px] bg-red-500/12 p-2.5 text-[12px] text-red-200">
              {manualError}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="min-h-[50px] w-full rounded-full bg-[#D0ED83] text-[15px] font-semibold text-[#111510] disabled:opacity-60"
          >
            {busy ? "Salvando..." : "Salvar corrida manual"}
          </button>
        </form>
      </RunningBottomSheet>

      {/* Termômetro pós-corrida */}
      {feedbackModalSession && (
        <RunningFeedbackThermometer
          sessionId={feedbackModalSession.id}
          distanceKm={feedbackModalSession.distanceKm}
          durationText={formatDurationClock(feedbackModalSession.durationSeconds)}
          onSubmitted={() => {
            setFeedbackModalSession(null);
            setFeedback("Feedback enviado ao treinador com sucesso!");
            void loadAll();
          }}
          onDefer={() => setFeedbackModalSession(null)}
        />
      )}

      {/* Relatório individual (inclui privacidade e exclusão apenas do GPS) */}
      <RunningSessionReportModal
        session={reportSession}
        onClose={() => setReportSession(null)}
        onRequestFeedback={(s) => {
          setReportSession(null);
          setFeedbackModalSession({
            id: s.id,
            distanceKm: s.distanceKm,
            durationSeconds: s.durationSeconds,
          });
        }}
        onTogglePrivacy={(s) => handlePrivacyAction(s, "UPDATE_PRIVACY")}
        onDeleteGps={(s) => handlePrivacyAction(s, "DELETE_LOCATION_HISTORY")}
      />
    </StudentShell>
  );
}
