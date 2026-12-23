"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Activity, Bell, CalendarPlus, ChevronLeft, ChevronRight, Pill, Stethoscope } from "lucide-react";
import {
  api,
  Card,
  DisclaimerFooter,
  ErrorState,
  Notice,
  PrimaryButton,
  SaudeShell,
  Segmented,
  SectionTitle,
  SelectInput,
  Skeleton,
  TextArea,
  TextInput,
  addDays,
  fmtDateBr,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import { APPOINTMENT_KIND_LABEL, APPOINTMENT_KINDS, type AppointmentKind } from "@/modules/saude/contracts";
import type { AppointmentDTO, CalendarEvent } from "@/modules/saude/service";

const WEEK = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const STATE_META: Record<CalendarEvent["state"], { label: string; dot: string; text: string }> = {
  REGISTERED: { label: "Registrada", dot: "bg-emerald-400", text: "text-emerald-300" },
  SCHEDULED: { label: "Agendada", dot: "bg-amber-300", text: "text-amber-300" },
  UNCONFIRMED: { label: "Sem confirmação", dot: "bg-orange-400", text: "text-orange-300" },
  COMMITMENT: { label: "Compromisso", dot: "bg-sky-400", text: "text-sky-300" },
  DONE: { label: "Realizado", dot: "bg-sky-400", text: "text-sky-300" },
  CANCELED: { label: "Cancelado", dot: "bg-[#6F7670]", text: "text-[#A7ADA7]" },
};

function monthRange(anchor: string) {
  const y = Number(anchor.slice(0, 4));
  const m = Number(anchor.slice(5, 7));
  const first = `${anchor.slice(0, 7)}-01`;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { first, last };
}

function weekRange(anchor: string) {
  const dow = new Date(`${anchor}T12:00:00Z`).getUTCDay();
  const first = addDays(anchor, -dow);
  return { first, last: addDays(first, 6) };
}

export default function CalendarioPage() {
  const today = todayLocal();
  const [mode, setMode] = useState<"week" | "month">("month");
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState(today);
  const [showForm, setShowForm] = useState(false);

  const { first, last } = mode === "month" ? monthRange(anchor) : weekRange(anchor);
  const cal = useResource<{ today: string; events: CalendarEvent[] }>(`calendario?from=${first}&to=${last}`);
  const upcoming = useResource<{ items: AppointmentDTO[] }>(`compromissos?from=${today}&to=${addDays(today, 365)}`);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of cal.data?.events ?? []) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [cal.data]);

  const cells: Array<string | null> = useMemo(() => {
    const dow = new Date(`${first}T12:00:00Z`).getUTCDay();
    const out: Array<string | null> = Array.from({ length: mode === "month" ? dow : 0 }, () => null);
    for (let d = first; d <= last; d = addDays(d, 1)) out.push(d);
    return out;
  }, [first, last, mode]);

  const dayEvents = byDate.get(selected) ?? [];
  const nextAppointment = upcoming.data?.items.find((a) => a.status === "SCHEDULED") ?? null;
  const title =
    mode === "month"
      ? new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
          new Date(`${first}T12:00:00Z`),
        )
      : `${fmtDateBr(first)} – ${fmtDateBr(last)}`;

  function shift(delta: number) {
    const next =
      mode === "month"
        ? (() => {
            const y = Number(anchor.slice(0, 4));
            const m = Number(anchor.slice(5, 7)) - 1 + delta;
            return new Date(Date.UTC(y, m, 1, 12)).toISOString().slice(0, 10);
          })()
        : addDays(anchor, 7 * delta);
    setAnchor(next);
  }

  return (
    <SaudeShell title="Calendário" subtitle="do tratamento" active="calendario">
      <Segmented
        label="Visualização"
        value={mode}
        onChange={setMode}
        options={[
          { value: "week", label: "Semanal" },
          { value: "month", label: "Mensal" },
        ]}
      />

      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label="Período anterior"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#2C322E]"
          >
            <ChevronLeft className="h-5 w-5 text-[#F3F5F1]" aria-hidden="true" />
          </button>
          <h2 className="text-center text-[18px] font-bold first-letter:uppercase text-[#F3F5F1]">{title}</h2>
          <button
            type="button"
            onClick={() => shift(1)}
            aria-label="Próximo período"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#2C322E]"
          >
            <ChevronRight className="h-5 w-5 text-[#F3F5F1]" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[12px] font-semibold text-[#A7ADA7]" aria-hidden="true">
          {WEEK.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        {cal.loading && !cal.data ? (
          <Skeleton className="h-56" />
        ) : cal.error ? (
          <ErrorState error={cal.error} onRetry={cal.reload} />
        ) : (
          <div role="grid" aria-label="Dias" className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <span key={`pad-${i}`} />;
              const evs = byDate.get(d) ?? [];
              const isSel = d === selected;
              const isToday = d === today;
              const states = Array.from(new Set(evs.map((e) => e.state))).slice(0, 3);
              return (
                <button
                  key={d}
                  type="button"
                  role="gridcell"
                  aria-selected={isSel}
                  aria-label={`${fmtDateBr(d, { day: "numeric", month: "long" })}${evs.length ? `, ${evs.length} evento(s)` : ""}${isToday ? ", hoje" : ""}`}
                  onClick={() => setSelected(d)}
                  className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl text-[16px] font-semibold transition-colors ${
                    isSel
                      ? "bg-[#CDEF7F] text-[#101211]"
                      : isToday
                        ? "border border-[#CDEF7F] text-[#F3F5F1]"
                        : evs.length
                          ? "bg-[#232823] text-[#F3F5F1]"
                          : "text-[#F3F5F1]"
                  }`}
                >
                  {Number(d.slice(8, 10))}
                  <span className="mt-0.5 flex h-1.5 gap-0.5" aria-hidden="true">
                    {states.map((s) => (
                      <span key={s} className={`h-1.5 w-1.5 rounded-full ${STATE_META[s].dot}`} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[#A7ADA7]">
          {(["REGISTERED", "SCHEDULED", "UNCONFIRMED", "COMMITMENT"] as const).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${STATE_META[s].dot}`} aria-hidden="true" />
              {STATE_META[s].label}
            </span>
          ))}
        </div>
      </Card>

      <SectionTitle aside={<span className="text-[13px] text-[#A7ADA7]">{dayEvents.length} {dayEvents.length === 1 ? "evento" : "eventos"}</span>}>
        <span className="first-letter:uppercase">
          {new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
            new Date(`${selected}T12:00:00Z`),
          )}
        </span>
      </SectionTitle>
      {dayEvents.length === 0 ? (
        <Notice>Nenhum evento neste dia.</Notice>
      ) : (
        <ol className="space-y-2">
          {dayEvents.map((e) => {
            const meta = STATE_META[e.state];
            const href =
              e.refType === "APPLICATION"
                ? `/app/saude/aplicacao?id=${e.refId}`
                : e.refType === "TREATMENT"
                  ? e.state === "UNCONFIRMED" || e.date <= today
                    ? `/app/saude/aplicacao?tratamento=${e.refId}`
                    : `/app/saude/tratamento?id=${e.refId}`
                  : `/app/saude/calendario`;
            const Icon = e.type === "APPOINTMENT" ? Activity : Pill;
            return (
              <li key={e.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-2">
                <span className="pt-4 text-[15px] font-semibold tabular-nums text-[#F3F5F1]">{e.time ?? "—"}</span>
                <Link href={href} className="flex items-center gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
                  <Icon className={`h-6 w-6 shrink-0 ${meta.text}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[16px] font-bold text-[#F3F5F1]">{e.title}</span>
                    {e.subtitle && <span className="block break-words text-[14px] text-[#A7ADA7]">{e.subtitle}</span>}
                    <span className={`block text-[13px] font-semibold ${meta.text}`}>{meta.label}</span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#A7ADA7]" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ol>
      )}
      <p className="text-[12px] text-[#A7ADA7]">
        A agenda segue a prescrição cadastrada. Datas passadas sem registro ficam “sem confirmação”: o app não registra aplicações sozinho nem sugere compensações.
      </p>

      <SectionTitle>Próxima consulta</SectionTitle>
      {nextAppointment ? (
        <Card className="flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#1C2A1E] text-[#CDEF7F]">
            <span className="text-[11px] font-bold uppercase">{fmtDateBr(nextAppointment.localDate, { month: "short" })}</span>
            <span className="text-[22px] font-bold leading-none">{Number(nextAppointment.localDate.slice(8, 10))}</span>
          </span>
          <span className="min-w-0">
            <span className="block break-words text-[17px] font-bold text-[#F3F5F1]">{nextAppointment.title}</span>
            <span className="block text-[14px] text-[#A7ADA7]">
              {fmtDateBr(nextAppointment.localDate, { day: "2-digit", month: "short", year: "numeric" })}
              {nextAppointment.localTime ? ` · ${nextAppointment.localTime}` : ""}
            </span>
          </span>
        </Card>
      ) : (
        <Notice>Nenhuma consulta agendada.</Notice>
      )}

      {showForm ? (
        <AppointmentForm
          defaultDate={selected}
          onDone={() => {
            setShowForm(false);
            void cal.reload();
            void upcoming.reload();
          }}
          onCancel={() => setShowForm(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5 text-left"
        >
          <CalendarPlus className="h-6 w-6 text-[#CDEF7F]" aria-hidden="true" />
          <span className="text-[16px] font-bold text-[#F3F5F1]">Adicionar consulta ou compromisso</span>
        </button>
      )}

      <Link href="/app/saude/perfil#lembretes" className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
        <Bell className="h-6 w-6 text-[#CDEF7F]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold text-[#F3F5F1]">Lembretes</span>
          <span className="block text-[14px] text-[#A7ADA7]">Configurar notificações</span>
        </span>
        <ChevronRight className="h-5 w-5 text-[#A7ADA7]" aria-hidden="true" />
      </Link>
      <DisclaimerFooter />
    </SaudeShell>
  );
}

function AppointmentForm({
  defaultDate,
  onDone,
  onCancel,
}: {
  defaultDate: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<AppointmentKind>("MEDICAL");
  const [title, setTitle] = useState(APPOINTMENT_KIND_LABEL.MEDICAL);
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState("");
  const [professional, setProfessional] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await api("compromissos", {
        method: "POST",
        json: {
          kind,
          title: title.trim(),
          localDate: date,
          localTime: time || null,
          professionalName: professional.trim() || null,
          location: location.trim() || null,
          notes: notes.trim() || null,
        },
      });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <Stethoscope className="h-5 w-5 text-[#CDEF7F]" aria-hidden="true" />
        <h3 className="text-[17px] font-bold text-[#F3F5F1]">Novo compromisso</h3>
      </div>
      <SelectInput
        label="Tipo"
        value={kind}
        onChange={(v) => {
          const k = v as AppointmentKind;
          setKind(k);
          setTitle(APPOINTMENT_KIND_LABEL[k]);
        }}
        options={APPOINTMENT_KINDS.map((k) => ({ value: k, label: APPOINTMENT_KIND_LABEL[k] }))}
      />
      <TextInput label="Título" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <TextInput label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <TextInput label="Horário" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </div>
      <TextInput label="Profissional (opcional)" value={professional} onChange={(e) => setProfessional(e.target.value)} />
      <TextInput label="Local (opcional)" value={location} onChange={(e) => setLocation(e.target.value)} />
      <TextArea label="Observações" optional value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>
        Salvar compromisso
      </PrimaryButton>
      <button type="button" onClick={onCancel} className="min-h-[44px] w-full text-[15px] font-semibold text-[#A7ADA7]">
        Cancelar
      </button>
    </Card>
  );
}
