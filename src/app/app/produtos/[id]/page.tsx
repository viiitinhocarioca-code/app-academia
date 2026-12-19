"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Copy, ExternalLink, Flag } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface ProductDetailPayload {
  product: {
    id: string;
    merchantId: string;
    name: string;
    description: string;
    brand: string | null;
    imageUrls: string[];
    originalPriceCents: number;
    promoPriceCents: number | null;
    effectivePriceCents: number;
    purchaseUrl: string;
    merchant: {
      businessName: string;
      city: string | null;
      state: string | null;
      whatsapp: string | null;
    };
  };
  coupons: Array<{
    id: string;
    code: string;
    discountLabel: string;
    campaignName: string;
    endsAt: string;
  }>;
}

function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function StudentProductDetailPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<ProductDetailPayload | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState("Informações incorretas");
  const [reportMsg, setReportMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/storefront/products/${params.id}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const json = (await res.json()) as ProductDetailPayload;
        setData(json);
        fetch("/api/storefront/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            merchantId: json.product.merchantId,
            productId: json.product.id,
            eventType: "VIEW",
          }),
        }).catch(() => {});
      })
      .catch(() => {});
  }, [params.id]);

  async function handleCopyCoupon(c: ProductDetailPayload["coupons"][number]) {
    if (!data) return;
    navigator.clipboard?.writeText(c.code);
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 2000);
    fetch("/api/storefront/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchantId: data.product.merchantId,
        productId: data.product.id,
        couponId: c.id,
        eventType: "COUPON_COPY",
      }),
    }).catch(() => {});
  }

  function handleExternalBuy() {
    if (!data) return;
    fetch("/api/storefront/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchantId: data.product.merchantId,
        productId: data.product.id,
        eventType: "CLICK",
      }),
    }).catch(() => {});
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    const res = await fetch("/api/storefront/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: data.product.id,
        reason: reportReason,
      }),
    });
    if (res.ok) {
      setShowReport(false);
      setReportMsg("Denúncia enviada para a moderação da plataforma.");
    }
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center gap-2">
          <Link href="/app/produtos" className="rounded-lg p-1.5 hover:bg-[#242424]">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="truncate text-base font-bold text-[#F5F5F5]">
            {data?.product.name ?? "Produto"}
          </h1>
        </div>
      }
    >
      {!data ? (
        <div className="h-64 animate-pulse rounded-[18px] bg-[#171717]" />
      ) : (
        <div className="space-y-4">
          {data.product.imageUrls[0] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.product.imageUrls[0]}
              alt={data.product.name}
              className="h-64 w-full rounded-[16px] object-cover"
            />
          )}

          <Card padding="lg" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{data.product.merchant.businessName}</Badge>
              {data.product.brand && <Badge tone="accent">{data.product.brand}</Badge>}
            </div>
            <h2 className="text-xl font-bold">{data.product.name}</h2>
            <p className="text-sm leading-relaxed text-[#A1A1AA]">
              {data.product.description}
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#CDFA48]">
                {formatBRL(data.product.effectivePriceCents)}
              </span>
              {data.product.promoPriceCents !== null && (
                <span className="text-sm text-[#A1A1AA] line-through">
                  {formatBRL(data.product.originalPriceCents)}
                </span>
              )}
            </div>

            {data.product.purchaseUrl.startsWith("https://") && (
              <a
                href={data.product.purchaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleExternalBuy}
                className="block pt-1"
              >
                <Button size="lg" fullWidth>
                  <ExternalLink className="h-4 w-4" />
                  Comprar no site do lojista
                </Button>
              </a>
            )}
            <p className="text-center text-[11px] text-[#A1A1AA]">
              Você será direcionado ao site externo da loja parceira. O ApexFit não processa o pagamento.
            </p>
          </Card>

          {data.coupons.length > 0 && (
            <Card padding="md" className="space-y-2.5">
              <p className="text-xs font-semibold text-[#CDFA48]">Cupons disponíveis</p>
              {data.coupons.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-[12px] bg-[#242424] px-3 py-2.5"
                >
                  <div>
                    <p className="font-mono font-bold text-[#CDFA48]">{c.code}</p>
                    <p className="text-xs text-[#A1A1AA]">
                      {c.discountLabel} • até {c.endsAt.slice(0, 10)}
                    </p>
                  </div>
                  <Button size="md" variant="secondary" onClick={() => handleCopyCoupon(c)}>
                    <Copy className="h-3.5 w-3.5" />
                    {copiedId === c.id ? "Copiado" : "Copiar"}
                  </Button>
                </div>
              ))}
            </Card>
          )}

          {reportMsg && (
            <p className="text-xs text-[#CDFA48]">{reportMsg}</p>
          )}

          {showReport ? (
            <Card padding="md" className="space-y-3">
              <form onSubmit={submitReport} className="space-y-3">
                <Input
                  label="Motivo da denúncia"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  required
                />
                <div className="flex gap-2">
                  <Button type="submit" size="md">Enviar</Button>
                  <Button type="button" variant="secondary" size="md" onClick={() => setShowReport(false)}>
                    Cancelar
                  </Button>
                </div>
              </form>
            </Card>
          ) : (
            <button
              type="button"
              onClick={() => setShowReport(true)}
              className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] hover:text-red-300"
            >
              <Flag className="h-3.5 w-3.5" />
              Reportar oferta ou anúncio
            </button>
          )}
        </div>
      )}
    </StudentShell>
  );
}
