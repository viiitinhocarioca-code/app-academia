"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Plane, Trash2 } from "lucide-react";
import {
  api,
  Card,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  MascotCard,
  Notice,
  PrimaryButton,
  SaudeShell,
  SectionTitle,
  SelectInput,
  TextArea,
  TextInput,
  fmtDateBr,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import { DOCUMENT_CATEGORIES, TRAVEL_CATEGORIES, type DocumentCategory, type TravelCategory } from "@/modules/saude/contracts";

interface Plan {
  id: string;
  startDate: string;
  endDate: string;
  destination: string | null;
  destinationTimezone: string | null;
  notes: string | null;
  items: Array<{ id: string; category: string; label: string; done: boolean }>;
}
interface Info {
  homeTimezone: string;
  destinationTimezone: string | null;
  schedule: Array<{ treatmentId: string; medicationName: string; presentation: string | null; dates: Array<{ date: string; time: string }> }>;
  appointments: Array<{ id: string; title: string; localDate: string; localTime: string | null }>;
  documents: Record<string, number>;
}

export default function ViagemPage() {
  const plans = useResource<{ items: Plan[] }>("viagens");
  const [creating, setCreating] = useState(false);
  const plan = plans.data?.items[0] ?? null;

  return (
    <SaudeShell title="Modo viagem" subtitle="Planejamento pessoal" back="/app/saude/equipe" active="perfil">
      <MascotCard title="Boa viagem!" text="Organize receita, medicamentos e documentos antes de sair." />
      {plans.loading && !plans.data ? (
        <LoadingState />
      ) : plans.error ? (
        <ErrorState error={plans.error} onRetry={plans.reload} />
      ) : creating || !plan ? (
        <NewPlan onDone={() => { setCreating(false); void plans.reload(); }} onCancel={plan ? () => setCreating(false) : undefined} />
      ) : (
        <>
          <PlanView plan={plan} onChanged={plans.reload} />
          <button type="button" onClick={() => setCreating(true)} className="min-h-[48px] w-full rounded-full border border-[#2C322E] text-[15px] font-semibold text-[#F3F5F1]">
            Planejar outra viagem
          </button>
        </>
      )}
      <DisclaimerFooter>
        Os horários prescritos não mudam com o fuso do destino. Combine qualquer ajuste com seu profissional.
      </DisclaimerFooter>
    </SaudeShell>
  );
}

function PlanView({ plan, onChanged }: { plan: Plan; onChanged: () => void }) {
  const info = useResource<Info>(`viagem-info?id=${plan.id}`);
  const [label, setLabel] = useState("");
  const [cat, setCat] = useState<TravelCategory>("OTHER");

  async function op(body: object) {
    await api("viagem-checklist", { method: "POST", json: { planId: plan.id, op: body } });
    onChanged();
  }
  async function remove() {
    if (!window.confirm("Excluir esta viagem?")) return;
    await api(`viagens?id=${plan.id}`, { method: "DELETE" });
    onChanged();
  }
  const done = plan.items.filter((i) => i.done).length;

  return (
    <>
      <Card className="space-y-1">
        <p className="flex items-center gap-2 text-[18px] font-bold text-[#F3F5F1]">
          <Plane className="h-5 w-5 text-[#CDEF7F]" aria-hidden="true" />
          {plan.destination ?? "Viagem"}
        </p>
        <p className="text-[14px] text-[#A7ADA7]">
          {fmtDateBr(plan.startDate, { day: "2-digit", month: "short", year: "numeric" })} a {fmtDateBr(plan.endDate, { day: "2-digit", month: "short", year: "numeric" })}
          {plan.destinationTimezone ? ` · fuso ${plan.destinationTimezone}` : ""}
        </p>
        {plan.notes && <p className="text-[13px] text-[#A7ADA7]">{plan.notes}</p>}
        <button type="button" onClick={remove} className="min-h-[40px] text-[13px] font-semibold text-red-300">Excluir viagem</button>
      </Card>

      <SectionTitle aside={<span className="text-[13px] text-[#A7ADA7]">{done}/{plan.items.length}</span>}>Checklist</SectionTitle>
      <ul className="space-y-2">
        {plan.items.map((i) => (
          <li key={i.id} className="flex items-center gap-2 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-2 pl-3">
            <button
              type="button"
              role="checkbox"
              aria-checked={i.done}
              onClick={() => op({ type: "toggle", itemId: i.id, done: !i.done })}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${i.done ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]" : "border-[#4A514C] text-transparent"}`}
            >
              <Check className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="min-w-0 flex-1">
              <span className={`block break-words text-[15px] ${i.done ? "text-[#A7ADA7] line-through" : "text-[#F3F5F1]"}`}>{i.label}</span>
              <span className="text-[12px] text-[#A7ADA7]">{TRAVEL_CATEGORIES[i.category as TravelCategory] ?? i.category}</span>
            </span>
            <button type="button" onClick={() => op({ type: "remove", itemId: i.id })} aria-label={`Remover ${i.label}`} className="inline-flex h-11 w-11 items-center justify-center text-[#A7ADA7]">
              <Trash2 className="h-5 w-5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <Card className="space-y-2">
        <TextInput label="Novo item" value={label} onChange={(e) => setLabel(e.target.value)} />
        <SelectInput label="Categoria" value={cat} onChange={(v) => setCat(v as TravelCategory)} options={Object.entries(TRAVEL_CATEGORIES).map(([value, l]) => ({ value, label: l }))} />
        <button
          type="button"
          onClick={async () => { if (label.trim()) { await op({ type: "add", category: cat, label }); setLabel(""); } }}
          className="min-h-[44px] w-full rounded-full border border-[#CDEF7F] text-[14px] font-semibold text-[#CDEF7F]"
        >
          Adicionar item
        </button>
      </Card>

      <SectionTitle>Durante a viagem</SectionTitle>
      {info.loading && !info.data ? (
        <LoadingState />
      ) : info.error ? (
        <ErrorState error={info.error} onRetry={info.reload} />
      ) : info.data ? (
        <>
          <Card className="space-y-2">
            <p className="text-[15px] font-bold text-[#F3F5F1]">Agenda prescrita</p>
            {info.data.schedule.length === 0 ? (
              <p className="text-[13px] text-[#A7ADA7]">Nenhum tratamento ativo.</p>
            ) : (
              info.data.schedule.map((s) => (
                <div key={s.treatmentId} className="text-[14px] text-[#A7ADA7]">
                  <p className="font-semibold text-[#F3F5F1]">{s.medicationName}</p>
                  <p>
                    {s.dates.length === 0
                      ? "Sem data prescrita no período."
                      : s.dates.map((d) => `${fmtDateBr(d.date)} ${d.time}`).join(" · ")}
                  </p>
                  <p className="text-[12px]">
                    Horários no fuso de casa ({info.data!.homeTimezone}). Armazenamento: siga a bula da apresentação {s.presentation ?? "cadastrada"} e a orientação do farmacêutico.
                  </p>
                </div>
              ))
            )}
          </Card>
          <Card className="space-y-1">
            <p className="text-[15px] font-bold text-[#F3F5F1]">Consultas no período</p>
            {info.data.appointments.length === 0 ? (
              <p className="text-[13px] text-[#A7ADA7]">Nenhuma.</p>
            ) : (
              info.data.appointments.map((a) => (
                <p key={a.id} className="text-[14px] text-[#A7ADA7]">
                  {fmtDateBr(a.localDate)} {a.localTime ?? ""} · {a.title}
                </p>
              ))
            )}
          </Card>
          <Card className="space-y-1">
            <p className="text-[15px] font-bold text-[#F3F5F1]">Documentos no cofre</p>
            {Object.keys(info.data.documents).length === 0 ? (
              <p className="text-[13px] text-[#A7ADA7]">Nenhum documento guardado.</p>
            ) : (
              Object.entries(info.data.documents).map(([c, n]) => (
                <p key={c} className="text-[14px] text-[#A7ADA7]">{DOCUMENT_CATEGORIES[c as DocumentCategory] ?? c}: {n}</p>
              ))
            )}
            <Link href="/app/saude/cofre" className="inline-block pt-1 text-[14px] font-semibold text-[#CDEF7F]">Abrir cofre ›</Link>
          </Card>
        </>
      ) : null}
    </>
  );
}

function NewPlan({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const today = todayLocal();
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [destination, setDestination] = useState("");
  const [tz, setTz] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setSaving(true);
    setError(null);
    try {
      await api("viagens", { method: "POST", json: { startDate: start, endDate: end, destination: destination.trim() || null, destinationTimezone: tz.trim() || null, notes: notes.trim() || null } });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Card className="space-y-3">
      <h3 className="text-[17px] font-bold text-[#F3F5F1]">Nova viagem</h3>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <TextInput label="Ida" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        <TextInput label="Volta" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
      </div>
      <TextInput label="Destino (opcional)" value={destination} onChange={(e) => setDestination(e.target.value)} />
      <TextInput label="Fuso do destino (opcional)" value={tz} onChange={(e) => setTz(e.target.value)} placeholder="Ex.: Europe/Lisbon" />
      <TextArea label="Observações" optional value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>Criar planejamento</PrimaryButton>
      {onCancel && <button type="button" onClick={onCancel} className="min-h-[44px] w-full text-[15px] font-semibold text-[#A7ADA7]">Cancelar</button>}
    </Card>
  );
}
