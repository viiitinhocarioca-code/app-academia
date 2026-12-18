"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarPlus, Footprints, Save } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import {
  formatDurationClock,
  formatPace,
  type RunningEnvironment,
  type RunningPrescriptionDTO,
  type RunningSessionDTO,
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

export function StudentRunningScheduleCard({ studentId }: { studentId: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [dailyGoalKm, setDailyGoalKm] = useState("5");
  const [weeklyGoalKm, setWeeklyGoalKm] = useState("15");
  const [allowedEnvironment, setAllowedEnvironment] =
    useState<RunningEnvironment>("BOTH");
  const [runDays, setRunDays] = useState<number[]>([1, 3, 5]);
  const [expectedDurationMin, setExpectedDurationMin] = useState("");
  const [targetPaceMin, setTargetPaceMin] = useState("");
  const [allowMultipleSessions, setAllowMultipleSessions] = useState(true);
  const [notes, setNotes] = useState("");
  const [recentSessions, setRecentSessions] = useState<RunningSessionDTO[]>([]);

  // Agendamento de rotina (avaliação física / consulta)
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
      const res = await fetch(`/api/trainer/students/${studentId}/running`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        prescription: RunningPrescriptionDTO | null;
        recentSessions: RunningSessionDTO[];
      };
      if (data.prescription) {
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
        setAllowMultipleSessions(data.prescription.allowMultipleSessions);
        setNotes(data.prescription.notes ?? "");
      }
      setRecentSessions(data.recentSessions ?? []);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void loadRunning();
  }, [loadRunning]);

  function toggleRunDay(day: number) {
    setRunDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  async function handleSavePrescription(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const restDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !runDays.includes(d));
      const paceSec =
        targetPaceMin.trim() && Number(targetPaceMin) > 0
          ? Math.round(Number(targetPaceMin) * 60)
          : null;

      const res = await fetch(`/api/trainer/students/${studentId}/running`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dailyGoalKm: Number(dailyGoalKm) || 5,
          weeklyGoalKm: Number(weeklyGoalKm) || 15,
          runDaysOfWeek: runDays,
          restDaysOfWeek: restDays,
          allowedEnvironment,
          expectedDurationMin: expectedDurationMin.trim()
            ? Math.round(Number(expectedDurationMin))
            : null,
          targetPaceSecPerKm: paceSec,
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
      setFeedback("Prescrição de corrida salva e liberada ao aluno!");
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
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
              <Footprints className="h-4 w-4 text-[#CDFA48]" />
              Prescrição de Corrida
            </h2>
            <p className="text-xs text-[#A1A1AA]">
              Metas diárias, dias de corrida/descanso e ambiente autorizado
            </p>
          </div>
          <Badge tone="neutral">{recentSessions.length} registro(s)</Badge>
        </div>

        {loading ? (
          <p className="text-xs text-[#A1A1AA]">Carregando prescrição...</p>
        ) : (
          <form onSubmit={handleSavePrescription} className="space-y-3">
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
                placeholder="Opcional"
              />
              <Input
                label="Pace alvo (min/km)"
                type="number"
                step="0.1"
                value={targetPaceMin}
                onChange={(e) => setTargetPaceMin(e.target.value)}
                placeholder="Ex: 5.5"
              />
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

            <Button type="submit" loading={saving}>
              <Save className="h-4 w-4" />
              Salvar prescrição de corrida
            </Button>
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
                    {formatDurationClock(s.durationSeconds)} •{" "}
                    {formatPace(s.telemetry?.calculatedPaceSecPerKm ?? null)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Card rápido para agendar Avaliação Física / Consulta na Rotina */}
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
