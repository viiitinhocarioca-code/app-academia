"use client";

import React, { useEffect, useState } from "react";
import { MerchantShell } from "@/components/layout/MerchantShell";
import { Button, Card, Input } from "@/components/ui/primitives";

export default function MerchantProfilePage() {
  const [businessName, setBusinessName] = useState("");
  const [description, setDescription] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [openingHours, setOpeningHours] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/merchant/profile", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const { merchant } = await res.json();
        setBusinessName(merchant.businessName ?? "");
        setDescription(merchant.description ?? "");
        setCity(merchant.city ?? "");
        setState(merchant.state ?? "");
        setWhatsapp(merchant.whatsapp ?? "");
        setWebsiteUrl(merchant.websiteUrl ?? "");
        setInstagramUrl(merchant.instagramUrl ?? "");
        setOpeningHours(merchant.openingHours ?? "");
      })
      .catch(() => {});
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/merchant/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessName,
        description: description || null,
        city: city || null,
        state: state || null,
        whatsapp: whatsapp || null,
        websiteUrl: websiteUrl || null,
        instagramUrl: instagramUrl || null,
        openingHours: openingHours || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(json.error ?? "Erro ao atualizar perfil.");
      return;
    }
    setMsg("Dados da loja salvos com sucesso.");
  }

  return (
    <MerchantShell
      title="Perfil da Loja"
      subtitle="Informações exibidas na vitrine de produtos parceiros"
    >
      <Card padding="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Nome fantasia" required value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
            <Input label="WhatsApp" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
            <Input label="Cidade" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label="Estado" value={state} onChange={(e) => setState(e.target.value)} />
            <Input label="Site (HTTPS)" type="url" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} />
            <Input label="Instagram (HTTPS)" type="url" value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} />
          </div>
          <Input label="Horário de funcionamento" value={openingHours} onChange={(e) => setOpeningHours(e.target.value)} />
          <Input label="Descrição da loja" value={description} onChange={(e) => setDescription(e.target.value)} />
          {msg && <p className="text-sm text-[#CDFA48]">{msg}</p>}
          {err && <p className="text-sm text-red-300">{err}</p>}
          <Button type="submit" size="lg">Salvar alterações</Button>
        </form>
      </Card>
    </MerchantShell>
  );
}
