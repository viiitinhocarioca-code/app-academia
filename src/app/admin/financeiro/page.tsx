"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Plus,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface FinancePayload {
  metrics: {
    mrrCents: number;
    arrCents: number;
    activeCustomers: number;
    avgTicketCents: number;
    churnRatePct: number;
    trialConversionRatePct: number;
    receivedCents: number;
    pendingCents: number;
    overdueCents: number;
    newSubscriptions30d: number;
    cancelled30d: number;
    overdueCount: number;
  };
  revenueByModality: Record<string, number>;
  revenueByPlan: Record<string, number>;
  invoices: Array<{
    id: string;
    status: string;
    netAmountCents: number;
    dueDate: string;
    paidAt: string | null;
    subscription: {
      plan: { name: string; profileType: string };
      user: { name: string; email: string };
    };
  }>;
}

interface AdminPlanRow {
  id: string;
  slug: string;
  name: string;
  profileType: string;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  maxActiveStudents: number | null;
  maxActivePatients: number | null;
  maxProducts: number | null;
  trialDays: number;
  isPopular: boolean;
  isActive: boolean;
  _count: { subscriptions: number };
}

interface VerificationRow {
  id: string;
  displayName: string;
  modality: string;
  registrationCode: string | null;
  verificationStatus: string;
  user: { name: string; email: string };
}

function fmtBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

type Tab = "overview" | "plans" | "campaigns" | "verifications" | "funnel";

