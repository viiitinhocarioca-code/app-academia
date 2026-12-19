"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import { MerchantShell } from "@/components/layout/MerchantShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface ProductRow {
  id: string;
  name: string;
  description: string;
  category: string;
  brand: string | null;
  imageUrls: string[];
  originalPriceCents: number;
  promoPriceCents: number | null;
  purchaseUrl: string;
  isAvailable: boolean;
  moderationStatus: string;
  moderationReason: string | null;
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

function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function MerchantProductsPage() {
  const [items, setItems] = useState<ProductRow[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("BOTTLES_SQUEEZES");
  const [brand, setBrand] = useState("");
  const [price, setPrice] = useState("89.90");
  const [promoPrice, setPromoPrice] = useState("");
  const [purchaseUrl, setPurchaseUrl] = useState("https://");
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/merchant/products", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setItems(json.items ?? []);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/merchant/products/upload", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error ?? "Erro no upload da foto.");
        return;
      }
      setImageUrl(json.url);
    } finally {
      setUploading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const origCents = Math.round(Number(price.replace(",", ".")) * 100);
    const promoCents = promoPrice.trim()
      ? Math.round(Number(promoPrice.replace(",", ".")) * 100)
      : null;

    const res = await fetch("/api/merchant/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        description,
        category,
        brand: brand || null,
        imageUrls: imageUrl ? [imageUrl] : [],
        originalPriceCents: origCents,
        promoPriceCents: promoCents,
        purchaseUrl,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(json.error ?? "Não foi possível salvar o produto.");
      return;
    }
    setName("");
    setDescription("");
    setBrand("");
    setPromoPrice("");
    setImageUrl("");
    setPurchaseUrl("https://");
    setShowForm(false);
    setMsg("Produto publicado na vitrine.");
    await load();
  }

  async function handleDelete(id: string) {
    await fetch(`/api/merchant/products/${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <MerchantShell
      title="Produtos da Loja"
      subtitle="Cadastre apenas fotografias reais dos seus produtos (JPG/PNG/WebP até 5 MB)"
      action={
        <Button size="md" onClick={() => setShowForm((v) => !v)}>
          <Plus className="h-4 w-4" />
          Novo produto
        </Button>
      }
    >
      <div className="space-y-5">
        {msg && (
          <div className="rounded-[12px] border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-4 py-2.5 text-sm text-[#CDFA48]">
            {msg}
          </div>
        )}
        {err && (
          <div className="rounded-[12px] border border-red-400/30 bg-red-400/10 px-4 py-2.5 text-sm text-red-300">
            {err}
          </div>
        )}

        {showForm && (
          <Card padding="lg" className="space-y-4">
            <h2 className="text-base font-semibold">Cadastrar produto real</h2>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Nome do produto" required value={name} onChange={(e) => setName(e.target.value)} />
                <Input label="Marca" value={brand} onChange={(e) => setBrand(e.target.value)} />
                <label className="block space-y-1.5 text-xs text-[#A1A1AA]">
                  <span>Categoria</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <Input label="Link externo de compra (HTTPS)" type="url" required value={purchaseUrl} onChange={(e) => setPurchaseUrl(e.target.value)} />
                <Input label="Preço original (R$)" required value={price} onChange={(e) => setPrice(e.target.value)} />
                <Input label="Preço promocional (R$ opcional)" value={promoPrice} onChange={(e) => setPromoPrice(e.target.value)} />
              </div>

              <Input label="Descrição" required value={description} onChange={(e) => setDescription(e.target.value)} />

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-white/15 bg-[#242424] px-4 text-xs font-medium text-[#F5F5F5] hover:bg-white/10">
                  <Upload className="h-4 w-4 text-[#CDFA48]" />
                  <span>{uploading ? "Enviando foto..." : "Enviar foto real"}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleUpload} />
                </label>
                {imageUrl && (
                  <span className="text-xs text-[#CDFA48]">Foto carregada com segurança (EXIF removido).</span>
                )}
              </div>

              <Button type="submit" size="lg">Publicar produto</Button>
            </form>
          </Card>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((p) => (
            <Card key={p.id} padding="md" className="space-y-3">
              {p.imageUrls[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.imageUrls[0]}
                  alt={p.name}
                  className="h-40 w-full rounded-[12px] object-cover"
                />
              ) : (
                <div className="flex h-40 items-center justify-center rounded-[12px] bg-[#242424] text-xs text-[#A1A1AA]">
                  Sem foto cadastrada
                </div>
              )}
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-[#F5F5F5]">{p.name}</p>
                  <Badge tone={p.moderationStatus === "ACTIVE" ? "accent" : "warning"}>
                    {p.moderationStatus}
                  </Badge>
                </div>
                <p className="text-xs text-[#A1A1AA] line-clamp-2">{p.description}</p>
                <div className="flex items-baseline gap-2 pt-1">
                  <span className="text-lg font-bold text-[#CDFA48]">
                    {formatBRL(p.promoPriceCents ?? p.originalPriceCents)}
                  </span>
                  {p.promoPriceCents !== null && (
                    <span className="text-xs text-[#A1A1AA] line-through">
                      {formatBRL(p.originalPriceCents)}
                    </span>
                  )}
                </div>
                {p.moderationReason && (
                  <p className="text-xs text-red-300">Motivo: {p.moderationReason}</p>
                )}
              </div>
              <Button variant="secondary" size="md" fullWidth onClick={() => handleDelete(p.id)}>
                <Trash2 className="h-3.5 w-3.5" />
                Excluir
              </Button>
            </Card>
          ))}
        </div>
      </div>
    </MerchantShell>
  );
}
