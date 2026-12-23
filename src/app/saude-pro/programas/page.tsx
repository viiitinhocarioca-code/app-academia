"use client";

import { useState } from "react";
import { ProShell, proApi, useProResource } from "@/components/saude/pro-ui";
import { Card, ErrorState, LoadingState, Notice, PrimaryButton, SelectInput, TextArea, TextInput, Toggle, todayLocal } from "@/components/saude/ui";
import { PROGRAM_KINDS, type ProgramKind } from "@/modules/saude/contracts";
import type { ProgramDTO } from "@/modules/saude/pro";

interface Dashboard { patients: Array<{ id: string; name: string }> }

export default function ProProgramsPage() {
  const list = useProResource<{ items: ProgramDTO[] }>("programas");
  const patients = useProResource<Dashboard>("painel");
  return (
    <ProShell title="Programas de acompanhamento" subtitle="Objetivos definidos pelos profissionais responsáveis">
      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <section className="space-y-3">
          {list.loading && !list.data ? <LoadingState /> : list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.data!.items.length === 0 ? <Notice>Nenhum programa criado.</Notice> : (
            <ul className="space-y-3">
              {list.data!.items.map((p) => (
                <li key={p.id}>
                  <Card className="space-y-1">
                    <p className="text-[12px] uppercase tracking-wide text-[#A7ADA7]">{p.kindLabel}{p.isTemplate ? " · modelo" : ""}</p>
                    <p className="text-[16px] font-bold">{p.name}</p>
                    <p className="text-[13px] text-[#A7ADA7]">
                      {p.durationDays} dias{p.startDate ? ` · ${p.startDate} a ${p.endDate}` : ""} · {p.status}
                      {p.studentId ? ` · ${patients.data?.patients.find((x) => x.id === p.studentId)?.name ?? "paciente"}` : ""}
                    </p>
                    {p.goals.length > 0 && <ul className="text-[13px] text-[#C9CEC8]">{p.goals.map((g, i) => <li key={i}>• {g.label}{g.target ? ` (${g.target})` : ""}</li>)}</ul>}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
        <ProgramForm patients={patients.data?.patients ?? []} onDone={list.reload} />
      </div>
    </ProShell>
  );
}

function ProgramForm({ patients, onDone }: { patients: Array<{ id: string; name: string }>; onDone: () => void }) {
  const [studentId, setStudentId] = useState("");
  const [kind, setKind] = useState<ProgramKind>("MULTIDISCIPLINARY");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("90");
  const [start, setStart] = useState(todayLocal());
  const [template, setTemplate] = useState(false);
  const [goals, setGoals] = useState("");
  const [appts, setAppts] = useState("");
  const [checkins, setCheckins] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  async function save() {
    setMsg(null);
    try {
      await proApi("programas", {
        method: "POST",
        json: {
          studentId: template ? null : studentId || null,
          organizationId: null,
          kind,
          name,
          description: description || null,
          durationDays: Number(duration),
          startDate: template ? null : start,
          isTemplate: template,
          goals: goals.split("\n").map((g) => g.trim()).filter(Boolean).map((label) => ({ label, target: null })),
          plannedAppointments: appts ? Number(appts) : null,
          plannedCheckinsPerWeek: checkins ? Number(checkins) : null,
        },
      });
      setMsg({ tone: "success", text: "Programa salvo." });
      setName("");
      onDone();
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
    }
  }
  return (
    <Card className="space-y-3">
      <p className="text-[16px] font-bold">Novo programa</p>
      <Toggle label="Modelo (sem paciente)" checked={template} onChange={setTemplate} />
      {!template && <SelectInput label="Paciente" value={studentId} onChange={setStudentId} options={[{ value: "", label: "Selecione" }, ...patients.map((p) => ({ value: p.id, label: p.name }))]} />}
      <SelectInput label="Tipo" value={kind} onChange={(v) => setKind(v as ProgramKind)} options={Object.entries(PROGRAM_KINDS).map(([value, label]) => ({ value, label }))} />
      <TextInput label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
      <TextArea label="Descrição" optional value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <SelectInput label="Duração" value={duration} onChange={setDuration} options={["30", "60", "90", "120", "180", "365"].map((d) => ({ value: d, label: `${d} dias` }))} />
        {!template && <TextInput label="Início" type="date" value={start} onChange={(e) => setStart(e.target.value)} />}
        <TextInput label="Consultas previstas" inputMode="numeric" value={appts} onChange={(e) => setAppts(e.target.value.replace(/\D/g, ""))} />
        <TextInput label="Check-ins por semana" inputMode="numeric" value={checkins} onChange={(e) => setCheckins(e.target.value.replace(/\D/g, ""))} />
      </div>
      <TextArea label="Metas individualizadas (uma por linha)" value={goals} onChange={(e) => setGoals(e.target.value)} />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <PrimaryButton onClick={save} disabled={name.trim().length < 3 || (!template && !studentId)}>Salvar programa</PrimaryButton>
      <p className="text-[12px] text-[#A7ADA7]">Sem metas automáticas de perda de peso: os objetivos são definidos por você com o paciente.</p>
    </Card>
  );
}