export default function AdminFinancePage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [finance, setFinance] = useState<FinancePayload | null>(null);
  const [plans, setPlans] = useState<AdminPlanRow[]>([]);
  const [verifications, setVerifications] = useState<VerificationRow[]>([]);
  const [funnelCounts, setFunnelCounts] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Form criar plano
  const [pSlug, setPSlug] = useState("");
  const [pName, setPName] = useState("");
  const [pType, setPType] = useState("TRAINER");
  const [pMonthly, setPMonthly] = useState("99.90");
  const [pYearly, setPYearly] = useState("999.00");
  const [pStudents, setPStudents] = useState("30");
  const [pTrial, setPTrial] = useState("14");
  const [pPopular, setPPopular] = useState(false);

  // Form campanha
  const [cCode, setCCode] = useState("");
  const [cName, setCName] = useState("");
  const [cPct, setCPct] = useState("20");
  const [cStart, setCStart] = useState("");
  const [cEnd, setCEnd] = useState("");

  const loadAll = useCallback(async () => {
    const [fRes, pRes, vRes, fnRes] = await Promise.all([
      fetch("/api/admin/finance", { cache: "no-store" }),
      fetch("/api/admin/plans", { cache: "no-store" }),
      fetch("/api/admin/verifications", { cache: "no-store" }),
      fetch("/api/funnel/events", { cache: "no-store" }),
    ]);
    if (fRes.status === 401 || fRes.status === 403) {
      setErr("Acesso restrito ao perfil ADMIN.");
      return;
    }
    if (fRes.ok) setFinance(await fRes.json());
    if (pRes.ok) setPlans((await pRes.json()).plans ?? []);
    if (vRes.ok) setVerifications((await vRes.json()).queue ?? []);
    if (fnRes.ok) setFunnelCounts((await fnRes.json()).counts ?? {});
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void loadAll(), 0);
    return () => window.clearTimeout(id);
  }, [loadAll]);

  async function handleCreatePlan(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/admin/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: pSlug,
        name: pName,
        profileType: pType,
        monthlyPriceCents: Math.round(Number(pMonthly.replace(",", ".")) * 100),
        yearlyPriceCents: Math.round(Number(pYearly.replace(",", ".")) * 100),
        maxActiveStudents: pType === "TRAINER" || pType === "MULTI" ? Number(pStudents) || null : null,
        maxActivePatients: pType === "NUTRITIONIST" || pType === "MULTI" ? Number(pStudents) || null : null,
        maxProducts: pType === "MERCHANT" ? Number(pStudents) || null : null,
        trialDays: Number(pTrial) || 0,
        isPopular: pPopular,
        isActive: true,
        modules: [pType],
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setErr(j.error ?? "Erro ao criar plano.");
      return;
    }
    setPSlug("");
    setPName("");
    setMsg("Plano comercial salvo e disponível em /planos.");
    await loadAll();
  }

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/admin/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: cCode,
        name: cName,
        discountPercent: Number(cPct) || null,
        startsAt: cStart,
        endsAt: cEnd,
        isActive: true,
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setErr(j.error ?? "Erro ao criar campanha.");
      return;
    }
    setCCode("");
    setCName("");
    setMsg("Campanha promocional criada.");
    await loadAll();
  }

  async function reviewVerification(profileId: string, status: "VERIFIED" | "REJECTED" | "CORRECTION_REQUESTED") {
    const res = await fetch("/api/admin/verifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profileId, status }),
    });
    if (res.ok) {
      setMsg(`Verificação atualizada para ${status}.`);
      await loadAll();
    }
  }

  const maxModVal = Math.max(
    1,
    ...Object.values(finance?.revenueByModality ?? {}),
  );

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-6 text-[#F5F5F5] sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="rounded-xl border border-white/10 bg-[#171717] p-2.5">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                Financeiro &amp; Governança SaaS
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                MRR, ARR, churn, faturamento real, planos comerciais e verificações
              </p>
            </div>
          </div>

          <a
            href="/api/admin/finance?format=csv"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[12px] border border-white/15 bg-[#171717] px-4 text-xs font-medium hover:bg-[#242424]"
          >
            <Download className="h-4 w-4 text-[#CDFA48]" />
            Exportar CSV
          </a>
        </header>

        {err && (
          <Card padding="md" className="border-red-400/30 bg-red-400/10 text-sm text-red-300">
            {err}
          </Card>
        )}
        {msg && (
          <Card padding="md" className="border-[#CDFA48]/30 bg-[#CDFA48]/10 text-sm text-[#CDFA48]">
            {msg}
          </Card>
        )}

        <div className="flex flex-wrap gap-2">
          {([
            ["overview", "Visão Geral (MRR/ARR)"],
            ["plans", "Planos Comerciais"],
            ["campaigns", "Campanhas / Cupons"],
            ["verifications", `Verificações (${verifications.length})`],
            ["funnel", "Funil de Conversão"],
          ] as Array<[Tab, string]>).map(([k, label]) => (
            <Button
              key={k}
              variant={tab === k ? "primary" : "secondary"}
              onClick={() => setTab(k)}
            >
              {label}
            </Button>
          ))}
        </div>

        {tab === "overview" && finance && (
          <div className="space-y-6">
            {/* KPIs principais (Referência 2) */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card padding="lg" className="space-y-1">
                <p className="text-xs text-[#A1A1AA]">MRR (Recorrente Mensal)</p>
                <p className="text-3xl font-bold text-[#CDFA48]">
                  {fmtBRL(finance.metrics.mrrCents)}
                </p>
                <p className="text-xs text-[#A1A1AA]">
                  ARR estimado: {fmtBRL(finance.metrics.arrCents)}
                </p>
              </Card>
              <Card padding="lg" className="space-y-1">
                <p className="text-xs text-[#A1A1AA]">Clientes Ativos</p>
                <p className="text-3xl font-bold">{finance.metrics.activeCustomers}</p>
                <p className="text-xs text-[#A1A1AA]">
                  Ticket médio: {fmtBRL(finance.metrics.avgTicketCents)}
                </p>
              </Card>
              <Card padding="lg" className="space-y-1">
                <p className="text-xs text-[#A1A1AA]">Churn (30 dias)</p>
                <p className="text-3xl font-bold">{finance.metrics.churnRatePct}%</p>
                <p className="text-xs text-[#A1A1AA]">
                  {finance.metrics.cancelled30d} cancelamento(s)
                </p>
              </Card>
              <Card padding="lg" className="space-y-1">
                <p className="text-xs text-[#A1A1AA]">Conversão de Trial</p>
                <p className="text-3xl font-bold">
                  {finance.metrics.trialConversionRatePct}%
                </p>
                <p className="text-xs text-[#A1A1AA]">
                  {finance.metrics.newSubscriptions30d} novas nos últimos 30d
                </p>
              </Card>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Card padding="md">
                <p className="text-xs text-[#A1A1AA]">Receita Efetivamente Recebida</p>
                <p className="mt-1 text-2xl font-bold text-emerald-400">
                  {fmtBRL(finance.metrics.receivedCents)}
                </p>
              </Card>
              <Card padding="md">
                <p className="text-xs text-[#A1A1AA]">Valores Pendentes</p>
                <p className="mt-1 text-2xl font-bold text-amber-300">
                  {fmtBRL(finance.metrics.pendingCents)}
                </p>
              </Card>
              <Card padding="md">
                <p className="text-xs text-[#A1A1AA]">Inadimplência / Atrasados</p>
                <p className="mt-1 text-2xl font-bold text-red-400">
                  {fmtBRL(finance.metrics.overdueCents)}
                </p>
              </Card>
            </div>

            {/* Gráfico de barras por modalidade */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card padding="lg" className="space-y-4">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#CDFA48]" />
                  <h2 className="text-base font-semibold">MRR por Modalidade</h2>
                </div>
                {Object.keys(finance.revenueByModality).length === 0 ? (
                  <p className="text-xs text-[#A1A1AA]">Sem assinaturas ativas ainda.</p>
                ) : (
                  <div className="space-y-3">
                    {Object.entries(finance.revenueByModality).map(([mod, val]) => (
                      <div key={mod} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>{mod}</span>
                          <span className="font-semibold text-[#CDFA48]">{fmtBRL(val)}</span>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-[#242424]">
                          <div
                            className="h-full rounded-full bg-[#CDFA48]"
                            style={{ width: `${Math.round((val / maxModVal) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card padding="lg" className="space-y-4">
                <h2 className="text-base font-semibold">Cobranças Recentes</h2>
                {finance.invoices.length === 0 ? (
                  <p className="text-xs text-[#A1A1AA]">Nenhuma fatura registrada.</p>
                ) : (
                  <div className="space-y-2">
                    {finance.invoices.slice(0, 8).map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between rounded-[10px] bg-[#242424] px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-[#F5F5F5]">{inv.subscription.user.name}</p>
                          <p className="text-[#A1A1AA]">{inv.subscription.plan.name}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold">{fmtBRL(inv.netAmountCents)}</p>
                          <Badge
                            tone={
                              inv.status === "PAID"
                                ? "success"
                                : inv.status === "PENDING"
                                  ? "warning"
                                  : "danger"
                            }
                          >
                            {inv.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        {tab === "plans" && (
          <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
            <Card padding="lg" className="space-y-3">
              <h2 className="text-base font-semibold">Criar / Editar Plano</h2>
              <form onSubmit={handleCreatePlan} className="space-y-3">
                <Input label="Slug único" required value={pSlug} onChange={(e) => setPSlug(e.target.value)} placeholder="personal-pro" />
                <Input label="Nome do plano" required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Personal Pro" />
                <label className="block space-y-1 text-xs text-[#A1A1AA]">
                  <span>Modalidade</span>
                  <select
                    value={pType}
                    onChange={(e) => setPType(e.target.value)}
                    className="min-h-[44px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                  >
                    <option value="TRAINER">Personal Trainer</option>
                    <option value="NUTRITIONIST">Nutricionista</option>
                    <option value="MERCHANT">Lojista</option>
                    <option value="ORGANIZATION">Academia / Estúdio</option>
                    <option value="MULTI">Multiprofissional</option>
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <Input label="Mensal (R$)" required value={pMonthly} onChange={(e) => setPMonthly(e.target.value)} />
                  <Input label="Anual (R$)" required value={pYearly} onChange={(e) => setPYearly(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input label="Limite ativos/prod." value={pStudents} onChange={(e) => setPStudents(e.target.value)} />
                  <Input label="Dias de Trial" value={pTrial} onChange={(e) => setPTrial(e.target.value)} />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                  <input type="checkbox" checked={pPopular} onChange={(e) => setPPopular(e.target.checked)} className="accent-[#CDFA48]" />
                  Destacar como &quot;Mais Popular&quot;
                </label>
                <Button type="submit" fullWidth>
                  <Plus className="h-4 w-4" />
                  Salvar Plano
                </Button>
              </form>
            </Card>

            <div className="space-y-3">
              {plans.map((p) => (
                <Card key={p.id} padding="md" className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{p.name}</p>
                      <Badge tone={p.isPopular ? "accent" : "neutral"}>{p.profileType}</Badge>
                    </div>
                    <p className="text-xs text-[#A1A1AA]">
                      {fmtBRL(p.monthlyPriceCents)}/mês · {fmtBRL(p.yearlyPriceCents)}/ano · Trial: {p.trialDays}d · {p._count.subscriptions} assinatura(s)
                    </p>
                  </div>
                  <Badge tone={p.isActive ? "success" : "danger"}>
                    {p.isActive ? "ATIVO" : "INATIVO"}
                  </Badge>
                </Card>
              ))}
            </div>
          </div>
        )}

        {tab === "campaigns" && (
          <Card padding="lg" className="max-w-xl space-y-3">
            <h2 className="text-base font-semibold">Nova Campanha / Cupom de Assinatura</h2>
            <form onSubmit={handleCreateCampaign} className="space-y-3">
              <Input label="Código" required value={cCode} onChange={(e) => setCCode(e.target.value.toUpperCase())} placeholder="LANCAMENTO20" />
              <Input label="Nome" required value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Desconto de lançamento" />
              <Input label="Desconto (%)" value={cPct} onChange={(e) => setCPct(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Início" type="date" required value={cStart} onChange={(e) => setCStart(e.target.value)} />
                <Input label="Fim" type="date" required value={cEnd} onChange={(e) => setCEnd(e.target.value)} />
              </div>
              <Button type="submit" fullWidth>Criar Campanha</Button>
            </form>
          </Card>
        )}

        {tab === "verifications" && (
          <Card padding="lg" className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#CDFA48]" />
              <h2 className="text-base font-semibold">Verificação de Registros Profissionais</h2>
            </div>
            {verifications.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">Nenhuma verificação pendente.</p>
            ) : (
              verifications.map((v) => (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#242424] px-3.5 py-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#F5F5F5]">{v.displayName} ({v.modality})</p>
                    <p className="text-[#A1A1AA]">
                      Registro: {v.registrationCode ?? "Não informado"} · {v.user.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={v.verificationStatus === "VERIFIED" ? "success" : "warning"}>
                      {v.verificationStatus}
                    </Badge>
                    <Button onClick={() => reviewVerification(v.id, "VERIFIED")}>
                      <CheckCircle2 className="h-4 w-4" />
                      Verificar
                    </Button>
                    <Button variant="danger" onClick={() => reviewVerification(v.id, "REJECTED")}>
                      Rejeitar
                    </Button>
                  </div>
                </div>
              ))
            )}
          </Card>
        )}

        {tab === "funnel" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Object.keys(funnelCounts).length === 0 ? (
              <Card padding="lg" className="sm:col-span-4 text-center text-sm text-[#A1A1AA]">
                Nenhum evento de funil registrado ainda.
              </Card>
            ) : (
              Object.entries(funnelCounts).map(([evt, count]) => (
                <Card key={evt} padding="md">
                  <p className="text-xs text-[#A1A1AA]">{evt}</p>
                  <p className="mt-1 text-3xl font-bold text-[#CDFA48]">{count}</p>
                </Card>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
