"use client";

import { use, useState } from "react";
import { LineChart } from "@/components/saude/charts";
import { ProShell, proApi, useProResource } from "@/components/saude/pro-ui";
import {
  Card,
  ErrorState,
  LoadingState,
  Notice,
  PrimaryButton,
  SelectInput,
  TextArea,
  TextInput,
  UnitInput,
  addDays,
  fmtDateBr,
  fmtDecimal,
  parseDecimal,
  todayLocal,
} from "@/components/saude/ui";
import { PRO_CATEGORIES, SCHEDULE_TYPE_LABEL, SITE_LABEL, SYMPTOM_CATALOG, type ProCategory, type ScheduleType, type SiteCode, type SymptomCode } from "@/modules/saude/contracts";

const TAB_LABEL: Record<string, string> = {
  overview: "Visão geral",
  treatments: "Tratamentos",
  applications: "Aplicações",
  body: "Evolução corporal",
  symptoms: "Sintomas",
  checkins: "Check-ins",
  nutrition: "Nutrição",
  hydration: "Hidratação",
  training: "Musculação",
  running: "Corrida",
  exams: "Exames",
  documents: "Documentos",
  appointments: "Consultas",
  reports: "Relatórios",
  history: "Histórico",
  monthly: "Acompanhamento mensal",
};

interface Overview {
  patient: string;
  roles: string[];
  categories: ProCategory[];
  canPrescribe: boolean;
  tabs: string[];
}

