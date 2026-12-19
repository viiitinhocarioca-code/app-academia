"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CreditCard, ShieldCheck } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface BillingOverview {
  subscriptions: Array<{
    id: string;
    status: string;
    billingCycle: string;
    priceCentsSnapshot: number;
    currentPeriodEnd: string | null;
    plan: { name: string; slug: string; profileType: string };
    invoices: Array<{
      id: string;
      status: string;
      netAmountCents: number;
      dueDate: string;
      paidAt: string | null;
      fiscalDocumentNote: string | null;
    }>;
  }>;
  usage: {
    trainer: { activeStudents: number; limit: number | null; utilizationPct: number } | null;
    nutritionist: { activePatients: number; limit: number | null; utilizationPct: number } | null;
    merchant: { activeProducts: number; limit: number | null; utilizationPct: number } | null;
  };
  availableReferralCreditCents: number;
  fiscalNotice: string;
}

function fmtBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function FinanceiroPage() {
  const [data, setData] = useState<BillingOverview | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/billing/subscription", { cache: "no-store" });
    if (res.status === 401) {
      setErr("Faça login para consultar sua assinatura.");
      return;
    }
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function cancelSub(subscriptionId: string) {
    const res = await fetch("/api/billing/subscription", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscriptionId, reason: "Solicitado pelo cliente" }),
    });
    if (res.ok) {
      setMsg("Assinatura cancelada. Seus dados e histórico dos alunos foram preservados.");
      await load();
    }
  }

  async function reactivateSub(subscriptionId: string) {
    const res = await fetch("/api/billing/subscription", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REACTIVATE", subscriptionId }),
    });
    if (res.ok) {
      setMsg("Reativação solicitada com status PENDING_PAYMENT.");
      await load();
    }
  }

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-8 text-[#F5F5F5] sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/personal" className="rounded-xl border border-white/10 bg-[#171717] p-2.5">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold">Financeiro &amp; Assinatura</h1>
              <p className="text-xs text-[#A1A1AA]">Limites utilizados, faturas e comprovantes</p>
            </div>
          </div>
          <Link href="/planos">
            <Button>
              <CreditCard className="h-4 w-4" />
              Ver / Alterar Planos
            </Button>
          </Link>
        </div>

        {msg && <Card padding="sm" className="border-[#CDFA48]/30 text-sm text-[#CDFA48]">{msg}</Card>}
        {err && <Card padding="sm" className="border-red-400/30 text-sm text-red-300">{err}</Card>}

        {data && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              {data.usage.trainer && (
                <Card padding="md" className="space-y-2">
                  <p className="text-xs text-[#A1A1AA]">Alunos ativos (Personal)</p>
                  <p className="text-2xl font-bold">
                    {data.usage.trainer.activeStudents} / {data.usage.trainer.limit ?? "∞"}
                  </p>
                  <div className="h-2 rounded-full bg-[#242424]">
                    <div
                      className="h-2 rounded-full bg-[#CDFA48]"
                      style={{ width: `${data.usage.trainer.utilizationPct}%` }}
                    />
                  </div>
                </Card>
              )}
              {data.usage.nutritionist && (
                <Card padding="md" className="space-y-2">
                  <p className="text-xs text-[#A1A1AA]">Pacientes ativos (Nutri)</p>
                  <p className="text-2xl font-bold">
                    {data.usage.nutritionist.activePatients} / {data.usage.nutritionist.limit ?? "∞"}
                  </p>
                  <div className="h-2 rounded-full bg-[#242424]">
                    <div
                      className="h-2 rounded-full bg-[#CDFA48]"
                      style={{ width: `${data.usage.nutritionist.utilizationPct}%` }}
                    />
                  </div>
                </Card>
              )}
              <Card padding="md" className="space-y-1">
                <p className="text-xs text-[#A1A1AA]">Crédito de indicações</p>
                <p className="text-2xl font-bold text-[#CDFA48]">
                  {fmtBRL(data.availableReferralCreditCents)}
                </p>
                <Link href="/indicacoes" className="text-xs text-[#CDFA48] hover:underline">
                  Ver programa →
                </Link>
              </Card>
            </div>

            {data.subscriptions.length === 0 ? (
              <Card padding="lg" className="text-center text-sm text-[#A1A1AA]">
                Nenhuma assinatura ativa. Escolha um plano em{" "}
                <Link href="/planos" className="text-[#CDFA48] hover:underline">/planos</Link>.
              </Card>
            ) : (
              data.subscriptions.map((sub) => (
                <Card key={sub.id} padding="lg" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold">{sub.plan.name}</h2>
                        <Badge tone={sub.status === "ACTIVE" || sub.status === "TRIALING" ? "success" : "warning"}>
                          {sub.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#A1A1AA]">
                        {fmtBRL(sub.priceCentsSnapshot)} ({sub.billingCycle})
                        {sub.currentPeriodEnd ? ` · Vigência até ${sub.currentPeriodEnd.slice(0, 10)}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {sub.status === "CANCELLED" ? (
                        <Button onClick={() => reactivateSub(sub.id)}>Reativar</Button>
                      ) : (
                        <Button variant="danger" onClick={() => cancelSub(sub.id)}>
                          Cancelar renovação
                        </Button>
                      )}
                    </div>
                  </div>

                  {sub.invoices.length > 0 && (
                    <div className="space-y-2 border-t border-white/[0.08] pt-3">
                      <p className="text-xs font-semibold text-[#A1A1AA]">Histórico de cobranças</p>
                      {sub.invoices.map((inv) => (
                        <div key={inv.id} className="flex items-center justify-between rounded-[10px] bg-[#242424] px-3 py-2 text-xs">
                          <span>Venc.: {inv.dueDate.slice(0, 10)}</span>
                          <span className="font-semibold">{fmtBRL(inv.netAmountCents)}</span>
                          <Badge tone={inv.status === "PAID" ? "success" : "warning"}>{inv.status}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              ))
            )}

            <div className="flex items-start gap-2 rounded-[12px] border border-white/10 bg-[#171717] p-3 text-xs text-[#A1A1AA]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
              <span>{data.fiscalNotice}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
