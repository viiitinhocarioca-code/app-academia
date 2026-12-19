"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Heart, Search, Store, Tag } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Card } from "@/components/ui/primitives";

interface StoreProduct {
  id: string;
  merchantId: string;
  name: string;
  category: string;
  brand: string | null;
  imageUrls: string[];
  originalPriceCents: number;
  promoPriceCents: number | null;
  effectivePriceCents: number;
  isFavorite: boolean;
  merchant: { businessName: string; city: string | null; state: string | null };
}

interface StoreCoupon {
  id: string;
  merchantId: string;
  merchantName: string;
  code: string;
  discountLabel: string;
  endsAt: string;
}

const CATEGORIES = [
  { key: "", label: "Todos" },
  { key: "BOTTLES_SQUEEZES", label: "Garrafas" },
  { key: "SPORTS_APPAREL", label: "Roupas" },
  { key: "RUNNING_GEAR", label: "Corrida" },
  { key: "GYM_ACCESSORIES", label: "Acessórios" },
  { key: "SPORTS_NUTRITION", label: "Suplementos" },
];

function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function StudentStorefrontPage() {
  const [items, setItems] = useState<StoreProduct[]>([]);
  const [coupons, setCoupons] = useState<StoreCoupon[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [promoOnly, setPromoOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sp = new URLSearchParams();
    if (query.trim()) sp.set("q", query.trim());
    if (category) sp.set("category", category);
    if (promoOnly) sp.set("promoOnly", "true");
    try {
      const res = await fetch(`/api/storefront/products?${sp.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setItems(json.items ?? []);
        setCoupons(json.activeCoupons ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [query, category, promoOnly]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 150);
    return () => clearTimeout(t);
  }, [load]);

  async function toggleFav(productId: string) {
    const res = await fetch("/api/storefront/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId }),
    });
    if (res.ok) await load();
  }

  return (
    <StudentShell
      header={
        <div>
          <h1 className="text-lg font-bold text-[#F5F5F5]">Produtos & Ofertas</h1>
          <p className="text-xs text-[#A1A1AA]">
            Vitrine de parceiros verificados • Compra realizada no site da loja
          </p>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#A1A1AA]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar tênis, garrafa, roupa, acessório..."
            className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#171717] pl-10 pr-3 text-sm text-[#F5F5F5] outline-none focus:border-[#CDFA48]/60"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={`shrink-0 min-h-[36px] rounded-full border px-3 text-xs font-medium ${
                category === c.key
                  ? "border-[#CDFA48] bg-[#CDFA48] text-[#090909]"
                  : "border-white/10 bg-[#171717] text-[#A1A1AA]"
              }`}
            >
              {c.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPromoOnly((v) => !v)}
            className={`shrink-0 min-h-[36px] rounded-full border px-3 text-xs font-medium ${
              promoOnly
                ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                : "border-white/10 bg-[#171717] text-[#A1A1AA]"
            }`}
          >
            Promoções
          </button>
        </div>

        {coupons.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#CDFA48]">
              <Tag className="h-3.5 w-3.5" />
              Cupons ativos
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {coupons.map((c) => (
                <div
                  key={c.id}
                  className="shrink-0 rounded-[12px] border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-3 py-2"
                >
                  <p className="font-mono text-sm font-bold text-[#CDFA48]">{c.code}</p>
                  <p className="text-[11px] text-[#F5F5F5]">
                    {c.discountLabel} • {c.merchantName}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-48 animate-pulse rounded-[16px] bg-[#171717]" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card padding="lg" className="space-y-2 text-center">
            <Store className="mx-auto h-9 w-9 text-[#A1A1AA]" />
            <p className="text-sm text-[#A1A1AA]">
              Nenhum produto encontrado com esses filtros.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {items.map((p) => (
              <Card key={p.id} padding="sm" className="flex flex-col justify-between space-y-2">
                <div>
                  <Link href={`/app/produtos/${p.id}`} className="block">
                    {p.imageUrls[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.imageUrls[0]}
                        alt={p.name}
                        className="h-28 w-full rounded-[10px] object-cover"
                      />
                    ) : (
                      <div className="flex h-28 items-center justify-center rounded-[10px] bg-[#242424] text-[11px] text-[#A1A1AA]">
                        {p.merchant.businessName}
                      </div>
                    )}
                    <p className="mt-2 line-clamp-2 text-xs font-semibold text-[#F5F5F5]">
                      {p.name}
                    </p>
                  </Link>
                  <p className="mt-0.5 text-[10px] text-[#A1A1AA]">{p.merchant.businessName}</p>
                </div>
                <div className="flex items-end justify-between gap-1">
                  <div>
                    <p className="text-sm font-bold text-[#CDFA48]">
                      {formatBRL(p.effectivePriceCents)}
                    </p>
                    {p.promoPriceCents !== null && (
                      <Badge tone="accent" className="mt-0.5 text-[9px]">
                        OFERTA
                      </Badge>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFav(p.id)}
                    aria-label="Favoritar"
                    className="rounded-lg p-1.5 hover:bg-[#242424]"
                  >
                    <Heart
                      className={`h-4 w-4 ${p.isFavorite ? "fill-[#CDFA48] text-[#CDFA48]" : "text-[#A1A1AA]"}`}
                    />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </StudentShell>
  );
}
