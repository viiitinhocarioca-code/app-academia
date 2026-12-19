"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface PreviewPayload {
  plan: {
    id: string;
    slug: string;
    name: string;
    profileType: string;
    termsText: string | null;
  };
  billingCycle: "MONTHLY" | "YEARLY";
  trialDaysEligible: number;
  pricing: {
    basePriceCents: number;
    totalDiscountCents: number;
    finalAmountCents: number;
    referralCreditAppliedCents: number;
  };
}

function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function CheckoutContent() {
  const params = useParams<{ planSlug: string }>();
  const sp = useSearchParams();
  const initialCycle = sp.get("cycle") === "YEARLY" ? "YEARLY" : "MONTHLY";

  const [cycle, setCycle] = useState<"MONTHLY" | "YEARLY">(initialCycle);
  const [paymentMethod, setPaymentMethod] = useState<"PIX" | "CREDIT_CARD" | "BOLETO">("PIX");
  const [campaignCode, setCampaignCode] = useState("");
  const [preview, setPreview] = useState<PreviewPayload | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState<{
    status: string;
    isSandbox: boolean;
    pixDemo?: string | null;
  } | null>(null);

  const loadPreview = useCallback(async () => {
    setErr(null);
    const res = await fetch("/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        planSlug: params.planSlug,
        billingCycle: cycle,
        paymentMethod,
        campaignCode: campaignCode.trim() || null,
        previewOnly: true,
      }),
    });
    if (res.status === 401) {
      setNeedsAuth(true);
      return;
    }
    const json = await res.json();
    if (!res.ok) {
      setErr(json.error ?? "Não foi possível calcular o checkout.");
      return;
    }
    setNeedsAuth(false);
    setPreview(json as PreviewPayload);
  }, [params.planSlug, cycle, paymentMethod, campaignCode]);

  useEffect(() => {
    const id = window.setTimeout(() => void loadPreview(), 0);
    return () => window.clearTimeout(id);
  }, [loadPreview]);

  async function confirmCheckout() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planSlug: params.planSlug,
          billingCycle: cycle,
          paymentMethod,
          campaignCode: campaignCode.trim() || null,
          previewOnly: false,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error ?? "Erro ao confirmar contratação.");
        return;
      }
      setConfirmed({
        status: json.subscription?.status ?? "PENDING_PAYMENT",
        isSandbox: Boolean(json.isSandbox),
        pixDemo: json.invoice?.sandboxPayloadJson?.pixCopyPasteDemo ?? null,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-8 text-[#F5F5F5]">
      <div className="mx-auto max-w-2xl space-y-6">
        <Link
          href="/planos"
          className="inline-flex min-h-[42px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar aos planos
        </Link>

        <div>
          <h1 className="text-2xl font-bold tracking-tight">Checkout de Assinatura</h1>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Preços e descontos sempre validados no servidor. Nenhum dado de cartão ou CVV é armazenado no ApexFit.
          </p>
        </div>

        {needsAuth ? (
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center gap-2 text-[#CDFA48]">
              <Lock className="h-5 w-5" />
              <p className="font-semibold">Faça login para concluir a contratação</p>
            </div>
            <Link href="/login">
              <Button size="lg" fullWidth>Entrar na conta</Button>
            </Link>
          </Card>
        ) : confirmed ? (
          <Card padding="lg" className="space-y-4 border-[#CDFA48]/30">
            <div className="flex items-center gap-2 text-[#CDFA48]">
              <CheckCircle2 className="h-6 w-6" />
              <h2 className="text-lg font-bold">Solicitação registrada</h2>
            </div>
            <p className="text-sm text-[#A1A1AA]">
              Status atual da assinatura: <strong className="text-[#F5F5F5]">{confirmed.status}</strong>.
              {confirmed.isSandbox && " (Ambiente de homologação — nenhuma cobrança real foi efetuada.)"}
            </p>
            {confirmed.pixDemo && (
              <div className="rounded-[12px] bg-[#242424] p-3 font-mono text-xs text-[#CDFA48]">
                Código Pix Homologação: {confirmed.pixDemo}
              </div>
            )}
            <Link href="/financeiro">
              <Button size="lg" fullWidth>Ir para meu Financeiro</Button>
            </Link>
          </Card>
        ) : (
          <Card padding="lg" className="space-y-5">
            {preview && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
                <div>
                  <Badge tone="accent">{preview.plan.profileType}</Badge>
                  <h2 className="mt-1.5 text-xl font-bold">{preview.plan.name}</h2>
                  {preview.trialDaysEligible > 0 && (
                    <p className="text-xs text-[#CDFA48]">
                      Elegível a {preview.trialDaysEligible} dias de avaliação gratuita
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#A1A1AA]">Total calculado no servidor</p>
                  <p className="text-3xl font-bold text-[#CDFA48]">
                    {formatBRL(preview.pricing.finalAmountCents)}
                  </p>
                  {preview.pricing.totalDiscountCents > 0 && (
                    <p className="text-xs text-emerald-400">
                      Desconto: -{formatBRL(preview.pricing.totalDiscountCents)}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs text-[#A1A1AA]">
                <span>Periodicidade</span>
                <select
                  value={cycle}
                  onChange={(e) => setCycle(e.target.value as "MONTHLY" | "YEARLY")}
                  className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                >
                  <option value="MONTHLY">Mensal</option>
                  <option value="YEARLY">Anual</option>
                </select>
              </label>

              <label className="space-y-1.5 text-xs text-[#A1A1AA]">
                <span>Forma de pagamento</span>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as "PIX" | "CREDIT_CARD" | "BOLETO")
                  }
                  className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                >
                  <option value="PIX">Pix</option>
                  <option value="CREDIT_CARD">Cartão de Crédito (via Gateway)</option>
                  <option value="BOLETO">Boleto Bancário</option>
                </select>
              </label>
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <Input
                  label="Cupom de campanha (opcional)"
                  value={campaignCode}
                  onChange={(e) => setCampaignCode(e.target.value.toUpperCase())}
                  placeholder="EX.: LANCAMENTO20"
                />
              </div>
              <div className="flex items-end">
                <Button variant="secondary" onClick={() => void loadPreview()}>
                  Aplicar
                </Button>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-[12px] border border-white/10 bg-[#242424] p-3 text-xs text-[#A1A1AA]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
              <p>
                Cancelamento transparente a qualquer momento sem fidelidade oculta. A confirmação de pagamento é processada exclusivamente via webhook autenticado do gateway (Asaas API v3 Sandbox).
              </p>
            </div>

            {err && <p className="text-sm text-red-300">{err}</p>}

            <Button size="lg" fullWidth loading={busy} onClick={confirmCheckout}>
              Confirmar contratação em homologação
            </Button>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#090909]" />}>
      <CheckoutContent />
    </Suspense>
  );
}
