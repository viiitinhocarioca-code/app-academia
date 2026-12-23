"use client";

import { useState } from "react";
import { CalendarHeart } from "lucide-react";
import {
  Card,
  Chip,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  MascotCard,
  Notice,
  PrimaryButton,
  SaudeShell,
  SectionTitle,
  Segmented,
  SelectInput,
  TextArea,
  TextInput,
  addDays,
  api,
  fmtDateBr,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import { FEMALE_SYMPTOMS, LIFE_STAGES } from "@/modules/saude/contracts";

type Sym = keyof typeof FEMALE_SYMPTOMS;
interface Female {
  enabled: boolean;
  lifeStage: string | null;
  cycles?: Array<{ id: string; startDate: string; endDate: string | null; flow: string | null; notes: string | null; durationDays: number | null }>;
  logs?: Array<{ id: string; localDate: string; symptoms: string[]; mood: number | null; notes: string | null }>;
  checkins?: Array<{ localDate: string; sleep: number | null; energy: number | null; appetite: number | null; wellbeing: number | null }>;
  estimate?: { date: string; basedOn: number; averageDays: number; notice: string } | null;
}
interface Timeline { days: Array<{ date: string; menstruation: boolean; symptoms: string[]; mood: number | null; sleep: number | null; energy: number | null; appetite: number | null; workouts: number | null; effort: number | null; runKm: number | null; meals: number | null; waterMl: number | null; mealDifficulties: number | null; rest: boolean }>; notice: string }

const FLOW: Record<string, string> = { LIGHT: "Leve", MODERATE: "Moderado", HEAVY: "Intenso" };

export default function FemininoPage() {
  const today = todayLocal();
  const from = addDays(today, -59);
  const data = useResource<Female>(`saude-feminina?from=${from}&to=${today}`);
  const [tab, setTab] = useState<"ciclo" | "diario" | "linha">("ciclo");

  return (
    <SaudeShell title="Saúde feminina" subtitle="Registros opcionais e privados" active="perfil">
      {data.loading && !data.data ? <LoadingState /> : data.error ? <ErrorState error={data.error} onRetry={data.reload} /> : !data.data!.enabled ? (
        <Activate onDone={data.reload} />
      ) : (
        <>
          <MascotCard variant="female" title="Seu ciclo, no seu tempo" text="Registre quando quiser. Só você vê, salvo autorização." />
          <Segmented label="Seção" value={tab} onChange={setTab} options={[{ value: "ciclo", label: "Ciclo" }, { value: "diario", label: "Diário" }, { value: "linha", label: "Com treino e dieta" }]} />
          {tab === "ciclo" && <CycleTab data={data.data!} onSaved={data.reload} />}
          {tab === "diario" && <DiaryTab data={data.data!} onSaved={data.reload} />}
          {tab === "linha" && <TimelineTab />}
          <Settings stage={data.data!.lifeStage} onChanged={data.reload} />
        </>
      )}
      <DisclaimerFooter>Não realiza diagnóstico hormonal nem recomenda medicamentos. Estimativas não são método contraceptivo.</DisclaimerFooter>
    </SaudeShell>
  );
}

function Activate({ onDone }: { onDone: () => void }) {
  const [stage, setStage] = useState("CYCLE");
  return (
    <Card className="space-y-3">
      <p className="flex items-center gap-2 text-[18px] font-bold text-[#F3F5F1]"><CalendarHeart className="h-6 w-6 text-[#CDEF7F]" aria-hidden="true" /> Ativar saúde feminina</p>
      <p className="text-[14px] text-[#A7ADA7]">Recurso opcional. Não é ligado automaticamente pelo gênero do cadastro. Os dados ficam privados e só são compartilhados se você autorizar a categoria “Saúde feminina” para alguém da sua equipe.</p>
      <SelectInput label="Acompanhamento" value={stage} onChange={setStage} options={Object.entries(LIFE_STAGES).map(([value, label]) => ({ value, label }))} />
      <PrimaryButton onClick={async () => { await api("saude-feminina-config", { method: "POST", json: { enabled: true, lifeStage: stage } }); onDone(); }}>Ativar</PrimaryButton>
    </Card>
  );
}

function Settings({ stage, onChanged }: { stage: string | null; onChanged: () => void }) {
  return (
    <Card className="space-y-2">
      <p className="text-[15px] font-bold text-[#F3F5F1]">Configuração</p>
      <SelectInput label="Fase acompanhada" value={stage ?? "CYCLE"} onChange={async (v) => { await api("saude-feminina-config", { method: "POST", json: { enabled: true, lifeStage: v } }); onChanged(); }} options={Object.entries(LIFE_STAGES).map(([value, label]) => ({ value, label }))} />
      <button type="button" onClick={async () => { if (window.confirm("Desativar? Seus registros continuam guardados.")) { await api("saude-feminina-config", { method: "POST", json: { enabled: false, lifeStage: stage } }); onChanged(); } }} className="min-h-[44px] text-[14px] font-semibold text-[#A7ADA7]">Desativar saúde feminina</button>
    </Card>
  );
}

function CycleTab({ data, onSaved }: { data: Female; onSaved: () => void }) {
  const today = todayLocal();
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState("");
  const [flow, setFlow] = useState("MODERATE");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      {data.estimate ? (
        <Card className="space-y-1">
          <p className="text-[12px] font-bold uppercase tracking-wide text-[#CDEF7F]">Estimativa</p>
          <p className="text-[20px] font-bold text-[#F3F5F1]">Próximo início por volta de {fmtDateBr(data.estimate.date, { day: "2-digit", month: "long" })}</p>
          <p className="text-[13px] text-[#A7ADA7]">Média de {data.estimate.averageDays} dias entre os últimos {data.estimate.basedOn + 1} inícios registrados.</p>
          <p className="text-[12px] text-amber-200">{data.estimate.notice}</p>
        </Card>
      ) : (
        <Notice>{data.lifeStage === "MENOPAUSE" ? "Sem estimativas de ciclo na menopausa." : "Registre pelo menos 3 inícios para ver uma estimativa."}</Notice>
      )}
      <SectionTitle>Registrar menstruação</SectionTitle>
      <Card className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <TextInput label="Início" type="date" value={start} max={today} onChange={(e) => setStart(e.target.value)} />
          <TextInput label="Término (opcional)" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <SelectInput label="Intensidade do fluxo percebida" value={flow} onChange={setFlow} options={Object.entries(FLOW).map(([value, label]) => ({ value, label }))} />
        <TextArea label="Observações" optional value={notes} onChange={(e) => setNotes(e.target.value)} />
        {err && <Notice tone="error">{err}</Notice>}
        <PrimaryButton onClick={async () => { try { await api("ciclos", { method: "POST", json: { startDate: start, endDate: end || null, flow, notes: notes || null } }); setNotes(""); setEnd(""); onSaved(); } catch (e) { setErr((e as Error).message); } }}>Salvar</PrimaryButton>
      </Card>
      <SectionTitle>Histórico</SectionTitle>
      {(data.cycles ?? []).length === 0 ? <Notice>Nenhum registro.</Notice> : (
        <ul className="space-y-2">
          {data.cycles!.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
              <div>
                <p className="text-[15px] font-bold text-[#F3F5F1]">{fmtDateBr(c.startDate, { day: "2-digit", month: "short", year: "numeric" })}{c.endDate ? ` a ${fmtDateBr(c.endDate)}` : ""}</p>
                <p className="text-[13px] text-[#A7ADA7]">{c.durationDays ? `${c.durationDays} dias · ` : ""}{c.flow ? `fluxo ${FLOW[c.flow]?.toLowerCase()}` : ""}</p>
              </div>
              <button type="button" onClick={async () => { if (window.confirm("Excluir este registro?")) { await api(`ciclos?id=${c.id}`, { method: "DELETE" }); onSaved(); } }} className="min-h-[44px] px-2 text-[13px] text-[#A7ADA7]">Excluir</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function DiaryTab({ data, onSaved }: { data: Female; onSaved: () => void }) {
  const today = todayLocal();
  const existing = data.logs?.find((l) => l.localDate === today);
  const [syms, setSyms] = useState<Sym[]>((existing?.symptoms as Sym[]) ?? []);
  const [mood, setMood] = useState<number | null>(existing?.mood ?? null);
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const checkin = data.checkins?.find((c) => c.localDate === today);
  return (
    <>
      <Card className="space-y-3">
        <p className="text-[16px] font-bold text-[#F3F5F1]">Hoje</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(FEMALE_SYMPTOMS) as Sym[]).map((s) => (
            <Chip key={s} selected={syms.includes(s)} onClick={() => setSyms((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]))}>{FEMALE_SYMPTOMS[s]}</Chip>
          ))}
        </div>
        <div>
          <p className="mb-1 text-[14px] font-semibold text-[#A7ADA7]">Humor (1 a 5)</p>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-pressed={mood === n} onClick={() => setMood(mood === n ? null : n)} className={`min-h-[44px] rounded-xl border text-[18px] font-bold ${mood === n ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]" : "border-[#2C322E] text-[#F3F5F1]"}`}>{n}</button>
            ))}
          </div>
        </div>
        <TextArea label="Observações" optional value={notes} onChange={(e) => setNotes(e.target.value)} />
        <p className="text-[12px] text-[#A7ADA7]">
          Sono, energia e apetite vêm do seu check-in diário ({checkin ? `sono ${checkin.sleep ?? "-"}, energia ${checkin.energy ?? "-"}, apetite ${checkin.appetite ?? "-"}` : "ainda não feito hoje"}), sem preencher duas vezes.
        </p>
        {msg && <Notice tone="success">{msg}</Notice>}
        <PrimaryButton onClick={async () => { await api("registro-feminino", { method: "POST", json: { localDate: today, symptoms: syms, mood, notes: notes || null } }); setMsg("Registro salvo."); onSaved(); }}>Salvar diário</PrimaryButton>
      </Card>
      <SectionTitle>Últimos registros</SectionTitle>
      {(data.logs ?? []).length === 0 ? <Notice>Nenhum registro.</Notice> : (
        <ul className="space-y-2">
          {[...data.logs!].reverse().slice(0, 20).map((l) => (
            <li key={l.id} className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3 text-[14px]">
              <p className="font-semibold text-[#F3F5F1]">{fmtDateBr(l.localDate, { weekday: "short", day: "2-digit", month: "short" })}</p>
              <p className="text-[#A7ADA7]">{l.symptoms.map((s) => FEMALE_SYMPTOMS[s as Sym] ?? s).join(", ") || "Sem sintomas"}{l.mood ? ` · humor ${l.mood}/5` : ""}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function TimelineTab() {
  const today = todayLocal();
  const { data, error, loading, reload } = useResource<Timeline>(`feminino-linha?from=${addDays(today, -27)}&to=${today}`);
  if (loading && !data) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;
  return (
    <>
      <div className="overflow-x-auto rounded-2xl border border-[#2C322E]">
        <table className="w-full min-w-[560px] text-left text-[12px]">
          <thead className="bg-[#191D1B] text-[#A7ADA7]"><tr>{["Dia", "Ciclo", "Sintomas", "Sono", "Energia", "Apetite", "Treino", "Esforço", "Corrida", "Refeições", "Água"].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#2C322E] text-[#F3F5F1]">
            {[...data.days].reverse().map((d) => (
              <tr key={d.date}>
                <td className="px-2 py-2 whitespace-nowrap">{fmtDateBr(d.date)}</td>
                <td className="px-2 py-2">{d.menstruation ? "●" : ""}</td>
                <td className="px-2 py-2">{d.symptoms.length || ""}</td>
                <td className="px-2 py-2">{d.sleep ?? "—"}</td>
                <td className="px-2 py-2">{d.energy ?? "—"}</td>
                <td className="px-2 py-2">{d.appetite ?? "—"}</td>
                <td className="px-2 py-2">{d.workouts ?? (d.rest ? "descanso" : "—")}</td>
                <td className="px-2 py-2">{d.effort ?? "—"}</td>
                <td className="px-2 py-2">{d.runKm ? `${d.runKm} km` : "—"}</td>
                <td className="px-2 py-2">{d.meals ?? "—"}</td>
                <td className="px-2 py-2">{d.waterMl ? `${d.waterMl} mL` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Notice>{data.notice} “—” = sem registro.</Notice>
    </>
  );
}
