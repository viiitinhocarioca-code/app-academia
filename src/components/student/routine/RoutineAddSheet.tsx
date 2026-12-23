"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Apple,
  Bell,
  ChevronRight,
  Footprints,
  Plus,
  X,
} from "lucide-react";
import { Button, Input } from "@/components/ui/primitives";

export interface EditingHabitDraft {
  id: string;
  title: string;
  description: string;
  scheduledDate: string;
  scheduledTime: string;
}

interface RoutineAddSheetProps {
  open: boolean;
  defaultDate: string;
  hasActiveMealPlan: boolean;
  editingHabit: EditingHabitDraft | null;
  onClose: () => void;
  onSaveHabit: (payload: {
    itemId?: string;
    title: string;
    description: string;
    scheduledDate: string;
    scheduledTime: string;
  }) => Promise<void>;
  onOpenReminders: () => void;
}

export function RoutineAddSheet({
  open,
  defaultDate,
  hasActiveMealPlan,
  editingHabit,
  onClose,
  onSaveHabit,
  onOpenReminders,
}: RoutineAddSheetProps) {
  const [mode, setMode] = useState<"menu" | "habit">(editingHabit ? "habit" : "menu");
  const [title, setTitle] = useState(editingHabit?.title ?? "");
  const [description, setDescription] = useState(editingHabit?.description ?? "");
  const [scheduledDate, setScheduledDate] = useState(editingHabit?.scheduledDate ?? defaultDate);
  const [scheduledTime, setScheduledTime] = useState(editingHabit?.scheduledTime ?? "");
  const [saving, setSaving] = useState(false);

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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSaveHabit({
        ...(editingHabit ? { itemId: editingHabit.id } : {}),
        title: title.trim(),
        description: description.trim(),
        scheduledDate,
        scheduledTime: scheduledTime.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[88dvh] w-full max-w-[440px] overflow-y-auto rounded-[22px] border border-[#2D302D] bg-[#141615] p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <h2 id="add-sheet-title" className="text-base font-bold text-[#F5F5F5]">
            {editingHabit
              ? "Editar atividade"
              : mode === "habit"
                ? "Nova atividade personalizada"
                : "Adicionar à rotina"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === "menu" ? (
          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => setMode("habit")}
              className="flex w-full items-center justify-between gap-3 rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5 text-left transition-colors hover:bg-[#222422]"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#CBEA77]/15 text-[#CBEA77]">
                  <Plus className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-[#F5F5F5]">
                    Atividade personalizada
                  </span>
                  <span className="block text-xs text-[#A1A1AA]">
                    Hábito, alongamento ou meta pessoal
                  </span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-[#A1A1AA]" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenReminders();
              }}
              className="flex w-full items-center justify-between gap-3 rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5 text-left transition-colors hover:bg-[#222422]"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#CBEA77]/15 text-[#CBEA77]">
                  <Bell className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-[#F5F5F5]">
                    Configurar lembretes
                  </span>
                  <span className="block text-xs text-[#A1A1AA]">
                    Água, refeições, sono, treino e check-in
                  </span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-[#A1A1AA]" />
            </button>

            <Link
              href="/app/corrida"
              onClick={onClose}
              className="flex w-full items-center justify-between gap-3 rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5 transition-colors hover:bg-[#222422]"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#222422] text-[#F5F5F5]">
                  <Footprints className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-[#F5F5F5]">
                    Corrida / caminhada
                  </span>
                  <span className="block text-xs text-[#A1A1AA]">
                    Registrar via cronômetro ou manual
                  </span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-[#A1A1AA]" />
            </Link>

            <Link
              href="/app/alimentacao"
              onClick={onClose}
              className="flex w-full items-center justify-between gap-3 rounded-[16px] border border-[#2D302D] bg-[#181A19] p-3.5 transition-colors hover:bg-[#222422]"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#222422] text-[#F5F5F5]">
                  <Apple className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-[#F5F5F5]">
                    Nutrição / Plano alimentar
                  </span>
                  <span className="block text-xs text-[#A1A1AA]">
                    {hasActiveMealPlan
                      ? "Suas refeições já são sincronizadas automaticamente."
                      : "Consulte ou vincule um plano nutricional."}
                  </span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-[#A1A1AA]" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div className="space-y-1">
              <label htmlFor="habit-title" className="text-xs text-[#F5F5F5]">
                Nome da atividade
              </label>
              <Input
                id="habit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Alongamento 10 min ou Mobilidade"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="habit-date" className="text-xs text-[#F5F5F5]">
                  Data
                </label>
                <Input
                  id="habit-date"
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="habit-time" className="text-xs text-[#F5F5F5]">
                  Horário (opcional)
                </label>
                <Input
                  id="habit-time"
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="habit-desc" className="text-xs text-[#F5F5F5]">
                Observação (opcional)
              </label>
              <Input
                id="habit-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detalhes curtos"
              />
            </div>

            <div className="flex gap-2 pt-1">
              {!editingHabit && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setMode("menu")}
                >
                  Voltar
                </Button>
              )}
              <Button type="submit" fullWidth loading={saving}>
                {editingHabit ? "Salvar alterações" : "Adicionar à rotina"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
