"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookmarkPlus, CalendarPlus, Footprints, Plus, Save, Trash2 } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import {
  formatDurationClock,
  formatPace,
  type RunningEnvironment,
  type RunningPrescriptionDTO,
  type RunningSessionDTO,
  type RunningStageSpec,
  type RunningStageType,
  type RunningWorkoutTemplateDTO,
  type RunningWorkoutType,
} from "@/modules/running/contracts";

const WEEKDAYS = [
  { value: 1, label: "Seg" },
  { value: 2, label: "Ter" },
  { value: 3, label: "Qua" },
  { value: 4, label: "Qui" },
  { value: 5, label: "Sex" },
  { value: 6, label: "Sáb" },
  { value: 0, label: "Dom" },
];

const WORKOUT_TYPE_OPTIONS: Array<{ value: RunningWorkoutType; label: string }> = [
  { value: "CONTINUOUS", label: "Corrida contínua" },
  { value: "DISTANCE", label: "Por distância" },
  { value: "DURATION", label: "Por duração" },
  { value: "RECOVERY", label: "Regenerativa" },
  { value: "LONG_RUN", label: "Longão" },
  { value: "INTERVAL", label: "Intervalado" },
  { value: "FARTLEK", label: "Fartlek" },
  { value: 
    "PROGRESSIVE", label: "Progressiva" },
  { value: "TEMPO_RUN", label: "Tempo Run" },
  { value: "WALK", label: "Caminhada" },
  { value: "RUN_WALK", label: "Alternância corrida/caminhada" },
  { value: "TREADMILL", label: "Esteira" },
  { value: "HYBRID", label: "Híbrido" },
];

const STAGE_LABELS: Record<RunningStageType, string> = {
  WARMUP: "Aquecimento",
  RUN: "Corrida",
  SPRINT: "Tiro / Aceleração",
  INTERVAL: "Tiro",
  WALK: "Caminhada",
  ACTIVE_RECOVERY: "Recuperação ativa",
  RECOVERY: "Recuperação",
  REST: "Descanso",
  COOLDOWN: "Desaquecimento",
};

