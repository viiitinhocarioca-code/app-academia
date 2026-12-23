"use client";

import Link from "next/link";
import { useState } from "react";
import { Card, DisclaimerFooter, ErrorState, LoadingState, Notice, PrimaryButton, SaudeShell, SectionTitle, SelectInput, TextInput, api, fmtDateBr, useResource } from "@/components/saude/ui";
import { END_REASONS } from "@/modules/saude/contracts";
import type { TreatmentDTO } from "@/modules/saude/service";

interface Post {
  items: Array<{
    id: string;
    medicationName: string;
    endDate: string | null;
    reason: string;
    responsible: string | null;
    daysSince: number | null;
    followUp: { appointments: number; weight: { initial: number; current: number; variation: number } | null; workouts: number; runs: number; meals: number; hydrationAvgMl: number | null; sleepAvg: number | null; energyAvg: number | null; appetiteAvg: number | null; wellbeingAvg: number | null };
    maintenancePrograms: Array<{ id: string; name: string; status: string }>;
  }>;
  notice: string;
}

export default function PosTratamentoPage() {
  const post = useResource<Post>("pos-tratamento");
  const treatments = useResource<{ items: TreatmentDTO[] }>("tratamentos");
  const active = (treatments.data?.items ?? []).filter((t) => t.status !== "ENDED");
  return (
    <SaudeShell title="Pós-tratamento" subtitle="Acompanhamento depois do encerramento" active="perfil">
      {post.loading && !post.data ? <LoadingState /> : post.error ? <ErrorState error={post.error} onRetry={post.reload} /> : post.data!.items.length === 0 ? (
        <Notice>Nenhum tratamento encerrado. Quando um tratamento for encerrado conforme orientação profissional, o acompanhamento aparece aqui.</Notice>
      ) : (
        post.data!.items.map((t) => (
          <Card key={t.id} className="space-y-2">
            <p className="text-[12px] font-bold uppercase tracking-wide text-[#CDEF7F]">Encerrado{t.endDate ? ` em ${fmtDateBr(t.endDate, { day: "2-digit", month: "short", year: "numeric" })}` : ""}{t.daysSince !== null ? ` · há ${t.daysSince} dias` : ""}</p>
            <p className="text-[18px] font-bold text-[#F3F5F1]">{t.medicationName}</p>
            <p className="text-[13px] text-[#A7ADA7]">Motivo: {t.reason}{t.responsible ? ` · Responsável: ${t.responsible}` : ""}</p>
            <div className="grid grid-cols-2 gap-2 text-[13px]">
              {[
                ["Consultas desde então", t.followUp.appointments],
                ["Peso (último)", t.followUp.weight ? `${t.followUp.weight.current} kg` : "—"],
                ["Treinos", t.followUp.workouts],
                ["Corridas", t.followUp.runs],
                ["Refeições registradas", t.followUp.meals],
                ["Água (média)", t.followUp.hydrationAvgMl ? `${t.followUp.hydrationAvgMl} mL` : "—"],
                ["Sono (média)", t.followUp.sleepAvg ?? "—"],
                ["Bem-estar (média)", t.followUp.wellbeingAvg ?? "—"],
                ["Apetite (média)", t.followUp.appetiteAvg ?? "—"],
                ["Energia (média)", t.followUp.energyAvg ?? "—"],
              ].map(([l, v]) => (
                <div key={String(l)} className="rounded-xl bg-[#101211] p-2"><p className="text-[#A7ADA7]">{l}</p><p className="font-bold text-[#F3F5F1]">{v}</p></div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/app/saude/evolucao" className="text-[14px] font-semibold text-[#CDEF7F]">Ver evolução ›</Link>
              <Link href="/app/saude/programas" className="text-[14px] font-semibold text-[#CDEF7F]">{t.maintenancePrograms.length ? "Programa de manutenção ›" : "Criar programa de manutenção ›"}</Link>
            </div>
          </Card>
        ))
      )}
      {active.length > 0 && <EndForm treatments={active} onDone={() => { void post.reload(); void treatments.reload(); }} />}
      <Notice>{post.data?.notice ?? "O app não sugere interromper, reduzir ou retomar medicamentos."}</Notice>
      <DisclaimerFooter />
    </SaudeShell>
  );
}

function EndForm({ treatments, onDone }: { treatments: TreatmentDTO[]; onDone: () => void }) {
  const [id, setId] = useState(treatments[0]?.id ?? "");
  const [reason, setReason] = useState<keyof typeof END_REASONS>("COMPLETED");
  const [responsible, setResponsible] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <SectionTitle>Registrar encerramento</SectionTitle>
      <Card className="space-y-3">
        <p className="text-[13px] text-[#A7ADA7]">Use somente quando o encerramento foi orientado por quem acompanha o seu tratamento. O histórico não é apagado.</p>
        <SelectInput label="Tratamento" value={id} onChange={setId} options={treatments.map((t) => ({ value: t.id, label: t.medicationName }))} />
        <SelectInput label="Motivo registrado" value={reason} onChange={(v) => setReason(v as keyof typeof END_REASONS)} options={Object.entries(END_REASONS).map(([value, label]) => ({ value, label }))} />
        <TextInput label="Profissional responsável" value={responsible} onChange={(e) => setResponsible(e.target.value)} />
        {err && <Notice tone="error">{err}</Notice>}
        <PrimaryButton onClick={async () => { if (!window.confirm("Registrar o encerramento deste tratamento?")) return; try { await api("tratamento-encerrar", { method: "POST", json: { treatmentId: id, reason, responsible: responsible || null } }); onDone(); } catch (e) { setErr((e as Error).message); } }}>Registrar encerramento</PrimaryButton>
      </Card>
    </>
  );
}
