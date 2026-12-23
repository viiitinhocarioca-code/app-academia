"use client";

import { useEffect } from "react";
import { HeartPulse, X } from "lucide-react";
import { Button, Input } from "@/components/ui/primitives";

function ScaleSelector({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#F5F5F5]">{label}</span>
        <span className="font-semibold tabular-nums text-[#CBEA77]">{value}/5</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className={`min-h-[38px] rounded-xl border text-xs font-bold transition-colors ${
              value === n
                ? "border-[#CBEA77] bg-[#CBEA77] text-[#0D0F0F]"
                : "border-[#2D302D] bg-[#222422] text-[#A1A1AA] hover:text-[#F5F5F5]"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

interface RoutineCheckInModalProps {
  open: boolean;
  selectedDate: string;
  mood: number;
  setMood: (v: number) => void;
  energyLevel: number;
  setEnergyLevel: (v: number) => void;
  sleepQuality: number;
  setSleepQuality: (v: number) => void;
  sleepHours: string;
  setSleepHours: (v: string) => void;
  fatigueLevel: number;
  setFatigueLevel: (v: number) => void;
  muscleRecovery: number;
  setMuscleRecovery: (v: number) => void;
  motivationLevel: number;
  setMotivationLevel: (v: number) => void;
  checkInNotes: string;
  setCheckInNotes: (v: string) => void;
  shareWithTrainer: boolean;
  setShareWithTrainer: (v: boolean) => void;
  saving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export function RoutineCheckInModal({
  open,
  selectedDate,
  mood,
  setMood,
  energyLevel,
  setEnergyLevel,
  sleepQuality,
  setSleepQuality,
  sleepHours,
  setSleepHours,
  fatigueLevel,
  setFatigueLevel,
  muscleRecovery,
  setMuscleRecovery,
  motivationLevel,
  setMotivationLevel,
  checkInNotes,
  setCheckInNotes,
  shareWithTrainer,
  setShareWithTrainer,
  saving,
  onSubmit,
  onClose,
}: RoutineCheckInModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkin-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-[460px] overflow-y-auto rounded-[22px] border border-[#2D302D] bg-[#141615] p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#CBEA77]/15 text-[#CBEA77]">
              <HeartPulse className="h-4 w-4" />
            </span>
            <div>
              <h2 id="checkin-modal-title" className="text-base font-bold text-[#F5F5F5]">
                Check-in diário e sono
              </h2>
              <p className="text-xs text-[#A1A1AA]">{selectedDate}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar check-in"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-4 space-y-3.5">
          <ScaleSelector label="Como está se sentindo (Humor)" value={mood} onChange={setMood} />
          <ScaleSelector label="Nível de disposição" value={energyLevel} onChange={setEnergyLevel} />
          <ScaleSelector label="Qualidade do sono" value={sleepQuality} onChange={setSleepQuality} />

          <div className="space-y-1">
            <label htmlFor="sleep-hours-input" className="text-xs text-[#F5F5F5]">
              Horas dormidas
            </label>
            <Input
              id="sleep-hours-input"
              type="number"
              step="0.5"
              min="0"
              max="24"
              value={sleepHours}
              onChange={(e) => setSleepHours(e.target.value)}
              placeholder="Ex.: 7.5"
            />
          </div>

          <ScaleSelector label="Nível de cansaço (1 baixo, 5 alto)" value={fatigueLevel} onChange={setFatigueLevel} />
          <ScaleSelector label="Recuperação muscular" value={muscleRecovery} onChange={setMuscleRecovery} />
          <ScaleSelector label="Motivação" value={motivationLevel} onChange={setMotivationLevel} />

          <div className="space-y-1">
            <label htmlFor="checkin-notes-input" className="text-xs text-[#F5F5F5]">
              Observações opcionais
            </label>
            <textarea
              id="checkin-notes-input"
              rows={2}
              value={checkInNotes}
              onChange={(e) => setCheckInNotes(e.target.value)}
              placeholder="Alguma dor, viagem ou observação relevante?"
              className="w-full rounded-[12px] border border-[#2D302D] bg-[#181A19] px-3 py-2 text-xs text-[#F5F5F5] placeholder:text-[#71717A] focus:border-[#CBEA77] focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
            <input
              type="checkbox"
              checked={shareWithTrainer}
              onChange={(e) => setShareWithTrainer(e.target.checked)}
              className="h-4 w-4 accent-[#CBEA77]"
            />
            Compartilhar resumo com meu treinador
          </label>

          <Button type="submit" fullWidth loading={saving}>
            Salvar check-in
          </Button>
        </form>
      </div>
    </div>
  );
}