export function StudentRunningScheduleCard({ studentId }: { studentId: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("Treino de Corrida");
  const [goal, setGoal] = useState("Base aeróbica");
  const [workoutType, setWorkoutType] = useState<RunningWorkoutType>("CONTINUOUS");
  const [dailyGoalKm, setDailyGoalKm] = useState("5");
  const [weeklyGoalKm, setWeeklyGoalKm] = useState("15");
  const [allowedEnvironment, setAllowedEnvironment] =
    useState<RunningEnvironment>("BOTH");
  const [runDays, setRunDays] = useState<number[]>([1, 3, 5]);
  const [expectedDurationMin, setExpectedDurationMin] = useState("");
  const [targetPaceMin, setTargetPaceMin] = useState("");
  const [paceMinRange, setPaceMinRange] = useState("");
  const [paceMaxRange, setPaceMaxRange] = useState("");
  const [intensityLabel, setIntensityLabel] = useState("Moderada");
  const [targetRpe, setTargetRpe] = useState("6");
  const [allowMultipleSessions, setAllowMultipleSessions] = useState(true);
  const [notes, setNotes] = useState("");
  const [stages, setStages] = useState<RunningStageSpec[]>([]);
  const [templates, setTemplates] = useState<RunningWorkoutTemplateDTO[]>([]);
  const [recentSessions, setRecentSessions] = useState<RunningSessionDTO[]>([]);

  // Novo estágio rápido
  const [newStageType, setNewStageType] = useState<RunningStageType>("RUN");
  const [newStageLabel, setNewStageLabel] = useState("Bloco principal");
  const [newStageDistKm, setNewStageDistKm] = useState("1");
  const [newStageMin, setNewStageMin] = useState("5");
  const [newStageReps, setNewStageReps] = useState("1");

  // Agendamento de rotina
  const [schedTitle, setSchedTitle] = useState("Avaliação física trimestral");
  const [schedType, setSchedType] = useState<
    "PHYSICAL_ASSESSMENT" | "REASSESSMENT" | "CONSULTATION"
  >("PHYSICAL_ASSESSMENT");
  const [schedDate, setSchedDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [schedTime, setSchedTime] = useState("09:00");
  const [schedFeedback, setSchedFeedback] = useState<string | null>(null);

  const loadRunning = useCallback(async () => {
    try {
      const [rxRes, tplRes] = await Promise.all([
        fetch(`/api/trainer/students/${studentId}/running`, { cache: "no-store" }),
        fetch("/api/trainer/running-templates", { cache: "no-store" }),
      ]);
      if (rxRes.ok) {
        const data = (await rxRes.json()) as {
          prescription: RunningPrescriptionDTO | null;
          recentSessions: RunningSessionDTO[];
        };
        if (data.prescription) {
          setTitle(data.prescription.title ?? "Treino de Corrida");
          setGoal(data.prescription.goal ?? "");
          setWorkoutType(data.prescription.workoutType);
          setDailyGoalKm(String(data.prescription.dailyGoalKm));
          setWeeklyGoalKm(String(data.prescription.weeklyGoalKm));
          setAllowedEnvironment(data.prescription.allowedEnvironment);
          setRunDays(data.prescription.runDaysOfWeek);
          setExpectedDurationMin(
            data.prescription.expectedDurationMin
              ? String(data.prescription.expectedDurationMin)
              : "",
          );
          setTargetPaceMin(
            data.prescription.targetPaceSecPerKm
              ? (data.prescription.targetPaceSecPerKm / 60).toFixed(1)
              : "",
          );
          setPaceMinRange(
            data.prescription.paceMinSecPerKm
              ? (data.prescription.paceMinSecPerKm / 60).toFixed(1)
              : "",
          );
          setPaceMaxRange(
            data.prescription.paceMaxSecPerKm
              ? (data.prescription.paceMaxSecPerKm / 60).toFixed(1)
              : "",
          );
          setIntensityLabel(data.prescription.intensityLabel ?? "");
          setTargetRpe(
            data.prescription.targetRpe ? String(data.prescription.targetRpe) : "",
          );
          setAllowMultipleSessions(data.prescription.allowMultipleSessions);
          setStages(data.prescription.stages ?? []);
          setNotes(data.prescription.notes ?? "");
        }
        setRecentSessions(data.recentSessions ?? []);
      }
      if (tplRes.ok) {
        const tplJson = (await tplRes.json()) as {
          templates: RunningWorkoutTemplateDTO[];
        };
        setTemplates(tplJson.templates ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadRunning();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadRunning]);

  function toggleRunDay(day: number) {
    setRunDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  function handleAddStage() {
    const stage: RunningStageSpec = {
      id: `stage-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: newStageType,
      label: newStageLabel.trim() || STAGE_LABELS[newStageType],
      distanceKm: newStageDistKm.trim() ? Number(newStageDistKm) : null,
      durationSeconds: newStageMin.trim() ? Math.round(Number(newStageMin) * 60) : null,
      repetitions: Math.max(1, Number(newStageReps) || 1),
    };
    setStages((prev) => [...prev, stage]);
  }

  function applyTemplate(tpl: RunningWorkoutTemplateDTO) {
    setTitle(tpl.name);
    setWorkoutType(tpl.workoutType);
    setAllowedEnvironment(tpl.defaultEnvironment);
    if (tpl.estimatedDistanceKm) setDailyGoalKm(String(tpl.estimatedDistanceKm));
    if (tpl.estimatedDurationMin) setExpectedDurationMin(String(tpl.estimatedDurationMin));
    setStages(tpl.stages);
    setFeedback(`Modelo "${tpl.name}" carregado no formulário.`);
  }

  async function handleSaveAsTemplate() {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/trainer/running-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: title.trim() || `Modelo ${workoutType}`,
          description: goal.trim() || null,
          workoutType,
          defaultEnvironment: allowedEnvironment,
          estimatedDistanceKm: Number(dailyGoalKm) || null,
          estimatedDurationMin: expectedDurationMin.trim()
            ? Number(expectedDurationMin)
            : null,
          stages,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setTemplates((prev) => [json.template, ...prev]);
        setFeedback("Modelo de corrida salvo na sua biblioteca reutilizável.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePrescription(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const restDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !runDays.includes(d));
      const toPaceSec = (val: string) =>
        val.trim() && Number(val) > 0 ? Math.round(Number(val) * 60) : null;

      const res = await fetch(`/api/trainer/students/${studentId}/running`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || null,
          goal: goal.trim() || null,
          workoutType,
          dailyGoalKm: Number(dailyGoalKm) || 5,
          weeklyGoalKm: Number(weeklyGoalKm) || 15,
          runDaysOfWeek: runDays,
          restDaysOfWeek: restDays,
          allowedEnvironment,
          expectedDurationMin: expectedDurationMin.trim()
            ? Math.round(Number(expectedDurationMin))
            : null,
          targetPaceSecPerKm: toPaceSec(targetPaceMin),
          paceMinSecPerKm: toPaceSec(paceMinRange),
          paceMaxSecPerKm: toPaceSec(paceMaxRange),
          intensityLabel: intensityLabel.trim() || null,
          targetRpe: targetRpe.trim() ? Number(targetRpe) : null,
          stages,
          allowMultipleSessions,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao salvar prescrição de corrida.");
        return;
      }
      setRecentSessions(data.recentSessions ?? recentSessions);
      setFeedback("Prescrição estruturada de corrida salva e liberada ao aluno!");
    } catch {
      setError("Falha de comunicação ao salvar corrida.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateSchedule(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSchedFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/trainer/students/${studentId}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: schedType,
          title: schedTitle.trim() || "Avaliação física",
          scheduledDate: schedDate,
          scheduledTime: schedTime || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao agendar compromisso.");
        return;
      }
      setSchedFeedback("Agendamento adicionado à Minha Rotina do aluno.");
    } catch {
      setError("Erro de rede ao agendar compromisso.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
              <Footprints className="h-4 w-4 text-[#CDFA48]" />
              Construtor & Prescrição de Corrida
            </h2>
            <p className="text-xs text-[#A1A1AA]">
              Tipos de treino, etapas estruturadas, faixa de pace e modelos reutilizáveis
            </p>
          </div>
          <Badge tone="neutral">{recentSessions.length} registro(s)</Badge>
        </div>

        {loading ? (
          <p className="text-xs text-[#A1A1AA]">Carregando prescrição...</p>
        ) : (
          <form onSubmit={handleSavePrescription} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}
            {feedback && (
              <div className="rounded-xl border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-3 py-2 text-xs text-[#e8ff9c]">
                {feedback}
              </div>
            )}

            {templates.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#141414] p-2.5">
                <span className="text-xs font-medium text-[#A1A1AA]">
                  Aplicar modelo salvo:
                </span>
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="rounded-lg border border-white/10 bg-[#202020] px-2.5 py-1 text-xs text-[#CDFA48] hover:border-[#CDFA48]/50"
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label="Nome do treino"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Input
                label="Objetivo"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-[#F5F5F5]">
                  Modalidade / Tipo
                </label>
                <select
                  value={workoutType}
                  onChange={(e) => setWorkoutType(e.target.value as RunningWorkoutType)}
                  className="min-h-[48px] w-full rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
                >
                  {WORKOUT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input
                label="Meta diária (km)"
                type="number"
                step="0.1"
                value={dailyGoalKm}
                onChange={(e) => setDailyGoalKm(e.target.value)}
              />
              <Input
                label="Meta semanal (km)"
                type="number"
                step="0.5"
                value={weeklyGoalKm}
                onChange={(e) => setWeeklyGoalKm(e.target.value)}
              />
              <Input
                label="Duração prev. (min)"
                type="number"
                value={expectedDurationMin}
                onChange={(e) => setExpectedDurationMin(e.target.value)}
              />
              <Input
                label="RPE alvo (1–10)"
                type="number"
                min={1}
                max={10}
                value={targetRpe}
                onChange={(e) => setTargetRpe(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input
                label="Pace alvo (min/km)"
                type="number"
                step="0.1"
                value={targetPaceMin}
                onChange={(e) => setTargetPaceMin(e.target.value)}
                placeholder="Ex: 5.5"
              />
              <Input
                label="Pace mín (min/km)"
                type="number"
                step="0.1"
                value={paceMinRange}
                onChange={(e) => setPaceMinRange(e.target.value)}
                placeholder="Ex: 5.0"
              />
              <Input
                label="Pace máx (min/km)"
                type="number"
                step="0.1"
                value={paceMaxRange}
                onChange={(e) => setPaceMaxRange(e.target.value)}
                placeholder="Ex: 6.0"
              />
              <Input
                label="Intensidade"
                value={intensityLabel}
                onChange={(e) => setIntensityLabel(e.target.value)}
                placeholder="Leve / Z2 / Limiar"
              />
            </div>

            {/* Construtor de etapas */}
            <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#141414] p-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Etapas estruturadas ({stages.length})
              </p>

              {stages.length > 0 && (
                <div className="space-y-1.5">
                  {stages.map((st, idx) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between rounded-xl bg-[#202020] px-3 py-2 text-xs"
                    >
                      <span>
                        <strong className="text-[#CDFA48]">
                          {idx + 1}. {STAGE_LABELS[st.type]}
                        </strong>{" "}
                        · {st.label}
                        {st.distanceKm ? ` · ${st.distanceKm} km` : ""}
                        {st.durationSeconds
                          ? ` · ${Math.round(st.durationSeconds / 60)} min`
                          : ""}
                        {st.repetitions && st.repetitions > 1
                          ? ` · ${st.repetitions}x`
                          : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setStages((prev) => prev.filter((item) => item.id !== st.id))
                        }
                        className="text-[#A1A1AA] hover:text-red-400"
                        aria-label="Remover etapa"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                <select
                  value={newStageType}
                  onChange={(e) => setNewStageType(e.target.value as RunningStageType)}
                  className="min-h-[40px] rounded-xl border border-white/10 bg-[#1c1c1c] px-2 text-xs text-white"
                >
                  {Object.entries(STAGE_LABELS).map(([val, lbl]) => (
                    <option key={val} value={val}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newStageLabel}
                  onChange={(e) => setNewStageLabel(e.target.value)}
                  placeholder="Descrição"
                  className="min-h-[40px] rounded-xl border border-white/10 bg-[#1c1c1c] px-2 text-xs text-white sm:col-span-2"
                />
                <input
                  type="number"
                  step="0.1"
                  value={newStageDistKm}
                  onChange={(e) => setNewStageDistKm(e.target.value)}
                  placeholder="km"
                  className="min-h-[40px] rounded-xl border border-white/10 bg-[#1c1c1c] px-2 text-xs text-white"
                />
                <input
                  type="number"
                  value={newStageMin}
                  onChange={(e) => setNewStageMin(e.target.value)}
                  placeholder="min"
                  className="min-h-[40px] rounded-xl border border-white/10 bg-[#1c1c1c] px-2 text-xs text-white"
                />
                <div className="flex gap-1">
                  <input
                    type="number"
                    min={1}
                    value={newStageReps}
                    onChange={(e) => setNewStageReps(e.target.value)}
                    placeholder="reps"
                    className="min-h-[40px] w-14 rounded-xl border border-white/10 bg-[#1c1c1c] px-2 text-xs text-white"
                  />
                  <Button type="button" variant="secondary" onClick={handleAddStage}>
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-medium text-[#A1A1AA]">
                Dias de corrida (demais dias ficam como descanso)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((day) => {
                  const active = runDays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleRunDay(day.value)}
                      className={`min-h-[36px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        active
                          ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                          : "border-white/10 bg-[#171717] text-[#A1A1AA]"
                      }`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-sm font-medium text-[#F5F5F5]">
                  Ambiente autorizado
                </label>
                <select
                  value={allowedEnvironment}
                  onChange={(e) =>
                    setAllowedEnvironment(e.target.value as RunningEnvironment)
                  }
                  className="min-h-[48px] w-full rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
                >
                  <option value="BOTH">Rua ou Esteira</option>
                  <option value="STREET">Somente Rua</option>
                  <option value="TREADMILL">Somente Esteira</option>
                </select>
              </div>

              <label className="flex items-center justify-between rounded-[12px] border border-white/10 bg-[#171717] px-3.5 py-3 text-sm text-[#F5F5F5] sm:mt-6">
                <span>Permitir dividir em múltiplas sessões</span>
                <input
                  type="checkbox"
                  checked={allowMultipleSessions}
                  onChange={(e) => setAllowMultipleSessions(e.target.checked)}
                  className="h-4 w-4 accent-[#CDFA48]"
                />
              </label>
            </div>

            <Input
              label="Orientações ao aluno"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Aquecimento leve 5 min, ritmo conversacional..."
            />

            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={saving}>
                <Save className="h-4 w-4" />
                Salvar prescrição de corrida
              </Button>
              <Button
                type="button"
                variant="secondary"
                loading={saving}
                onClick={() => void handleSaveAsTemplate()}
              >
                <BookmarkPlus className="h-4 w-4" />
                Salvar como modelo
              </Button>
            </div>
          </form>
        )}

        {recentSessions.length > 0 && (
          <div className="border-t border-white/10 pt-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Últimas corridas do aluno
            </p>
            <div className="space-y-1.5">
              {recentSessions.slice(0, 5).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl bg-[#202020] px-3 py-2 text-xs"
                >
                  <span className="text-[#F5F5F5]">
                    {s.localDate} • <strong>{s.distanceKm.toFixed(2)} km</strong> (
                    {s.environment === "STREET" ? "Rua" : "Esteira"})
                  </span>
                  <span className="text-[#A1A1AA]">
                    {formatDurationClock(s.activeDurationSeconds || s.durationSeconds)} •{" "}
                    {formatPace(s.telemetry?.calculatedPaceSecPerKm ?? null)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Agendar Avaliação Física / Consulta na Rotina */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
              <CalendarPlus className="h-4 w-4 text-[#CDFA48]" />
              Agendar Avaliação / Consulta
            </h2>
            <p className="text-xs text-[#A1A1AA]">
              Aparece automaticamente na aba Minha Rotina do aluno
            </p>
          </div>
        </div>

        {schedFeedback && (
          <div className="rounded-xl border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-3 py-2 text-xs text-[#e8ff9c]">
            {schedFeedback}
          </div>
        )}

        <form onSubmit={handleCreateSchedule} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <select
            value={schedType}
            onChange={(e) =>
              setSchedType(
                e.target.value as "PHYSICAL_ASSESSMENT" | "REASSESSMENT" | "CONSULTATION",
              )
            }
            className="min-h-[48px] rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
          >
            <option value="PHYSICAL_ASSESSMENT">Avaliação física</option>
            <option value="REASSESSMENT">Reavaliação</option>
            <option value="CONSULTATION">Consulta</option>
          </select>

          <input
            type="text"
            value={schedTitle}
            onChange={(e) => setSchedTitle(e.target.value)}
            placeholder="Título"
            className="min-h-[48px] rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
          />

          <input
            type="date"
            value={schedDate}
            onChange={(e) => setSchedDate(e.target.value)}
            className="min-h-[48px] rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
          />

          <div className="flex gap-2">
            <input
              type="time"
              value={schedTime}
              onChange={(e) => setSchedTime(e.target.value)}
              className="min-h-[48px] w-28 rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
            />
            <Button type="submit" loading={saving} className="flex-1">
              Agendar
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
