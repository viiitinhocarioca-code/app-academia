"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Tag } from "lucide-react";
import { MerchantShell } from "@/components/layout/MerchantShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface CouponRow {
  id: string;
  campaignName: string;
  code: string;
  discountLabel: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

export default function MerchantCouponsPage() {
  const [items, setItems] = useState<CouponRow[]>([]);
  const [campaignName, setCampaignName] = useState("");
  const [code, setCode] = useState("");
  const [discountLabel, setDiscountLabel] = useState("10% OFF");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/merchant/coupons", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setItems(json.items ?? []);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const res = await fetch("/api/merchant/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        campaignName,
        code,
        discountLabel,
        startsAt,
        endsAt,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(json.error ?? "Erro ao criar cupom.");
      return;
    }
    setCampaignName("");
    setCode("");
    await load();
  }

  return (
    <MerchantShell
      title="Cupons de Desconto"
      subtitle="Cupons vencidos são desativados e removidos da vitrine automaticamente"
    >
      <div className="space-y-6">
        <Card padding="lg" className="space-y-4">
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-[#CDFA48]" />
            <h2 className="text-base font-semibold">Novo cupom</h2>
          </div>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-3">
            <Input label="Campanha" required value={campaignName} onChange={(e) => setCampaignName(e.target.value)} />
            <Input label="Código" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="APEX10" />
            <Input label="Benefício" required value={discountLabel} onChange={(e) => setDiscountLabel(e.target.value)} />
            <Input label="Início" type="date" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            <Input label="Validade final" type="date" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            <div className="flex items-end">
              <Button type="submit" fullWidth>Criar cupom</Button>
            </div>
          </form>
          {err && <p className="text-sm text-red-300">{err}</p>}
        </Card>

        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((c) => (
            <Card key={c.id} padding="md" className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-base font-bold text-[#CDFA48]">{c.code}</p>
                <p className="text-sm text-[#F5F5F5]">{c.campaignName} • {c.discountLabel}</p>
                <p className="text-xs text-[#A1A1AA]">
                  Válido até {c.endsAt.slice(0, 10)}
                </p>
              </div>
              <Badge tone={c.isActive ? "accent" : "neutral"}>
                {c.isActive ? "ATIVO" : "EXPIRADO"}
              </Badge>
            </Card>
          ))}
        </div>
      </div>
    </MerchantShell>
  );
}
