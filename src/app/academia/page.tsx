"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Building2, Palette, Plus, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface OrgSummary {
  role: string;
  canAccessClinicalNotes: boolean;
  organization: {
    id: string;
    name: string;
    slug: string;
    primaryColor: string;
    secondaryColor: string;
    _count: { units: number; members: number; sportEvents: number };
  };
}

export default function AcademiaWhiteLabelPage() {
  const [orgs, setOrgs] = useState<OrgSummary[]>([]);
  const [name, setName] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#CDFA48");
  const [secondaryColor, setSecondaryColor] = useState("#171717");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/organizations", { cache: "no-store" });
    if (res.status === 401) {
      setErr("Faça login para gerenciar sua academia/estúdio.");
      return;
    }
    if (res.ok) setOrgs((await res.json()).organizations ?? []);
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, primaryColor, secondaryColor }),
    });
    const j = await res.json();
    if (!res.ok) {
      setErr(j.error ?? "Erro ao criar organização.");
      return;
    }
    setName("");
    setMsg("Academia/Estúdio criado com identidade White Label inicial!");
    await load();
  }

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-8 text-[#F5F5F5] sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/personal" className="rounded-xl border border-white/10 bg-[#171717] p-2.5">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold">Academias, Estúdios &amp; White Label</h1>
            <p className="text-xs text-[#A1A1AA]">
              Multiunidades, marca própria e isolamento estrito de registros clínicos
            </p>
          </div>
        </div>

        <Card padding="lg" className="space-y-4">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-[#CDFA48]" />
            <h2 className="text-base font-semibold">Cadastrar organização</h2>
          </div>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <Input label="Nome da academia ou estúdio" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <label className="space-y-1 text-xs text-[#A1A1AA]">
              <span>Cor principal (HEX)</span>
              <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-11 w-full rounded-[12px] bg-[#242424] p-1" />
            </label>
            <label className="space-y-1 text-xs text-[#A1A1AA]">
              <span>Cor secundária (HEX)</span>
              <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="h-11 w-full rounded-[12px] bg-[#242424] p-1" />
            </label>
            <div className="flex items-end">
              <Button type="submit" fullWidth>
                <Plus className="h-4 w-4" />
                Criar
              </Button>
            </div>
          </form>
          {msg && <p className="text-sm text-[#CDFA48]">{msg}</p>}
          {err && <p className="text-sm text-red-300">{err}</p>}
        </Card>

        <div className="flex items-start gap-2 rounded-[12px] border border-white/10 bg-[#171717] p-3 text-xs text-[#A1A1AA]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
          <span>
            Gestores e proprietários visualizam apenas métricas agregadas. Nenhum acesso a prontuários clínicos é concedido automaticamente.
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {orgs.map((o) => (
            <Card key={o.organization.id} padding="md" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-4 w-4 rounded-full border border-white/20"
                    style={{ backgroundColor: o.organization.primaryColor }}
                  />
                  <Building2 className="h-4 w-4 text-[#A1A1AA]" />
                  <p className="font-semibold">{o.organization.name}</p>
                </div>
                <Badge tone="accent">{o.role}</Badge>
              </div>
              <p className="text-xs text-[#A1A1AA]">
                Slug: {o.organization.slug} · {o.organization._count.units} unidade(s) · {o.organization._count.members} membro(s)
              </p>
              <Link className="inline-block py-2 text-sm font-semibold text-[#CDFA48]" href={`/clinica/${o.organization.id}`}>Abrir clínica e agenda →</Link>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
