"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Heart, Moon, Utensils, Zap } from "lucide-react";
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
  ScaleSelector,
  SectionTitle,
  TextArea,
  addDays,
  fmtDateBr,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import {
  CORE_SCALES,
  OPTIONAL_SCALES,
  SCALE_LABELS,
  SYMPTOM_CATALOG,
  type ScaleKey,
  type SymptomCode,
} from "@/modules/saude/contracts";
import type { CheckInDTO } from "@/modules/saude/service";

const ICONS: Partial<Record<ScaleKey, React.ReactNode>> = {
  appetite: <Utensils className="h-6 w-6" />,
  energy: <Zap className="h-6 w-6" />,
  sleep: <Moon className="h-6 w-6" />,
  wellbeing: <Heart className="h-6 w-6" />,
};

type Scales = Record<ScaleKey, number | null>;
const EMPTY: Scales = {
  appetite: null,
  energy: null,
  sleep: null,
  wellbeing: null,
  satiety: null,
  trainingReadiness: null,
  mealQuality: null,
  bowel: null,
};

export default function CheckinPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}

function Content() {
  const search = useSearchParams();
  const today = todayLocal();
  const [date, setDate] = useState(today);
  const { data, error, loading, reload } = useResource<{ item: CheckInDTO | null }>(`checkin?date=${date}`);
  const [flash, setFlash] = useState<string | null>(null);

  return (
    <SaudeShell title="Check-in diário" subtitle="Como você está hoje?" active="inicio">
      <Card className="flex items-center justify-between gap-2 p-2">
        <button
          type="button"
          onClick={() => {
            setFlash(null);
            setDate((d) => addDays(d, -1));
          }}
          aria-label="Dia anterior"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full"
        >
          <ChevronLeft className="h-6 w-6 text-[#F3F5F1]" aria-hidden="true" />
        </button>
        <span className="flex items-center gap-2 text-[17px] font-bold text-[#F3F5F1]">
          <CalendarDays className="h-5 w-5 text-[#CDEF7F]" aria-hidden="true" />
          {date === today ? `Hoje, ${fmtDateBr(date)}` : fmtDateBr(date, { weekday: "short", day: "2-digit", month: "short" })}
        </span>
        <button
          type="button"
          onClick={() => {
            setFlash(null);
            setDate((d) => (d < today ? addDays(d, 1) : d));
          }}
          disabled={date >= today}
          aria-label="Próximo dia"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-30"
        >
          <ChevronRight className="h-6 w-6 text-[#F3F5F1]" aria-hidden="true" />
        </button>
      </Card>

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <CheckinForm
          key={`${date}-${data?.item?.updatedAt ?? "novo"}`}
          date={date}
          existing={data?.item ?? null}
          presetWellbeing={date === today ? Number(search.get("bemestar")) || null : null}
          onSaved={(text) => {
            setFlash(text);
            void reload();
          }}
        />
      )}
      {flash && <Notice tone="success">{flash}</Notice>}
    </SaudeShell>
  );
}

function CheckinForm({
  date,
  existing,
  presetWellbeing,
  onSaved,
}: {
  date: string;
  existing: CheckInDTO | null;
  presetWellbeing: number | null;
  onSaved: (message: string) => void;
}) {
  const [scales, setScales] = useState<Scales>(() =>
    existing
      ? {
          appetite: existing.appetite,
          energy: existing.energy,
          sleep: existing.sleep,
          wellbeing: existing.wellbeing,
          satiety: existing.satiety,
          trainingReadiness: existing.trainingReadiness,
          mealQuality: existing.mealQuality,
          bowel: existing.bowel,
        }
      : { ...EMPTY, wellbeing: presetWellbeing && presetWellbeing >= 1 && presetWellbeing <= 5 ? presetWellbeing : null },
  );
  const [symptoms, setSymptoms] = useState<SymptomCode[]>((existing?.symptoms as SymptomCode[]) ?? []);
  const [none, setNone] = useState(existing?.noSymptoms ?? false);
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [moreOpen, setMoreOpen] = useState(OPTIONAL_SCALES.some((k) => existing?.[k] != null));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error"; text: string } | null>(null);

  function toggleSymptom(code: SymptomCode) {
    setNone(false);
    setSymptoms((s) => (s.includes(code) ? s.filter((x) => x !== code) : [...s, code]));
  }

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      await api("checkin", {
        method: "POST",
        json: { localDate: date, ...scales, noSymptoms: none, symptoms: none ? [] : symptoms, notes: notes.trim() || null },
      });
      onSaved(existing ? "Check-in corrigido." : "Check-in salvo.");
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Não foi possível salvar." });
    } finally {
      setSaving(false);
    }
  }

  const setScale = (k: ScaleKey) => (v: number | null) => setScales((s) => ({ ...s, [k]: v }));

  return (
    <>
      {existing && <Notice>Este dia já tem check-in. Ao salvar, a versão anterior fica no histórico.</Notice>}
      <SectionTitle>Seu dia</SectionTitle>
      <div className="space-y-3">
        {CORE_SCALES.map((k) => (
          <ScaleSelector
            key={k}
            title={SCALE_LABELS[k].title}
            low={SCALE_LABELS[k].low}
            high={SCALE_LABELS[k].high}
            value={scales[k]}
            onChange={setScale(k)}
            icon={ICONS[k]}
          />
        ))}
      </div>

      <button
        type="button"
        aria-expanded={moreOpen}
        onClick={() => setMoreOpen((o) => !o)}
        className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-[#2C322E] bg-[#191D1B] px-4 text-[15px] font-semibold text-[#F3F5F1]"
      >
        Mais indicadores (opcional)
        <ChevronRight className={`h-5 w-5 text-[#A7ADA7] transition-transform ${moreOpen ? "rotate-90" : ""}`} aria-hidden="true" />
      </button>
      {moreOpen && (
        <div className="space-y-3">
          {OPTIONAL_SCALES.map((k) => (
            <ScaleSelector
              key={k}
              title={SCALE_LABELS[k].title}
              low={SCALE_LABELS[k].low}
              high={SCALE_LABELS[k].high}
              value={scales[k]}
              onChange={setScale(k)}
            />
          ))}
        </div>
      )}

      <SectionTitle>Sintomas</SectionTitle>
      <Card className="space-y-3">
        <h3 className="text-[17px] font-bold text-[#F3F5F1]">O que você sentiu?</h3>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(SYMPTOM_CATALOG) as SymptomCode[]).map((code) => (
            <Chip key={code} selected={symptoms.includes(code)} onClick={() => toggleSymptom(code)}>
              {SYMPTOM_CATALOG[code]}
            </Chip>
          ))}
          <Chip
            selected={none}
            onClick={() => {
              setNone((n) => !n);
              setSymptoms([]);
            }}
          >
            Nenhum
          </Chip>
        </div>
        <p className="text-[12px] text-[#A7ADA7]">
          Para registrar intensidade e duração, use o Diário de sintomas.
        </p>
      </Card>

      <Card>
        <TextArea label="Observações" optional value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Como você se sentiu hoje?" />
      </Card>

      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>
        Salvar check-in
      </PrimaryButton>
      <DisclaimerFooter>Registro pessoal. Não gera pontuação clínica nem diagnóstico.</DisclaimerFooter>
    </>
  );
}
