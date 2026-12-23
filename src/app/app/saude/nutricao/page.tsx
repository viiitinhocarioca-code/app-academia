"use client";

import Link from "next/link";
import { useState } from "react";
import { Droplet, Utensils } from "lucide-react";
import {
  api,
  Card,
  Chip,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  Notice,
  PrimaryButton,
  SaudeShell,
  SectionTitle,
  TextArea,
  addDays,
  fmtDateBr,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import { MEAL_DIFFICULTY_REASONS } from "@/modules/saude/contracts";

type Reason = keyof typeof MEAL_DIFFICULTY_REASONS;

interface Nutrition {
  date: string;
  plan: { id: string; name: string; version: number } | null;
  meals: Array<{
    id: string;
    title: string;
    scheduledTime: string | null;
    state: string;
    difficulties: Array<{ id: string; reasons: string[]; notes: string | null }>;
  }>;
  counts: { prescribed: number; registered: number; partial: number; pending: number };
  hydration: { totalMl: number; targetMl: number | null };
  macros: { proteinGrams: number; carbsGrams: number; fatGrams: number } | null;
  otherDifficulties: Array<{ id: string; mealTitle: string; reasons: string[]; notes: string | null }>;
}

const STATE_LABEL: Record<string, { label: string; cls: string }> = {
  COMPLETED: { label: "Registrada", cls: "text-emerald-300" },
  PARTIAL: { label: "Parcial", cls: "text-amber-300" },
  PENDING: { label: "Pendente", cls: "text-[#A7ADA7]" },
  BUILDING: { label: "Em montagem", cls: "text-sky-300" },
  SKIPPED: { label: "Não realizada", cls: "text-[#A7ADA7]" },
};

export default function NutricaoIntegradaPage() {
  const today = todayLocal();
  const [date, setDate] = useState(today);
  const { data, error, loading, reload } = useResource<Nutrition>(`nutricao?date=${date}`);
  const [openMeal, setOpenMeal] = useState<string | null>(null);

  return (
    <SaudeShell title="Nutrição integrada" subtitle="Seu plano alimentar no Minha saúde" active="inicio">
      <Card className="flex items-center justify-between gap-2 p-2">
        <button type="button" onClick={() => setDate((d) => addDays(d, -1))} aria-label="Dia anterior" className="min-h-[44px] px-4 text-[#F3F5F1]">
          ‹
        </button>
        <span className="text-[16px] font-bold text-[#F3F5F1]">{date === today ? `Hoje, ${fmtDateBr(date)}` : fmtDateBr(date, { weekday: "short", day: "2-digit", month: "short" })}</span>
        <button
          type="button"
          onClick={() => setDate((d) => (d < today ? addDays(d, 1) : d))}
          disabled={date >= today}
          aria-label="Próximo dia"
          className="min-h-[44px] px-4 text-[#F3F5F1] disabled:opacity-30"
        >
          ›
        </button>
      </Card>

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <>
          {!data.plan ? (
            <Notice>
              Você não tem plano alimentar publicado. Quando seu nutricionista publicar, ele aparece aqui.{" "}
              <Link href="/app/alimentacao" className="font-semibold text-[#CDEF7F]">
                Abrir Nutrição
              </Link>
            </Notice>
          ) : (
            <Card className="space-y-2">
              <p className="text-[12px] font-bold uppercase tracking-wide text-[#CDEF7F]">Plano ativo · v{data.plan.version}</p>
              <p className="break-words text-[20px] font-bold text-[#F3F5F1]">{data.plan.name}</p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <Count label="Registradas" value={data.counts.registered} />
                <Count label="Parciais" value={data.counts.partial} />
                <Count label="Pendentes" value={data.counts.pending} />
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
            <Link href="/app/hidratacao" className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
              <span className="flex items-center gap-2 text-[14px] text-[#A7ADA7]">
                <Droplet className="h-5 w-5 text-[#CDEF7F]" aria-hidden="true" /> Água
              </span>
              <span className="mt-1 block text-[18px] font-bold text-[#F3F5F1]">
                {data.hydration.totalMl} mL{data.hydration.targetMl ? ` / ${data.hydration.targetMl} mL` : ""}
              </span>
            </Link>
            <div className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
              <span className="flex items-center gap-2 text-[14px] text-[#A7ADA7]">
                <Utensils className="h-5 w-5 text-[#CDEF7F]" aria-hidden="true" /> Macronutrientes
              </span>
              <span className="mt-1 block text-[14px] text-[#F3F5F1]">
                {data.macros
                  ? `P ${data.macros.proteinGrams} g · C ${data.macros.carbsGrams} g · G ${data.macros.fatGrams} g`
                  : "Não exibidos ou sem registro"}
              </span>
            </div>
          </div>

          {data.meals.length > 0 && (
            <>
              <SectionTitle>Refeições do plano</SectionTitle>
              <ul className="space-y-2">
                {data.meals.map((m) => {
                  const st = STATE_LABEL[m.state] ?? { label: m.state, cls: "text-[#A7ADA7]" };
                  return (
                    <li key={m.id} className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-words text-[16px] font-bold text-[#F3F5F1]">{m.title}</p>
                          <p className="text-[13px] text-[#A7ADA7]">
                            {m.scheduledTime ? `${m.scheduledTime} · ` : ""}
                            <span className={st.cls}>{st.label}</span>
                          </p>
                        </div>
                        <Link href="/app/alimentacao" className="shrink-0 text-[14px] font-semibold text-[#CDEF7F]">
                          Registrar
                        </Link>
                      </div>
                      {m.difficulties.map((d) => (
                        <p key={d.id} className="mt-2 text-[13px] text-amber-200">
                          Dificuldade: {d.reasons.map((r) => MEAL_DIFFICULTY_REASONS[r as Reason] ?? r).join(", ")}
                          {d.notes ? ` · ${d.notes}` : ""}
                        </p>
                      ))}
                      {openMeal === m.id ? (
                        <DifficultyForm
                          date={date}
                          mealId={m.id}
                          mealTitle={m.title}
                          onDone={() => {
                            setOpenMeal(null);
                            void reload();
                          }}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setOpenMeal(m.id)}
                          className="mt-2 min-h-[40px] text-[14px] font-semibold text-[#A7ADA7]"
                        >
                          Informar dificuldade nesta refeição
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <p className="text-[12px] text-[#A7ADA7]">
            Refeições, substituições e “Monte seu prato” continuam no módulo Nutrição. Este resumo não altera o plano prescrito.
          </p>
        </>
      ) : null}
      <DisclaimerFooter>Seu nutricionista poderá ver as dificuldades somente se você autorizar em Minha equipe.</DisclaimerFooter>
    </SaudeShell>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-[#101211] p-2">
      <p className="text-[20px] font-bold text-[#F3F5F1]">{value}</p>
      <p className="text-[12px] text-[#A7ADA7]">{label}</p>
    </div>
  );
}

function DifficultyForm({ date, mealId, mealTitle, onDone }: { date: string; mealId: string; mealTitle: string; onDone: () => void }) {
  const [reasons, setReasons] = useState<Reason[]>([]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    if (reasons.length === 0) return setError("Selecione ao menos um motivo.");
    setSaving(true);
    setError(null);
    try {
      await api("dificuldade-refeicao", {
        method: "POST",
        json: { localDate: date, mealPlanMealId: mealId, mealTitle, reasons, notes: notes.trim() || null },
      });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="mt-3 space-y-3 border-t border-[#2C322E] pt-3">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(MEAL_DIFFICULTY_REASONS) as Reason[]).map((r) => (
          <Chip key={r} selected={reasons.includes(r)} onClick={() => setReasons((s) => (s.includes(r) ? s.filter((x) => x !== r) : [...s, r]))}>
            {MEAL_DIFFICULTY_REASONS[r]}
          </Chip>
        ))}
      </div>
      <TextArea label="Observação" optional value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>
        Salvar dificuldade
      </PrimaryButton>
    </div>
  );
}
