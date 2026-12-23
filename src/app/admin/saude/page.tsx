"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card, Notice, Toggle } from "@/components/saude/ui";

interface Flag { key: string; label: string; enabled: boolean; infrastructureReady: boolean; effective: boolean; requires: string | null }
interface Pro { id: string; name: string; email: string; kind: string; registry: string; specialty: string | null; status: string; createdAt: string }
interface Overview {
  organizations: number;
  approvedProfessionals: number;
  pendingProfessionals: number;
  careLinks: Array<{ status: string; count: number }>;
  integrations: Array<{ provider: string; status: string; count: number }>;
  syncErrors30d: number;
  aiUsage30d: Array<{ feature: string; status: string; count: number; inputTokens: number; outputTokens: number }>;
  healthData: Array<{ provider: string; status: string; count: number }>;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/admin/saude/${path}`, { cache: "no-store", ...init, headers: { "Content-Type": "application/json" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? "Erro");
  return body as T;
}

export default function AdminSaudePage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [pros, setPros] = useState<Pro[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [o, f, p] = await Promise.all([call<Overview>("visao"), call<{ items: Flag[] }>("flags"), call<{ items: Pro[] }>("profissionais")]);
      setOverview(o);
      setFlags(f.items);
      setPros(p.items);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  return (
    <div className="min-h-dvh bg-[#101211] px-4 py-6 text-[#F3F5F1] lg:px-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[26px] font-bold">Minha saúde · administração</h1>
            <p className="text-[14px] text-[#A7ADA7]">Visão técnica. Nenhum dado clínico de paciente aparece aqui.</p>
          </div>
          <Link href="/admin" className="text-[14px] font-semibold text-[#CDEF7F]">Voltar ao admin</Link>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        {overview && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Organizações ativas", overview.organizations],
              ["Profissionais aprovados", overview.approvedProfessionals],
              ["Registros em análise", overview.pendingProfessionals],
              ["Erros de sincronização (30d)", overview.syncErrors30d],
            ].map(([l, v]) => (
              <Card key={String(l)}>
                <p className="text-[13px] text-[#A7ADA7]">{l}</p>
                <p className="text-[26px] font-bold">{v}</p>
              </Card>
            ))}
          </div>
        )}

        <section className="space-y-3">
          <h2 className="text-[20px] font-bold">Registros profissionais</h2>
          {pros.length === 0 ? <Notice>Nenhum registro.</Notice> : (
            <div className="overflow-x-auto rounded-2xl border border-[#2C322E]">
              <table className="w-full min-w-[640px] text-left text-[14px]">
                <thead className="bg-[#191D1B] text-[#A7ADA7]"><tr><th className="px-3 py-2">Nome</th><th className="px-3 py-2">Perfil</th><th className="px-3 py-2">Registro</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Ação</th></tr></thead>
                <tbody className="divide-y divide-[#2C322E]">
                  {pros.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2">{p.name}<span className="block text-[12px] text-[#A7ADA7]">{p.email}</span></td>
                      <td className="px-3 py-2">{p.kind}{p.specialty ? ` · ${p.specialty}` : ""}</td>
                      <td className="px-3 py-2">{p.registry}</td>
                      <td className="px-3 py-2">{p.status}</td>
                      <td className="px-3 py-2">
                        {p.status !== "APPROVED" && <button type="button" onClick={async () => { await call("profissionais", { method: "POST", body: JSON.stringify({ id: p.id, status: "APPROVED" }) }); void load(); }} className="mr-2 min-h-[36px] rounded-full bg-[#CDEF7F] px-3 text-[13px] font-bold text-[#101211]">Aprovar</button>}
                        {p.status !== "SUSPENDED" && <button type="button" onClick={async () => { await call("profissionais", { method: "POST", body: JSON.stringify({ id: p.id, status: "SUSPENDED" }) }); void load(); }} className="min-h-[36px] rounded-full border border-[#2C322E] px-3 text-[13px]">Suspender</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[12px] text-[#A7ADA7]">Aprove só após conferir o registro no conselho profissional. Suspender corta o acesso a todos os pacientes na hora.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-[20px] font-bold">Funcionalidades</h2>
          <Card className="divide-y divide-[#2C322E] p-0">
            {flags.map((f) => (
              <div key={f.key} className="px-4">
                <Toggle
                  label={f.label}
                  description={f.infrastructureReady ? (f.effective ? "Ativa" : "Desligada") : `Infraestrutura pendente: ${f.requires}`}
                  checked={f.enabled}
                  onChange={async (on) => { await call("flags", { method: "POST", body: JSON.stringify({ key: f.key, enabled: on }) }); void load(); }}
                />
              </div>
            ))}
          </Card>
        </section>

        {overview && (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="space-y-1">
              <p className="font-bold">Integrações</p>
              {overview.integrations.length === 0 ? <p className="text-[13px] text-[#A7ADA7]">Nenhuma conexão.</p> : overview.integrations.map((i) => <p key={`${i.provider}-${i.status}`} className="text-[13px] text-[#A7ADA7]">{i.provider} · {i.status}: {i.count}</p>)}
              {overview.healthData.map((d) => <p key={`${d.provider}-${d.status}`} className="text-[13px] text-[#A7ADA7]">Dados {d.provider} · {d.status}: {d.count}</p>)}
            </Card>
            <Card className="space-y-1">
              <p className="font-bold">Consumo de IA (30 dias)</p>
              {overview.aiUsage30d.length === 0 ? <p className="text-[13px] text-[#A7ADA7]">Sem uso.</p> : overview.aiUsage30d.map((a) => <p key={`${a.feature}-${a.status}`} className="text-[13px] text-[#A7ADA7]">{a.feature} · {a.status}: {a.count} ({a.inputTokens + a.outputTokens} tokens)</p>)}
            </Card>
            <Card className="space-y-1">
              <p className="font-bold">Vínculos profissionais</p>
              {overview.careLinks.map((l) => <p key={l.status} className="text-[13px] text-[#A7ADA7]">{l.status}: {l.count}</p>)}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
