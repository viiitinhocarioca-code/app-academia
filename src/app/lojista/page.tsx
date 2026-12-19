"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Eye,
  Heart,
  Megaphone,
  MousePointerClick,
  Package,
  Tag,
} from "lucide-react";
import { MerchantShell } from "@/components/layout/MerchantShell";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface MerchantDashboardPayload {
  merchant: {
    id: string;
    businessName: string;
    approvalStatus: string;
    city: string | null;
    state: string | null;
  };
  metrics: {
    activeProducts: number;
    inactiveProducts: number;
    activeCoupons: number;
    activeCampaigns: number;
    views: number;
    clicks: number;
    favorites: number;
    couponCopies: number;
    notificationsSent: number;
  };
  disclaimer: string;
}

export default function MerchantDashboardPage() {
  const [data, setData] = useState<MerchantDashboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/merchant/dashboard", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          setError("Acesso restrito a lojistas aprovados.");
          return;
        }
        if (!res.ok) {
          setError("Erro ao carregar painel da loja.");
          return;
        }
        setData((await res.json()) as MerchantDashboardPayload);
      })
      .catch(() => setError("Falha de conexão."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <MerchantShell
      title={data?.merchant.businessName ?? "Painel do Lojista"}
      subtitle="Métricas reais de vitrine, cliques externos e campanhas opt-in"
      action={
        <Link href="/lojista/produtos">
          <Button size="md">
            <Package className="h-4 w-4" />
            Gerenciar produtos
          </Button>
        </Link>
      }
    >
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-[18px] bg-[#171717]" />
          ))}
        </div>
      ) : error || !data ? (
        <Card padding="lg" className="space-y-3">
          <p className="text-sm text-red-300">{error ?? "Sem dados disponíveis."}</p>
          <Link href="/login">
            <Button variant="secondary" size="md">Ir para login</Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{data.merchant.approvalStatus}</Badge>
            {(data.merchant.city || data.merchant.state) && (
              <Badge>
                {data.merchant.city ?? ""} {data.merchant.state ?? ""}
              </Badge>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card padding="md" className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Produtos ativos</span>
                <Package className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="text-3xl font-bold">{data.metrics.activeProducts}</p>
              <p className="text-xs text-[#A1A1AA]">{data.metrics.inactiveProducts} inativos/moderados</p>
            </Card>
            <Card padding="md" className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Visualizações</span>
                <Eye className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="text-3xl font-bold">{data.metrics.views}</p>
              <p className="text-xs text-[#A1A1AA]">Deduplicadas diariamente</p>
            </Card>
            <Card padding="md" className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Cliques externos</span>
                <MousePointerClick className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="text-3xl font-bold">{data.metrics.clicks}</p>
              <p className="text-xs text-[#A1A1AA]">{data.metrics.couponCopies} cópias de cupom</p>
            </Card>
            <Card padding="md" className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Favoritos</span>
                <Heart className="h-4 w-4 text-[#CDFA48]" />
              </div>
              <p className="text-3xl font-bold">{data.metrics.favorites}</p>
              <p className="text-xs text-[#A1A1AA]">
                {data.metrics.notificationsSent} avisos opt-in enviados
              </p>
            </Card>
          </div>

          <Card padding="md" className="border-amber-400/20 bg-amber-400/5 text-xs text-amber-200">
            {data.disclaimer}
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            <Link href="/lojista/cupons">
              <Card padding="lg" className="flex items-center justify-between hover:border-[#CDFA48]/40">
                <div>
                  <p className="text-sm text-[#A1A1AA]">Cupons vigentes</p>
                  <p className="text-2xl font-bold">{data.metrics.activeCoupons}</p>
                </div>
                <Tag className="h-7 w-7 text-[#CDFA48]" />
              </Card>
            </Link>
            <Link href="/lojista/campanhas">
              <Card padding="lg" className="flex items-center justify-between hover:border-[#CDFA48]/40">
                <div>
                  <p className="text-sm text-[#A1A1AA]">Campanhas ativas</p>
                  <p className="text-2xl font-bold">{data.metrics.activeCampaigns}</p>
                </div>
                <Megaphone className="h-7 w-7 text-[#CDFA48]" />
              </Card>
            </Link>
          </div>
        </div>
      )}
    </MerchantShell>
  );
}
