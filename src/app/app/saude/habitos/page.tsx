"use client";

import { useState } from "react";
import { Card, DisclaimerFooter, ErrorState, LoadingState, Notice, PrimaryButton, SaudeShell, SectionTitle, SelectInput, TextInput, api, fmtDateBr, useResource } from "@/components/saude/ui";
import { HABIT_KINDS } from "@/modules/saude/contracts";

interface Habit { id: string; name: string; kind: string; kindLabel: string; targetPerWeek: number; paused: boolean; done: number; message: string; days: Array<{ date: string; status: string | null; auto: boolean; future: boolean }> }

export default function HabitosPage() {
  const { data, error, loading, reload } = useResource<{ today: string; habits: Habit[] }>("habitos");
  async function mark(h: Habit, date: string, current: string | null) {
    const next = current === null ? "DONE" : current === "DONE" ? "REST" : null;
    await api("habito-registro", { method: "POST", json: { habitId: h.id, localDate: date, status: next } });
    void reload();
  }
  return (
    <SaudeShell title="Hábitos" subtitle="Qualidade de vida no seu ritmo" active="perfil">
      {loading && !data ? <LoadingState /> : error ? <ErrorState error={error} onRetry={reload} /> : (
        <>
          {data!.habits.length === 0 && <Notice>Crie um hábito para acompanhar. Água, refeições, atividade e sono podem ser preenchidos automaticamente pelos seus registros.</Notice>}
          {data!.habits.map((h) => (
            <Card key={h.id} className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[16px] font-bold text-[#F3F5F1]">{h.name}</p>
                  <p className="text-[12px] text-[#A7ADA7]">{h.kindLabel} · meta {h.targetPerWeek}x por semana</p>
                </div>
                <button type="button" onClick={async () => { await api(`habitos?id=${h.id}`, { method: "PATCH", json: { paused: !h.paused } }); void reload(); }} className="min-h-[40px] text-[13px] font-semibold text-[#A7ADA7]">{h.paused ? "Retomar" : "Pausar"}</button>
              </div>
              <div className="grid grid-cols-7 gap-1" role="group" aria-label={`Semana de ${h.name}`}>
                {h.days.map((d) => (
                  <button
                    key={d.date}
                    type="button"
                    disabled={d.future || h.paused || d.auto}
                    onClick={() => mark(h, d.date, d.status)}
                    aria-label={`${fmtDateBr(d.date, { weekday: "long", day: "2-digit" })}: ${d.status === "DONE" ? "feito" : d.status === "REST" ? "descanso" : "sem registro"}${d.auto ? " (pelos seus registros)" : ""}`}
                    className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border text-[11px] disabled:opacity-60 ${d.status === "DONE" ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]" : d.status === "REST" ? "border-sky-400/60 text-sky-200" : "border-[#2C322E] text-[#A7ADA7]"}`}
                  >
                    <span className="first-letter:uppercase">{fmtDateBr(d.date, { weekday: "short" })}</span>
                    <span className="font-bold">{d.status === "DONE" ? "✓" : d.status === "REST" ? "zz" : Number(d.date.slice(8, 10))}</span>
                  </button>
                ))}
              </div>
              <p className="text-[13px] text-[#CDEF7F]">{h.message}</p>
            </Card>
          ))}
          <p className="text-[12px] text-[#A7ADA7]">Toque num dia: feito → descanso → limpar. Dias de descanso contam como cuidado, não como falha.</p>
          <NewHabit onDone={reload} />
        </>
      )}
      <DisclaimerFooter>Sem pontuação negativa nem cobranças.</DisclaimerFooter>
    </SaudeShell>
  );
}

function NewHabit({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState("CUSTOM");
  const [target, setTarget] = useState("3");
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <SectionTitle>Novo hábito</SectionTitle>
      <Card className="space-y-3">
        <SelectInput label="Tipo" value={kind} onChange={(v) => { setKind(v); if (!name) setName(HABIT_KINDS[v as keyof typeof HABIT_KINDS]); }} options={Object.entries(HABIT_KINDS).map(([value, label]) => ({ value, label }))} />
        <TextInput label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
        <SelectInput label="Meta semanal" value={target} onChange={setTarget} options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: `${n}x por semana` }))} />
        {err && <Notice tone="error">{err}</Notice>}
        <PrimaryButton disabled={name.trim().length < 2} onClick={async () => { try { await api("habitos", { method: "POST", json: { name, kind, targetPerWeek: Number(target) } }); setName(""); onDone(); } catch (e) { setErr((e as Error).message); } }}>Criar hábito</PrimaryButton>
      </Card>
    </>
  );
}