export default function ProPatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const overview = useProResource<Overview>(`paciente?id=${id}&aba=overview`);
  const [tab, setTab] = useState("overview");
  const today = todayLocal();
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);

  if (overview.loading && !overview.data) return <ProShell title="Paciente"><LoadingState /></ProShell>;
  if (overview.error || !overview.data) return <ProShell title="Paciente"><ErrorState error={overview.error ?? new Error("Paciente não encontrado.")} /></ProShell>;
  const o = overview.data;
  const tabs = [...o.tabs, "monthly"];

  return (
    <ProShell title={o.patient} subtitle={`Autorizado: ${o.categories.map((c) => PRO_CATEGORIES[c]).join(", ") || "nenhuma categoria"}`}>
      <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Abas do paciente">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`min-h-[40px] shrink-0 rounded-full border px-4 text-[13px] font-semibold ${tab === t ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]" : "border-[#2C322E] text-[#A7ADA7]"}`}
          >
            {TAB_LABEL[t] ?? t}
          </button>
        ))}
      </div>
      {tab !== "overview" && tab !== "monthly" && (
        <div className="mb-4 grid max-w-md grid-cols-2 gap-3">
          <TextInput label="De" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <TextInput label="Até" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      )}
      {tab === "overview" ? (
        <OverviewTab o={o} studentId={id} />
      ) : tab === "monthly" ? (
        <MonthlyTab studentId={id} />
      ) : (
        <TabContent key={`${tab}-${from}-${to}`} studentId={id} tab={tab} from={from} to={to} canPrescribe={o.canPrescribe} />
      )}
      <p className="mt-8 text-[12px] text-[#A7ADA7]">
        Registros informados pelo paciente e por dispositivos autorizados. Acesso auditado. Sem diagnóstico ou classificação automática.
      </p>
    </ProShell>
  );
}

function OverviewTab({ o, studentId }: { o: Overview; studentId: string }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-2">
        <p className="text-[16px] font-bold">Seu acesso</p>
        <p className="text-[14px] text-[#A7ADA7]">Papel: {o.roles.join(", ")}</p>
        <ul className="flex flex-wrap gap-2">
          {o.categories.map((c) => (
            <li key={c} className="rounded-full bg-[#CDEF7F]/10 px-3 py-1 text-[12px] text-[#CDEF7F]">{PRO_CATEGORIES[c]}</li>
          ))}
        </ul>
        {o.categories.length === 0 && <Notice>O paciente ainda não autorizou nenhuma categoria.</Notice>}
        <p className="text-[12px] text-[#A7ADA7]">{o.canPrescribe ? "Você pode registrar prescrições (médico aprovado com tratamento autorizado)." : "Registro de prescrição indisponível para este vínculo."}</p>
      </Card>
      <NoteForm studentId={studentId} />
      <AppointmentForm studentId={studentId} />
    </div>
  );
}

function rows(items: unknown[], render: (x: Record<string, unknown>) => React.ReactNode) {
  if (!items.length) return <Notice>Sem registros no período.</Notice>;
  return <ul className="divide-y divide-[#2C322E] rounded-2xl border border-[#2C322E] bg-[#191D1B]">{items.map((x, i) => <li key={i} className="px-4 py-3 text-[14px]">{render(x as Record<string, unknown>)}</li>)}</ul>;
}

function TabContent({ studentId, tab, from, to, canPrescribe }: { studentId: string; tab: string; from: string; to: string; canPrescribe: boolean }) {
  const { data, error, loading, reload } = useProResource<Record<string, unknown>>(`paciente?id=${studentId}&aba=${tab}&from=${from}&to=${to}`);
  if (loading && !data) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;
  const items = (data.items as unknown[]) ?? [];
  switch (tab) {
    case "treatments":
      return (
        <div className="space-y-4">
          {rows(items, (t) => {
            const v = t.currentVersion as Record<string, unknown> | null;
            return (
              <>
                <p className="font-bold">{String(t.medicationName)} {t.activeIngredient ? `· ${String(t.activeIngredient)}` : ""} · {String(t.status)}</p>
                {v && (
                  <p className="text-[#A7ADA7]">
                    v{String(v.version)} · {v.prescribedDoseMg !== null ? `${fmtDecimal(Number(v.prescribedDoseMg))} mg` : "dose não informada"} · {SCHEDULE_TYPE_LABEL[v.scheduleType as ScheduleType] ?? String(v.scheduleType)} {String(v.timeOfDay)} · {v.source === "PROFESSIONAL_VALIDATED" ? "validada por profissional" : "informada pelo paciente"}
                  </p>
                )}
                {canPrescribe && <VersionForm studentId={studentId} treatmentId={String(t.id)} onDone={reload} />}
              </>
            );
          })}
          {canPrescribe && <TreatmentForm studentId={studentId} onDone={reload} />}
        </div>
      );
    case "applications":
      return rows(items, (a) => <>{fmtDateBr(String(a.localDate), { day: "2-digit", month: "short", year: "numeric" })} {a.localTime ? String(a.localTime) : ""} · {a.doseMg !== null ? `${fmtDecimal(Number(a.doseMg))} mg` : "dose não informada"} · {SITE_LABEL[a.site as SiteCode] ?? String(a.site)}{a.divergenceNote ? <span className="block text-amber-200">{String(a.divergenceNote)}</span> : null}</>);
    case "body": {
      const weight = (data.weight as Array<{ date: string; value: number; source: string }>) ?? [];
      const metrics = (data.metrics as Array<{ label: string; unit: string; points: Array<{ date: string; value: number }> }>) ?? [];
      return (
        <div className="space-y-4">
          <Card><p className="mb-2 font-bold">Peso</p><LineChart ariaLabel="Peso" unit="kg" points={weight.map((w) => ({ date: w.date, value: w.value, label: `${fmtDateBr(w.date)} · ${w.source}` }))} /></Card>
          {metrics.map((m) => <Card key={m.label}><p className="mb-2 font-bold">{m.label}</p><LineChart ariaLabel={m.label} unit={m.unit} points={m.points.map((p) => ({ date: p.date, value: p.value }))} /></Card>)}
          {!metrics.length && <Notice>Sem composição corporal medida (ou não autorizada).</Notice>}
        </div>
      );
    }
    case "symptoms":
      return rows(items, (s) => <>{String(s.localDate)} · {s.symptomCode === "NONE" ? "nenhum sintoma" : String(s.customLabel ?? SYMPTOM_CATALOG[s.symptomCode as SymptomCode] ?? s.symptomCode)} · {String(s.intensity)}{s.notes ? ` · ${String(s.notes)}` : ""}</>);
    case "checkins":
      return rows(items, (c) => <>{String(c.localDate)} · apetite {String(c.appetite ?? "-")} · energia {String(c.energy ?? "-")} · sono {String(c.sleep ?? "-")} · bem-estar {String(c.wellbeing ?? "-")} · saciedade {String(c.satiety ?? "-")}{c.notes ? ` · ${String(c.notes)}` : ""}</>);
    case "nutrition":
      return (
        <div className="space-y-4">
          <p className="font-bold">Dificuldades relatadas</p>
          {rows((data.difficulties as unknown[]) ?? [], (d) => <>{String(d.localDate)} · {String(d.mealTitle)} · {(d.reasons as string[]).join(", ")}{d.notes ? ` · ${String(d.notes)}` : ""}</>)}
          <p className="font-bold">Refeições registradas</p>
          {rows((data.logs as unknown[]) ?? [], (l) => <>{String(l.localDate)} · {String(l.mealTitleSnapshot)} · {String(l.status)}</>)}
        </div>
      );
    case "hydration":
      return (
        <Card>
          <p className="mb-2 font-bold">Água por dia {data.targetMl ? `(meta ${String(data.targetMl)} mL)` : ""}</p>
          <LineChart ariaLabel="Hidratação" unit="mL" points={((data.days as Array<{ date: string; ml: number }>) ?? []).map((d) => ({ date: d.date, value: d.ml }))} />
        </Card>
      );
    case "training":
      return rows(items, (s) => { const f = s.feedback as Record<string, unknown> | null; return <>{fmtDateBr(String(s.startedAt).slice(0, 10))} · {String(s.dayLabelSnapshot ?? "Treino")} · {String(s.status)}{f ? ` · esforço ${String(f.perceivedEffort)}/10${f.painReported ? " · relatou dor" : ""}${f.comment ? ` · ${String(f.comment)}` : ""}` : ""}</>; });
    case "running":
      return rows(items, (r) => <>{String(r.localDate)} · {fmtDecimal(Number(r.distanceKm), 2)} km · {Math.round(Number(r.durationSeconds) / 60)} min{r.paceSecPerKm ? ` · pace ${Math.floor(Number(r.paceSecPerKm) / 60)}:${String(Number(r.paceSecPerKm) % 60).padStart(2, "0")}/km` : ""}{r.rpe ? ` · esforço ${String(r.rpe)}/10` : ""}{r.feedbackComment ? ` · ${String(r.feedbackComment)}` : ""}</>);
    case "exams":
      return rows(items, (e) => <><p className="font-bold">{String(e.performedOn)} · {String(e.name)}{e.laboratory ? ` · ${String(e.laboratory)}` : ""}</p>{((e.results as Array<Record<string, unknown>>) ?? []).map((r) => <p key={String(r.id)} className="text-[#A7ADA7]">{String(r.name)}: {String(r.valueNumeric ?? r.valueText)} {String(r.unit ?? "")}{r.referenceText ? ` (ref. laboratório: ${String(r.referenceText)})` : ""}</p>)}</>);
    case "documents":
      return (
        <div className="space-y-2">
          {rows(items, (d) => <>{String(d.title)} · {String(d.category)} · {new Date(String(d.createdAt)).toLocaleDateString("pt-BR")}</>)}
          <Notice>Os arquivos ficam no cofre do paciente; o painel mostra só a lista autorizada.</Notice>
        </div>
      );
    case "appointments":
      return rows((data.events as unknown[]) ?? [], (e) => <>{String(e.date)} {e.time ? String(e.time) : ""} · {String(e.title)}{e.subtitle ? ` · ${String(e.subtitle)}` : ""} · {String(e.state)}</>);
    case "reports": {
      const sections = (data.sections as Array<{ title: string; lines: string[]; missing?: string }>) ?? [];
      return (
        <div className="space-y-3">
          {sections.map((s) => (
            <Card key={s.title} className="space-y-1">
              <p className="font-bold">{s.title}</p>
              {s.lines.length ? s.lines.map((l, i) => <p key={i} className="text-[13px] text-[#C9CEC8]">{l}</p>) : <p className="text-[13px] text-[#A7ADA7]">{s.missing ?? "Sem dados."}</p>}
            </Card>
          ))}
        </div>
      );
    }
    case "history": {
      const events = (data.events as Array<{ id: string; date: string; title: string; detail: string | null; category: string }>) ?? [];
      const notes = (data.notes as Array<{ id: string; title: string | null; body: string; author: string; visibility: string; createdAt: string }>) ?? [];
      return (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2"><p className="font-bold">Linha do tempo multidisciplinar</p>{rows(events, (e) => <>{String(e.date)} · {String(e.category)} · {String(e.title)}{e.detail ? ` · ${String(e.detail)}` : ""}</>)}</div>
          <div className="space-y-2"><p className="font-bold">Anotações visíveis para você</p>{rows(notes, (n) => <><p className="font-semibold">{String(n.title ?? "Anotação")} · {String(n.author)} · {n.visibility === "PRIVATE" ? "privada" : "visível ao paciente"}</p><p className="text-[#A7ADA7]">{String(n.body)}</p></>)}</div>
        </div>
      );
    }
    default:
      return <pre className="overflow-x-auto text-[12px]">{JSON.stringify(data, null, 2)}</pre>;
  }
}

function MonthlyTab({ studentId }: { studentId: string }) {
  const today = todayLocal();
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const cFrom = addDays(from, -30);
  const cTo = addDays(from, -1);
  const { data, error, loading, reload } = useProResource<{ current: Record<string, unknown>; previous: Record<string, unknown> | null; note: string }>(
    `mensal?id=${studentId}&from=${from}&to=${to}&cfrom=${cFrom}&cto=${cTo}`,
  );
  const ROWS: Array<[string, string]> = [
    ["workouts", "Treinos"], ["runs", "Corridas"], ["distanceKm", "Distância (km)"], ["avgPaceSecPerKm", "Pace médio (s/km)"], ["deviceCaloriesKcal", "Calorias (dispositivo)"],
    ["mealLogs", "Refeições registradas"], ["hydrationAvgMl", "Hidratação média (mL)"], ["applications", "Aplicações realizadas"], ["unconfirmedApplications", "Aplicações sem confirmação"],
    ["symptoms", "Sintomas relatados"], ["sleepAvg", "Sono (média 1–5)"], ["energyAvg", "Energia (média 1–5)"], ["wellbeingAvg", "Bem-estar (média 1–5)"], ["appetiteAvg", "Apetite (média 1–5)"], ["satietyAvg", "Saciedade (média 1–5)"], ["exams", "Exames realizados"],
  ];
  const fmt = (v: unknown) => (v === null || v === undefined ? "—" : String(v));
  return (
    <div className="space-y-4">
      <div className="grid max-w-md grid-cols-2 gap-3">
        <TextInput label="Período: de" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextInput label="até" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {loading && !data ? <LoadingState /> : error ? <ErrorState error={error} onRetry={reload} /> : data ? (
        <>
          <div className="overflow-x-auto rounded-2xl border border-[#2C322E]">
            <table className="w-full min-w-[480px] text-left text-[14px]">
              <thead className="bg-[#191D1B] text-[#A7ADA7]"><tr><th className="px-4 py-2">Indicador</th><th className="px-4 py-2">Período anterior ({cFrom} a {cTo})</th><th className="px-4 py-2">Período ({from} a {to})</th></tr></thead>
              <tbody className="divide-y divide-[#2C322E]">
                {(() => {
                  const w = data.current.weight as { initial: number; current: number; variation: number } | null;
                  const pw = data.previous?.weight as { current: number } | null;
                  return <tr><td className="px-4 py-2">Peso (último)</td><td className="px-4 py-2">{pw ? `${pw.current} kg` : "—"}</td><td className="px-4 py-2">{w ? `${w.current} kg (variação ${w.variation} kg)` : "—"}</td></tr>;
                })()}
                {ROWS.map(([k, label]) => <tr key={k}><td className="px-4 py-2">{label}</td><td className="px-4 py-2 tabular-nums">{fmt(data.previous?.[k])}</td><td className="px-4 py-2 tabular-nums">{fmt(data.current[k])}</td></tr>)}
              </tbody>
            </table>
          </div>
          <Notice>{data.note} “—” = sem registro ou categoria não autorizada.</Notice>
        </>
      ) : null}
    </div>
  );
}

function NoteForm({ studentId }: { studentId: string }) {
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<"PRIVATE" | "PATIENT">("PRIVATE");
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Card className="space-y-2">
      <p className="text-[16px] font-bold">Anotação profissional</p>
      <TextArea label="Texto" value={body} onChange={(e) => setBody(e.target.value)} />
      <SelectInput label="Visibilidade" value={visibility} onChange={(v) => setVisibility(v as "PRIVATE" | "PATIENT")} options={[{ value: "PRIVATE", label: "Privada (só você)" }, { value: "PATIENT", label: "Visível ao paciente" }]} />
      {msg && <Notice tone="success">{msg}</Notice>}
      <PrimaryButton disabled={body.trim().length < 2} onClick={async () => { await proApi("notas", { method: "POST", json: { studentId, title: null, body, visibility } }); setBody(""); setMsg("Anotação salva."); }}>
        Salvar anotação
      </PrimaryButton>
      <p className="text-[12px] text-[#A7ADA7]">Anotações privadas não são compartilhadas com outros profissionais.</p>
    </Card>
  );
}

function AppointmentForm({ studentId }: { studentId: string }) {
  const [title, setTitle] = useState("Consulta");
  const [date, setDate] = useState(todayLocal());
  const [time, setTime] = useState("09:00");
  const [kind, setKind] = useState("MEDICAL");
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  return (
    <Card className="space-y-2">
      <p className="text-[16px] font-bold">Agendar compromisso</p>
      <SelectInput label="Tipo" value={kind} onChange={setKind} options={[{ value: "MEDICAL", label: "Consulta / retorno" }, { value: "NUTRITION", label: "Consulta nutricional" }, { value: "ASSESSMENT", label: "Avaliação física" }, { value: "EXAM", label: "Exame" }, { value: "CUSTOM", label: "Acompanhamento / reunião" }]} />
      <TextInput label="Título" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <TextInput label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <TextInput label="Horário" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <PrimaryButton onClick={async () => { try { await proApi("agenda", { method: "POST", json: { studentId, kind, title, localDate: date, localTime: time || null, location: null, notes: null } }); setMsg({ tone: "success", text: "Agendado. O compromisso aparece no calendário do paciente." }); } catch (e) { setMsg({ tone: "error", text: (e as Error).message }); } }}>
        Agendar
      </PrimaryButton>
    </Card>
  );
}

function rxPayload(dose: string, schedule: ScheduleType, weekday: string, time: string, from: string) {
  const d = parseDecimal(dose);
  return { prescribedDoseMg: d !== null && !Number.isNaN(d) ? d : null, prescribedVolumeMl: null, scheduleType: schedule, intervalDays: null, weekday: schedule === "WEEKLY" ? Number(weekday) : null, timeOfDay: time, effectiveFrom: from, prescriberName: null, notes: null };
}

function RxFields({ dose, setDose, schedule, setSchedule, weekday, setWeekday, time, setTime, from, setFrom }: { dose: string; setDose: (v: string) => void; schedule: ScheduleType; setSchedule: (v: ScheduleType) => void; weekday: string; setWeekday: (v: string) => void; time: string; setTime: (v: string) => void; from: string; setFrom: (v: string) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <UnitInput label="Dose prescrita" unit="mg" value={dose} onChange={setDose} />
      <SelectInput label="Agenda" value={schedule} onChange={(v) => setSchedule(v as ScheduleType)} options={[{ value: "WEEKLY", label: "Semanal" }, { value: "DAILY", label: "Diária" }]} />
      {schedule === "WEEKLY" && <SelectInput label="Dia" value={weekday} onChange={setWeekday} options={["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((l, i) => ({ value: String(i), label: l }))} />}
      <TextInput label="Horário" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      <TextInput label="Vigência a partir de" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
    </div>
  );
}

function VersionForm({ studentId, treatmentId, onDone }: { studentId: string; treatmentId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [dose, setDose] = useState("");
  const [schedule, setSchedule] = useState<ScheduleType>("WEEKLY");
  const [weekday, setWeekday] = useState("1");
  const [time, setTime] = useState("09:00");
  const [from, setFrom] = useState(todayLocal());
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="mt-2 min-h-[40px] text-[13px] font-semibold text-[#CDEF7F]">Registrar nova versão da prescrição</button>;
  return (
    <div className="mt-2 space-y-2 rounded-xl border border-[#2C322E] p-3">
      <RxFields {...{ dose, setDose, schedule, setSchedule, weekday, setWeekday, time, setTime, from, setFrom }} />
      {err && <Notice tone="error">{err}</Notice>}
      <PrimaryButton onClick={async () => { try { await proApi("prescricoes", { method: "POST", json: { studentId, treatmentId, prescription: rxPayload(dose, schedule, weekday, time, from) } }); setOpen(false); onDone(); } catch (e) { setErr((e as Error).message); } }}>Salvar versão</PrimaryButton>
      <p className="text-[12px] text-[#A7ADA7]">A versão anterior fica preservada. A receita juridicamente válida depende de assinatura digital, fora deste sistema.</p>
    </div>
  );
}

function TreatmentForm({ studentId, onDone }: { studentId: string; onDone: () => void }) {
  const [name, setName] = useState("");
  const [ingredient, setIngredient] = useState("");
  const [presentation, setPresentation] = useState("");
  const [dose, setDose] = useState("");
  const [schedule, setSchedule] = useState<ScheduleType>("WEEKLY");
  const [weekday, setWeekday] = useState("1");
  const [time, setTime] = useState("09:00");
  const [from, setFrom] = useState(todayLocal());
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  return (
    <Card className="space-y-2">
      <p className="text-[16px] font-bold">Registrar tratamento</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <TextInput label="Medicamento" value={name} onChange={(e) => setName(e.target.value)} />
        <TextInput label="Princípio ativo" value={ingredient} onChange={(e) => setIngredient(e.target.value)} />
        <TextInput label="Apresentação" value={presentation} onChange={(e) => setPresentation(e.target.value)} />
      </div>
      <RxFields {...{ dose, setDose, schedule, setSchedule, weekday, setWeekday, time, setTime, from, setFrom }} />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <PrimaryButton
        disabled={name.trim().length < 2}
        onClick={async () => {
          try {
            await proApi("tratamentos", { method: "POST", json: { studentId, medicationName: name, activeIngredient: ingredient || null, presentation: presentation || null, manufacturer: null, concentrationMgPerMl: null, startedOn: from, nextVisitDate: null, notes: null, prescription: rxPayload(dose, schedule, weekday, time, from) } });
            setMsg({ tone: "success", text: "Tratamento registrado como validado por você." });
            onDone();
          } catch (e) {
            setMsg({ tone: "error", text: (e as Error).message });
          }
        }}
      >
        Registrar tratamento
      </PrimaryButton>
    </Card>
  );
}
