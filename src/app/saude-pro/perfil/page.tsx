"use client";

import { useState } from "react";
import { ProShell, proApi, useProResource } from "@/components/saude/pro-ui";
import { Card, ErrorState, LoadingState, Notice, PrimaryButton, SelectInput, TextInput } from "@/components/saude/ui";
import { PROFESSIONAL_KINDS, type ProfessionalKind } from "@/modules/saude/contracts";

interface Profile { id: string; kind: ProfessionalKind; registryType: string; registryNumber: string; registryState: string | null; specialty: string | null; status: string }

const STATUS: Record<string, string> = { PENDING: "Em análise", APPROVED: "Aprovado", SUSPENDED: "Suspenso" };

export default function ProProfilePage() {
  const { data, error, loading, reload } = useProResource<{ items: Profile[] }>("perfis");
  const [kind, setKind] = useState<ProfessionalKind>("DOCTOR");
  const [registryType, setRegistryType] = useState<string>(PROFESSIONAL_KINDS.DOCTOR.registry);
  const [number, setNumber] = useState("");
  const [state, setState] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  return (
    <ProShell title="Registro profissional" subtitle="Conferido pela equipe da plataforma antes de liberar o painel">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          {loading && !data ? <LoadingState /> : error ? <ErrorState error={error} onRetry={reload} /> : data!.items.length === 0 ? <Notice>Nenhum registro cadastrado.</Notice> : data!.items.map((p) => (
            <Card key={p.id}>
              <p className="text-[16px] font-bold">{PROFESSIONAL_KINDS[p.kind]?.label ?? p.kind}</p>
              <p className="text-[14px] text-[#A7ADA7]">{p.registryType} {p.registryNumber}{p.registryState ? `/${p.registryState}` : ""}{p.specialty ? ` · ${p.specialty}` : ""}</p>
              <p className={`mt-1 text-[13px] font-semibold ${p.status === "APPROVED" ? "text-[#CDEF7F]" : "text-amber-200"}`}>{STATUS[p.status] ?? p.status}</p>
            </Card>
          ))}
          <Notice>Personal trainer e nutricionista usam o cadastro profissional já existente no app.</Notice>
        </section>
        <Card className="space-y-3">
          <p className="text-[16px] font-bold">Solicitar perfil</p>
          <SelectInput label="Perfil" value={kind} onChange={(v) => { setKind(v as ProfessionalKind); setRegistryType(PROFESSIONAL_KINDS[v as ProfessionalKind].registry); }} options={Object.entries(PROFESSIONAL_KINDS).map(([value, k]) => ({ value, label: k.label }))} />
          <div className="grid grid-cols-3 gap-2">
            <TextInput label="Conselho" value={registryType} onChange={(e) => setRegistryType(e.target.value)} />
            <TextInput label="Número" value={number} onChange={(e) => setNumber(e.target.value)} />
            <TextInput label="UF" value={state} maxLength={2} onChange={(e) => setState(e.target.value.toUpperCase())} />
          </div>
          <TextInput label="Especialidade (opcional)" value={specialty} onChange={(e) => setSpecialty(e.target.value)} />
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          <PrimaryButton
            disabled={number.length < 3}
            onClick={async () => {
              try {
                await proApi("perfis", { method: "POST", json: { kind, registryType, registryNumber: number, registryState: state.length === 2 ? state : null, specialty: specialty || null } });
                setMsg({ tone: "success", text: "Enviado para análise." });
                reload();
              } catch (e) {
                setMsg({ tone: "error", text: (e as Error).message });
              }
            }}
          >
            Enviar para análise
          </PrimaryButton>
          <p className="text-[12px] text-[#A7ADA7]">A verificação do registro é manual. Assinatura de receita eletrônica não faz parte deste sistema.</p>
        </Card>
      </div>
    </ProShell>
  );
}
