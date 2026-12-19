"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Gift } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface ReferralData {
  referralCode: string;
  shareUrl: string;
  summary: {
    totalReferred: number;
    rewardedCount: number;
    pendingCount: number;
    rewardedTotalValue: number;
  };
  history: Array<{
    id: string;
    referredName: string;
    status: string;
    rewardValue: number;
    justification: string | null;
    createdAt: string;
  }>;
}

export default function IndicacoesPage() {
  const [data, setData] = useState<ReferralData | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/referrals", { cache: "no-store" })
      .then(async (res) => {
        if (res.ok) setData(await res.json());
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-8 text-[#F5F5F5] sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/financeiro" className="rounded-xl border border-white/10 bg-[#171717] p-2.5">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold">Programa de Indicações</h1>
            <p className="text-xs text-[#A1A1AA]">
              Convide outros profissionais e ganhe créditos promocionais após a confirmação da primeira assinatura
            </p>
          </div>
        </div>

        {!data ? (
          <div className="h-48 animate-pulse rounded-[18px] bg-[#171717]" />
        ) : (
          <div className="space-y-5">
            <Card padding="lg" className="flex flex-wrap items-center justify-between gap-4 border-[#CDFA48]/30">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#CDFA48]/15 text-[#CDFA48]">
                  <Gift className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs text-[#A1A1AA]">Seu código de indicação</p>
                  <p className="font-mono text-2xl font-bold text-[#CDFA48]">{data.referralCode}</p>
                </div>
              </div>
              <Button
                onClick={() => {
                  const full = `${window.location.origin}${data.shareUrl}`;
                  navigator.clipboard?.writeText(full);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                <Copy className="h-4 w-4" />
                {copied ? "Link copiado!" : "Copiar link"}
              </Button>
            </Card>

            <div className="grid gap-3 sm:grid-cols-3">
              <Card padding="md">
                <p className="text-xs text-[#A1A1AA]">Indicados</p>
                <p className="text-2xl font-bold">{data.summary.totalReferred}</p>
              </Card>
              <Card padding="md">
                <p className="text-xs text-[#A1A1AA]">Recompensados</p>
                <p className="text-2xl font-bold text-[#CDFA48]">{data.summary.rewardedCount}</p>
              </Card>
              <Card padding="md">
                <p className="text-xs text-[#A1A1AA]">Em aguardamento</p>
                <p className="text-2xl font-bold">{data.summary.pendingCount}</p>
              </Card>
            </div>

            <Card padding="lg" className="space-y-3">
              <h2 className="text-base font-semibold">Histórico</h2>
              {data.history.length === 0 ? (
                <p className="text-xs text-[#A1A1AA]">Nenhuma indicação registrada ainda.</p>
              ) : (
                data.history.map((h) => (
                  <div key={h.id} className="flex items-center justify-between rounded-[10px] bg-[#242424] px-3 py-2.5 text-xs">
                    <div>
                      <p className="font-medium text-[#F5F5F5]">{h.referredName}</p>
                      <p className="text-[#A1A1AA]">{h.justification ?? ""}</p>
                    </div>
                    <Badge tone={h.status === "REWARDED" ? "success" : "neutral"}>{h.status}</Badge>
                  </div>
                ))
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
