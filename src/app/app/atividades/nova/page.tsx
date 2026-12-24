"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { StudentShell } from "@/components/layout/StudentShell";
import { ActivityHeader } from "@/components/student/atividades/ActivityHeader";
import { ModalityIcon } from "@/components/student/atividades/modalities";
import { ACTIVITY_MODALITIES, type ActivityModality } from "@/modules/activities/contracts";

function nowLocalInput(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const optNum = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

const inputClass =
  "min-h-[46px] w-full rounded-[12px] border border-[#2C322E] bg-[#101211] px-3 text-[15px] text-[#F3F5F1] placeholder:text-[#6F756F]";

/** Registro manual: escolhe a categoria e preenche os dados do treino. */
export default function NewActivityPage() {
  const router = useRouter();
  const [modality, setModality] = useState<ActivityModality | null>(null);
  const [startedAt, setStartedAt] = useState(nowLocalInput);
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("45");
  const [distanceKm, setDistanceKm] = useState("");
  const [calories, setCalories] = useState("");
  const [avgHr, setAvgHr] = useState("");
  const [maxHr, setMaxHr] = useState("");
  const [rpe, setRpe] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meta = ACTIVITY_MODALITIES.find((m) => m.key === modality);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modality) return;
    setSaving(true);
    setError(null);
    try {
      const body = {
        modality,
        startedAt: new Date(startedAt).toISOString(),
        durationSeconds: (Number(hours) || 0) * 3600 + (Number(minutes) || 0) * 60,
        distanceKm: meta?.hasDistance ? optNum(distanceKm) : null,
        calories: optNum(calories),
        avgHr: optNum(avgHr),
        maxHr: optNum(maxHr),
        rpe: optNum(rpe),
        notes: notes.trim() || null,
      };
      const res = await fetch("/api/student/atividades", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        const issue = json?.issues?.[0]?.message as string | undefined;
        throw new Error(issue ?? json?.error ?? "Não foi possível salvar.");
      }
      router.push(`/app/atividades/${json.activity.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
      setSaving(false);
    }
  };

  return (
    <StudentShell
      hideBottomNav
      surfaceClassName="bg-[#101211]"
      header={<ActivityHeader title="Registrar atividade" subtitle={meta ? meta.label : "Escolha a categoria"} />}
    >
      {!modality ? (
        <ul className="grid grid-cols-3 gap-2" aria-label="Categorias de atividade">
          {ACTIVITY_MODALITIES.map((m) => (
            <li key={m.key}>
              <button
                type="button"
                onClick={() => setModality(m.key)}
                className="flex min-h-[92px] w-full flex-col items-center justify-center gap-2 rounded-[14px] border border-[#2C322E] bg-[#191D1B] px-1.5 text-center hover:border-[#CDEF7F]/45"
              >
                <ModalityIcon modality={m.key} className="h-6 w-6 text-[#CDEF7F]" />
                <span className="text-[12px] font-semibold leading-tight text-[#F3F5F1]">{m.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <button
            type="button"
            onClick={() => setModality(null)}
            className="flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[#2C322E] bg-[#191D1B] px-3 text-[13px] font-semibold text-[#F3F5F1]"
          >
            <ModalityIcon modality={modality} className="h-4 w-4 text-[#CDEF7F]" />
            {meta?.label} · trocar
          </button>

          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold text-[#F3F5F1]">Data e hora de início</span>
            <input type="datetime-local" required value={startedAt} onChange={(e) => setStartedAt(e.target.value)} className={inputClass} />
          </label>

          <fieldset className="space-y-1.5">
            <legend className="text-[13px] font-semibold text-[#F3F5F1]">Duração</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2">
                <input type="number" inputMode="numeric" min={0} max={24} value={hours} onChange={(e) => setHours(e.target.value)} className={inputClass} aria-label="Horas" />
                <span className="text-[13px] text-[#A7ADA7]">h</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="number" inputMode="numeric" min={0} max={59} value={minutes} onChange={(e) => setMinutes(e.target.value)} className={inputClass} aria-label="Minutos" />
                <span className="text-[13px] text-[#A7ADA7]">min</span>
              </label>
            </div>
          </fieldset>

          {meta?.hasDistance && (
            <label className="block space-y-1.5">
              <span className="text-[13px] font-semibold text-[#F3F5F1]">Distância (km) · opcional</span>
              <input type="text" inputMode="decimal" placeholder="Ex.: 25,5" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} className={inputClass} />
            </label>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-semibold text-[#F3F5F1]">Calorias · opcional</span>
              <input type="number" inputMode="numeric" min={0} placeholder="kcal" value={calories} onChange={(e) => setCalories(e.target.value)} className={inputClass} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-semibold text-[#F3F5F1]">Esforço (1–10)</span>
              <input type="number" inputMode="numeric" min={1} max={10} placeholder="opcional" value={rpe} onChange={(e) => setRpe(e.target.value)} className={inputClass} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-semibold text-[#F3F5F1]">FC média</span>
              <input type="number" inputMode="numeric" min={30} max={240} placeholder="bpm" value={avgHr} onChange={(e) => setAvgHr(e.target.value)} className={inputClass} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-semibold text-[#F3F5F1]">FC máxima</span>
              <input type="number" inputMode="numeric" min={30} max={240} placeholder="bpm" value={maxHr} onChange={(e) => setMaxHr(e.target.value)} className={inputClass} />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold text-[#F3F5F1]">Observação · opcional</span>
            <textarea maxLength={500} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${inputClass} py-2.5`} />
          </label>

          {error && (
            <p role="alert" className="text-[13px] text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="min-h-[50px] w-full rounded-[14px] bg-[#CDEF7F] text-[15px] font-bold text-[#101211] disabled:opacity-60"
          >
            {saving ? "Salvando..." : "Salvar atividade"}
          </button>
        </form>
      )}
    </StudentShell>
  );
}
