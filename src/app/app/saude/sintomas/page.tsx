"use client";

import { useState } from "react";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import {
  api,
  Card,
  DisclaimerFooter,
  ErrorState,
  MascotCard,
  Notice,
  PrimaryButton,
  SaudeShell,
  Segmented,
  SectionTitle,
  Skeleton,
  TextArea,
  TextInput,
  Toggle,
  addDays,
  fmtDateBr,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import {
  INTENSITY_LABEL,
  SAFETY_NOTICE,
  SYMPTOM_CATALOG,
  type Intensity,
  type SymptomCode,
} from "@/modules/saude/contracts";
import type { SymptomDTO } from "@/modules/saude/service";

type Code = SymptomCode | "NONE";

export default function SintomasPage() {
  const today = todayLocal();
  const [date, setDate] = useState(today);
  const strip = [-4, -3, -2, -1, 0].map((d) => addDays(date > today ? today : date, d)).filter((d) => d <= today);
  const list = useResource<{ items: SymptomDTO[]; showSafetyNotice: boolean }>(`sintomas?from=${date}&to=${date}`);

  return (
    <SaudeShell title="Diário de sintomas" subtitle="Registre como você se sentiu" active="inicio">
      <MascotCard variant="female" title="Como você está hoje?" text="Seus relatos ficam no seu histórico." />

      <Card className="flex items-center justify-between gap-2 p-2">
        <button
          type="button"
          onClick={() => setDate((d) => addDays(d, -5))}
          aria-label="Dias anteriores"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full"
        >
          <ChevronLeft className="h-6 w-6 text-[#F3F5F1]" aria-hidden="true" />
        </button>
        <span className="flex items-center gap-2 text-[17px] font-bold first-letter:uppercase text-[#F3F5F1]">
          <CalendarDays className="h-5 w-5 text-[#CDEF7F]" aria-hidden="true" />
          {new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
            new Date(`${date}T12:00:00Z`),
          )}
        </span>
        <button
          type="button"
          onClick={() => setDate((d) => (addDays(d, 5) <= today ? addDays(d, 5) : today))}
          disabled={date >= today}
          aria-label="Próximos dias"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-30"
        >
          <ChevronRight className="h-6 w-6 text-[#CDEF7F]" aria-hidden="true" />
        </button>
      </Card>

      <div role="tablist" aria-label="Dia" className="grid grid-cols-5 gap-2">
        {strip.map((d) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={d === date}
            onClick={() => setDate(d)}
            className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border ${
              d === date ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]" : "border-[#2C322E] bg-[#191D1B] text-[#F3F5F1]"
            }`}
          >
            <span className="text-[13px] first-letter:uppercase">{fmtDateBr(d, { weekday: "short" })}</span>
            <span className="text-[22px] font-bold leading-none">{Number(d.slice(8, 10))}</span>
          </button>
        ))}
      </div>

      <ReportForm key={date} date={date} onSaved={list.reload} />

      <SectionTitle>Relatos do dia</SectionTitle>
      {list.loading && !list.data ? (
        <Skeleton className="h-20" />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.data && list.data.items.length === 0 ? (
        <Notice>Nenhum relato neste dia. Sem registro não significa ausência de sintomas.</Notice>
      ) : (
        <>
          {list.data?.showSafetyNotice && (
            <div role="alert" className="flex gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-amber-100">
              <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-bold">{SAFETY_NOTICE.title}</p>
                <p className="text-[14px] leading-snug">{SAFETY_NOTICE.body}</p>
              </div>
            </div>
          )}
          <ul className="space-y-2">
            {list.data?.items.map((s) => (
              <SymptomItem key={s.id} item={s} onRemoved={list.reload} />
            ))}
          </ul>
        </>
      )}
      <DisclaimerFooter>
        Registro do que você percebeu. O app não indica causa dos sintomas nem sugere mudar o tratamento.
      </DisclaimerFooter>
    </SaudeShell>
  );
}

function SymptomItem({ item, onRemoved }: { item: SymptomDTO; onRemoved: () => void }) {
  const [busy, setBusy] = useState(false);
  const label =
    item.symptomCode === "NONE"
      ? "Nenhum sintoma"
      : item.symptomCode === "OTHER" && item.customLabel
        ? item.customLabel
        : SYMPTOM_CATALOG[item.symptomCode as SymptomCode] ?? item.symptomCode;
  async function remove() {
    if (!window.confirm("Excluir este relato? A exclusão fica no histórico de alterações.")) return;
    setBusy(true);
    try {
      await api(`sintomas?id=${item.id}`, { method: "DELETE" });
      onRemoved();
    } finally {
      setBusy(false);
    }
  }
  const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(item.occurredAt));
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
      <div className="min-w-0 flex-1">
        <p className="break-words text-[16px] font-bold text-[#F3F5F1]">{label}</p>
        <p className="text-[13px] text-[#A7ADA7]">
          {[
            time,
            item.symptomCode !== "NONE" ? INTENSITY_LABEL[item.intensity as Intensity] : null,
            item.durationMinutes ? `${item.durationMinutes} min` : null,
            item.impactActivities ? "afetou atividades" : null,
            item.impactEating ? "afetou alimentação" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {item.notes && <p className="mt-1 break-words text-[13px] text-[#A7ADA7]">{item.notes}</p>}
      </div>
      <button
        type="button"
        onClick={remove}
        disabled={busy}
        aria-label={`Excluir relato de ${label}`}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#A7ADA7]"
      >
        <Trash2 className="h-5 w-5" aria-hidden="true" />
      </button>
    </li>
  );
}

function ReportForm({ date, onSaved }: { date: string; onSaved: () => void }) {
  const [selected, setSelected] = useState<Code[]>([]);
  const [intensity, setIntensity] = useState<Intensity>("MILD");
  const [perSymptom, setPerSymptom] = useState<Partial<Record<SymptomCode, Intensity>>>({});
  const [detailed, setDetailed] = useState(false);
  const [other, setOther] = useState("");
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState("");
  const [impactActivities, setImpactActivities] = useState(false);
  const [impactEating, setImpactEating] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  function toggle(code: Code) {
    setSelected((s) => {
      if (code === "NONE") return s.includes("NONE") ? [] : ["NONE"];
      const base = s.filter((x) => x !== "NONE");
      return base.includes(code) ? base.filter((x) => x !== code) : [...base, code];
    });
  }

  async function save() {
    if (selected.length === 0) {
      setMsg({ tone: "error", text: "Selecione ao menos um sintoma ou “Nenhum”." });
      return;
    }
    if (selected.includes("OTHER") && !other.trim()) {
      setMsg({ tone: "error", text: "Descreva o sintoma em “Outro”." });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      await api("sintomas", {
        method: "POST",
        json: {
          items: selected.map((code) => ({
            symptomCode: code,
            customLabel: code === "OTHER" ? other.trim() : null,
            intensity: code === "NONE" ? "MILD" : (detailed && perSymptom[code as SymptomCode]) || intensity,
            localDate: date,
            localTime: time || null,
            durationMinutes: duration ? Number(duration) : null,
            impactActivities: code === "NONE" ? false : impactActivities,
            impactEating: code === "NONE" ? false : impactEating,
            notes: notes.trim() || null,
          })),
        },
      });
      setSelected([]);
      setNotes("");
      setOther("");
      setDuration("");
      setMsg({ tone: "success", text: "Relato salvo." });
      onSaved();
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Não foi possível salvar." });
    } finally {
      setSaving(false);
    }
  }

  const hasSymptoms = selected.some((c) => c !== "NONE");
  const codes: Code[] = [...(Object.keys(SYMPTOM_CATALOG) as SymptomCode[]).filter((c) => c !== "OTHER"), "NONE", "OTHER"];

  return (
    <>
      <SectionTitle>Sintomas percebidos</SectionTitle>
      <Card>
        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
          {codes.map((code) => {
            const on = selected.includes(code);
            const label = code === "NONE" ? "Nenhum" : SYMPTOM_CATALOG[code];
            return (
              <button
                key={code}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(code)}
                className={`flex min-h-[52px] items-center gap-3 rounded-xl border px-3 text-left text-[15px] font-semibold ${
                  on ? "border-[#CDEF7F] bg-[#CDEF7F]/10 text-[#F3F5F1]" : "border-[#2C322E] bg-[#101211] text-[#F3F5F1]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                    on ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]" : "border-[#4A514C]"
                  }`}
                >
                  {on ? "✓" : ""}
                </span>
                <span className="break-words">{label}</span>
              </button>
            );
          })}
        </div>
        {selected.includes("OTHER") && (
          <div className="mt-3">
            <TextInput label="Qual sintoma?" value={other} onChange={(e) => setOther(e.target.value)} maxLength={80} />
          </div>
        )}
      </Card>

      {hasSymptoms && (
        <>
          <SectionTitle>Intensidade percebida</SectionTitle>
          <Segmented
            label="Intensidade"
            value={intensity}
            onChange={setIntensity}
            options={(Object.keys(INTENSITY_LABEL) as Intensity[]).map((k) => ({ value: k, label: INTENSITY_LABEL[k] }))}
          />
          {selected.filter((c) => c !== "NONE").length > 1 && (
            <Card className="space-y-2">
              <Toggle checked={detailed} onChange={setDetailed} label="Intensidade por sintoma" />
              {detailed &&
                selected
                  .filter((c): c is SymptomCode => c !== "NONE")
                  .map((c) => (
                    <div key={c} className="space-y-1">
                      <p className="text-[14px] font-semibold text-[#A7ADA7]">{c === "OTHER" ? other || "Outro" : SYMPTOM_CATALOG[c]}</p>
                      <Segmented
                        label={`Intensidade de ${SYMPTOM_CATALOG[c]}`}
                        value={perSymptom[c] ?? intensity}
                        onChange={(v) => setPerSymptom((p) => ({ ...p, [c]: v }))}
                        options={(Object.keys(INTENSITY_LABEL) as Intensity[]).map((k) => ({ value: k, label: INTENSITY_LABEL[k] }))}
                      />
                    </div>
                  ))}
            </Card>
          )}
          <Card className="space-y-3">
            <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              <TextInput label="Horário (opcional)" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              <TextInput
                label="Duração aprox. (min)"
                inputMode="numeric"
                value={duration}
                onChange={(e) => setDuration(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <Toggle checked={impactActivities} onChange={setImpactActivities} label="Afetou atividades do dia" />
            <Toggle checked={impactEating} onChange={setImpactEating} label="Afetou a alimentação" />
          </Card>
        </>
      )}

      <SectionTitle>Observações</SectionTitle>
      <TextArea label="Observação" optional value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Descreva o que sentiu, se desejar." />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>
        Salvar relato
      </PrimaryButton>
    </>
  );
}
