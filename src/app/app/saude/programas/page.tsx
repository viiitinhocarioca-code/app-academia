"use client";

import { useState } from "react";
import { Card, DisclaimerFooter, ErrorState, LoadingState, Notice, PrimaryButton, SaudeShell, SectionTitle, SelectInput, TextArea, TextInput, api, fmtDateBr, todayLocal, useResource } from "@/components/saude/ui";
import type { ProgramDTO } from "@/modules/saude/pro";

const PERSONAL_KINDS = [
  { value: "MAINTENANCE", label: "Manutenção (pós-tratamento)" },
  { value: "QUALITY_OF_LIFE", label: "Qualidade de vida" },
  { value: "CONDITIONING", label: "Condicionamento" },
  { value: "CUSTOM", label: "Personalizado" },
];

export default function ProgramasPage() {
  const { data, error, loading, reload } = useResource<{ items: ProgramDTO[] }>("programas");
  const [creating, setCreating] = useState(false);
  const today = todayLocal();
  return (
    <SaudeShell title="Programas" subtitle="Acompanhamentos e metas" active="perfil">
      {loading && !data ? <LoadingState /> : error ? <ErrorState error={error} onRetry={reload} /> : (
        <>
          {data!.items.length === 0 ? <Notice>Nenhum programa ativo.</Notice> : (
            <ul className="space-y-3">
              {data!.items.map((p) => {
                const day = p.startDate ? Math.min(p.durationDays, Math.max(0, Math.round((Date.parse(today) - Date.parse(p.startDate)) / 86_400_000) + 1)) : null;
                return (
                  <li key={p.id}>
                    <Card className="space-y-2">
                      <p className="text-[12px] font-bold uppercase tracking-wide text-[#CDEF7F]">{p.kindLabel}{p.ownedByPatient ? " · pessoal" : " · da sua equipe"}</p>
                      <p className="text-[18px] font-bold text-[#F3F5F1]">{p.name}</p>
                      {p.description && <p className="text-[14px] text-[#A7ADA7]">{p.description}</p>}
                      {p.startDate && (
                        <>
                          <p className="text-[13px] text-[#A7ADA7]">{fmtDateBr(p.startDate)} a {fmtDateBr(p.endDate!)} · dia {day} de {p.durationDays}</p>
                          <div className="h-2 rounded-full bg-[#2C322E]" role="progressbar" aria-valuenow={day ?? 0} aria-valuemin={0} aria-valuemax={p.durationDays} aria-label="Andamento do programa">
                            <div className="h-2 rounded-full bg-[#CDEF7F]" style={{ width: `${((day ?? 0) / p.durationDays) * 100}%` }} />
                          </div>
                        </>
                      )}
                      {p.goals.length > 0 && <ul className="space-y-1 text-[14px] text-[#C9CEC8]">{p.goals.map((g, i) => <li key={i}>• {g.label}{g.target ? ` (${g.target})` : ""}</li>)}</ul>}
                      {p.plannedCheckinsPerWeek ? <p className="text-[13px] text-[#A7ADA7]">Check-ins combinados: {p.plannedCheckinsPerWeek} por semana</p> : null}
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
          <SectionTitle>Programa pessoal</SectionTitle>
          {creating ? <PersonalProgram onDone={() => { setCreating(false); void reload(); }} /> : <PrimaryButton onClick={() => setCreating(true)}>Criar programa pessoal</PrimaryButton>}
        </>
      )}
      <DisclaimerFooter>Metas no seu ritmo, sem cobranças nem incentivo a perda acelerada de peso.</DisclaimerFooter>
    </SaudeShell>
  );
}

function PersonalProgram({ onDone }: { onDone: () => void }) {
  const [kind, setKind] = useState("MAINTENANCE");
  const [name, setName] = useState("");
  const [duration, setDuration] = useState("30");
  const [start, setStart] = useState(todayLocal());
  const [goals, setGoals] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Card className="space-y-3">
      <SelectInput label="Tipo" value={kind} onChange={setKind} options={PERSONAL_KINDS} />
      <TextInput label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <SelectInput label="Duração" value={duration} onChange={setDuration} options={["30", "60", "90"].map((d) => ({ value: d, label: `${d} dias` }))} />
        <TextInput label="Início" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      </div>
      <TextArea label="Metas de hábitos (uma por linha)" value={goals} onChange={(e) => setGoals(e.target.value)} />
      {err && <Notice tone="error">{err}</Notice>}
      <PrimaryButton
        disabled={name.trim().length < 3}
        onClick={async () => {
          try {
            await api("programa-pessoal", { method: "POST", json: { kind, name, description: null, durationDays: Number(duration), startDate: start, goals: goals.split("\n").map((g) => g.trim()).filter(Boolean).map((label) => ({ label, target: null })), plannedAppointments: null, plannedCheckinsPerWeek: null } });
            onDone();
          } catch (e) {
            setErr((e as Error).message);
          }
        }}
      >
        Salvar programa
      </PrimaryButton>
    </Card>
  );
}
