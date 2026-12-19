"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { MerchantShell } from "@/components/layout/MerchantShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface CampaignRow {
  id: string;
  title: string;
  description: string;
  status: string;
  sentCount: number;
  targetCategories: string[];
  endsAt: string;
}

const CATEGORIES = [
  "SPORTS_APPAREL",
  "GYM_ACCESSORIES",
  "EQUIPMENT",
  "RUNNING_GEAR",
  "BOTTLES_SQUEEZES",
  "SPORTS_NUTRITION",
  "OTHER",
];

export default function MerchantCampaignsPage() {
  const [items, setItems] = useState<CampaignRow[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [selectedCats, setSelectedCats] = useState<string[]>(["BOTTLES_SQUEEZES"]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/merchant/campaigns", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setItems(json.items ?? []);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  function toggleCat(c: string) {
    setSelectedCats((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
    );
  }

  async function handleSubmit(dispatchNow: boolean) {
    setErr(null);
    setMsg(null);
    const res = await fetch("/api/merchant/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        startsAt,
        endsAt,
        targetCategories: selectedCats,
        dispatchNow,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(json.error ?? "Erro ao criar campanha.");
      return;
    }
    setTitle("");
    setDescription("");
    setMsg(
      dispatchNow
        ? `Campanha publicada! ${json.dispatchedCount ?? 0} notificações enviadas a usuários com opt-in.`
        : "Rascunho salvo.",
    );
    await load();
  }

  return (
    <MerchantShell
      title="Campanhas Comerciais"
      subtitle="Entregues somente a usuários que aceitaram ofertas (opt-in). Zero segmentação por saúde."
    >
      <div className="space-y-6">
        <Card padding="lg" className="space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-[#CDFA48]" />
            <h2 className="text-base font-semibold">Nova campanha</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Input label="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} />
            <Input label="Início" type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            <Input label="Fim" type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs text-[#A1A1AA]">Categorias da oferta:</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => {
                const active = selectedCats.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCat(c)}
                    className={`min-h-[34px] rounded-full border px-3 text-xs font-medium ${
                      active
                        ? "border-[#CDFA48] bg-[#CDFA48]/15 text-[#CDFA48]"
                        : "border-white/10 bg-[#242424] text-[#A1A1AA]"
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>
          {msg && <p className="text-sm text-[#CDFA48]">{msg}</p>}
          {err && <p className="text-sm text-red-300">{err}</p>}
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => handleSubmit(false)}>
              Salvar rascunho
            </Button>
            <Button onClick={() => handleSubmit(true)}>
              Publicar e disparar (opt-in)
            </Button>
          </div>
        </Card>

        <div className="space-y-3">
          {items.map((c) => (
            <Card key={c.id} padding="md" className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-[#F5F5F5]">{c.title}</p>
                <p className="text-xs text-[#A1A1AA]">{c.description}</p>
                <p className="mt-1 text-[11px] text-[#A1A1AA]">
                  Enviados (opt-in): <strong className="text-[#F5F5F5]">{c.sentCount}</strong> • Até {c.endsAt.slice(0, 10)}
                </p>
              </div>
              <Badge tone={c.status === "ACTIVE" ? "accent" : "neutral"}>{c.status}</Badge>
            </Card>
          ))}
        </div>
      </div>
    </MerchantShell>
  );
}
