"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight, UserPlus } from "lucide-react";
import { Kpi, ProShell, proApi, useProResource } from "@/components/saude/pro-ui";
import { Card, ErrorState, LoadingState, Notice, PrimaryButton, SelectInput, TextInput } from "@/components/saude/ui";
import { PRO_CATEGORIES, type ProCategory } from "@/modules/saude/contracts";

interface Dashboard {
  totals: { patients: number; activeFollowUp: number; checkins: number; symptoms: number; exams: number; activeTreatments: number; withNewRecords: number; openTasks: number };
  patients: Array<{ id: string; name: string; roles: string[]; categories: ProCategory[]; newRecords: number; checkins: number; symptoms: number; exams: number; activeTreatments: number }>;
  upcoming: Array<{ id: string; studentId: string; patient: string; when: string; title: string; source: string }>;
}

const ROLE_LABEL: Record<string, string> = {
  DOCTOR: "Médico",
  RUNNING_COACH: "Assessor",
  HEALTH_PRO: "Profissional",
  FAMILY: "Familiar",
  TRAINER: "Personal",
  NUTRITIONIST: "Nutricionista",
};

export default function ProDashboardPage() {
  const [q, setQ] = useState("");
  const { data, error, loading, reload } = useProResource<Dashboard>(`painel${q ? `?q=${encodeURIComponent(q)}` : ""}`);

  return (
    <ProShell title="Painel profissional" subtitle="Pacientes que autorizaram seu acompanhamento">
      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        error.code === "NOT_A_PROFESSIONAL" ? (
          <Card className="space-y-3">
            <p className="text-[16px] font-bold">Cadastre seu registro profissional</p>
            <p className="text-[14px] text-[#A7ADA7]">O painel é liberado após a conferência do seu registro pela equipe da plataforma.</p>
            <Link href="/saude-pro/perfil" className="inline-flex min-h-[44px] items-center rounded-full bg-[#CDEF7F] px-5 font-bold text-[#101211]">
              Cadastrar registro
            </Link>
          </Card>
        ) : (
          <ErrorState error={error} onRetry={reload} />
        )
      ) : data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="Pacientes vinculados" value={data.totals.patients} />
            <Kpi label="Com acompanhamento autorizado" value={data.totals.activeFollowUp} />
            <Kpi label="Com novos registros (7 dias)" value={data.totals.withNewRecords} />
            <Kpi label="Tarefas abertas" value={data.totals.openTasks} />
            <Kpi label="Check-ins recebidos" value={data.totals.checkins} hint="últimos 7 dias" />
            <Kpi label="Sintomas relatados" value={data.totals.symptoms} hint="últimos 7 dias" />
            <Kpi label="Exames disponibilizados" value={data.totals.exams} hint="últimos 7 dias" />
            <Kpi label="Tratamentos ativos" value={data.totals.activeTreatments} />
          </div>
          <Notice>Os números contam só as categorias que cada paciente autorizou. Não há classificação automática de risco.</Notice>

          <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
            <section className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 className="text-[20px] font-bold">Pacientes</h2>
                <div className="w-full max-w-xs">
                  <TextInput label="Pesquisar" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome do paciente" />
                </div>
              </div>
              {data.patients.length === 0 ? (
                <Notice>Nenhum paciente vinculado. Convide pelo e-mail da conta do paciente.</Notice>
              ) : (
                <ul className="divide-y divide-[#2C322E] overflow-hidden rounded-2xl border border-[#2C322E] bg-[#191D1B]">
                  {data.patients.map((p) => (
                    <li key={p.id}>
                      <Link href={`/saude-pro/paciente/${p.id}`} className="flex min-h-[64px] items-center gap-3 px-4 py-3 hover:bg-[#1F2421]">
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-[15px] font-bold">{p.name}</span>
                          <span className="block text-[12px] text-[#A7ADA7]">
                            {p.roles.map((r) => ROLE_LABEL[r] ?? r).join(", ")} · {p.categories.length ? `${p.categories.length} categoria(s) autorizada(s)` : "nenhuma categoria autorizada"}
                          </span>
                        </span>
                        {p.newRecords > 0 && <span className="rounded-full bg-[#CDEF7F]/15 px-2.5 py-1 text-[12px] font-semibold text-[#CDEF7F]">{p.newRecords} novos</span>}
                        <ChevronRight className="h-5 w-5 text-[#A7ADA7]" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <aside className="space-y-3">
              <h2 className="text-[20px] font-bold">Próximas consultas</h2>
              {data.upcoming.length === 0 ? (
                <Notice>Nenhuma consulta agendada.</Notice>
              ) : (
                <ul className="space-y-2">
                  {data.upcoming.map((u) => (
                    <li key={`${u.source}-${u.id}`} className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3 text-[14px]">
                      <p className="font-semibold">{u.patient}</p>
                      <p className="text-[#A7ADA7]">
                        {new Date(u.when).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {u.title}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <InviteCard onDone={reload} />
            </aside>
          </div>
        </div>
      ) : null}
    </ProShell>
  );
}

function InviteCard({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("DOCTOR");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  async function send() {
    setBusy(true);
    setMsg(null);
    try {
      await proApi("convites", { method: "POST", json: { email, role, message: null } });
      setMsg({ tone: "success", text: "Se houver uma conta com este e-mail, o convite foi enviado. Nada é liberado até o paciente aceitar." });
      setEmail("");
      onDone();
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Erro." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="space-y-3">
      <p className="flex items-center gap-2 text-[16px] font-bold">
        <UserPlus className="h-5 w-5 text-[#CDEF7F]" aria-hidden="true" /> Convidar paciente
      </p>
      <TextInput label="E-mail da conta do paciente" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <SelectInput
        label="Como"
        value={role}
        onChange={setRole}
        options={[
          { value: "DOCTOR", label: "Médico" },
          { value: "RUNNING_COACH", label: "Assessor de corrida" },
          { value: "HEALTH_PRO", label: "Profissional de saúde" },
        ]}
      />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <PrimaryButton onClick={send} loading={busy} disabled={!email}>
        Enviar convite
      </PrimaryButton>
      <p className="text-[12px] text-[#A7ADA7]">
        Personal e nutricionista usam o vínculo já existente no app. Categorias liberadas: {Object.keys(PRO_CATEGORIES).length} possíveis, todas desligadas até o aceite.
      </p>
    </Card>
  );
}
