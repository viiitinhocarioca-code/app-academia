"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, MapPin, Search } from "lucide-react";
import { Badge, Card } from "@/components/ui/primitives";

interface MarketplaceProfile {
  id: string;
  slug: string;
  modality: string;
  displayName: string;
  photoUrl: string | null;
  bio: string | null;
  specialties: string[];
  city: string | null;
  state: string | null;
  offersInPerson: boolean;
  offersOnline: boolean;
  hourlyRateCents: number | null;
  isVerified: boolean;
  isSponsored: boolean;
}

export default function ProfissionaisMarketplacePage() {
  const [profiles, setProfiles] = useState<MarketplaceProfile[]>([]);
  const [query, setQuery] = useState("");
  const [modality, setModality] = useState("");
  const [city, setCity] = useState("");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sp = new URLSearchParams();
    if (query.trim()) sp.set("q", query.trim());
    if (modality) sp.set("modality", modality);
    if (city.trim()) sp.set("city", city.trim());
    if (onlineOnly) sp.set("onlineOnly", "true");
    try {
      const res = await fetch(`/api/marketplace?${sp.toString()}`, { cache: "no-store" });
      if (res.ok) setProfiles((await res.json()).profiles ?? []);
    } finally {
      setLoading(false);
    }
  }, [query, modality, city, onlineOnly]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 150);
    return () => window.clearTimeout(id);
  }, [load]);

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-6 text-[#F5F5F5] sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex min-h-[42px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]">
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Link>
          <span className="text-xs text-[#A1A1AA]">Descoberta &amp; Contato Direto</span>
        </div>

        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Encontre profissionais ideais para você
          </h1>
          <p className="mt-1.5 text-sm text-[#A1A1AA]">
            Filtre personal trainers e nutricionistas por objetivo, cidade ou atendimento online.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#A1A1AA]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome ou especialidade..."
              className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#171717] pl-10 pr-3 text-sm text-[#F5F5F5] outline-none focus:border-[#CDFA48]/60"
            />
          </div>
          <select
            value={modality}
            onChange={(e) => setModality(e.target.value)}
            className="min-h-[46px] rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
          >
            <option value="">Todas modalidades</option>
            <option value="TRAINER">Personal Trainer</option>
            <option value="NUTRITIONIST">Nutricionista</option>
          </select>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Cidade..."
            className="min-h-[46px] rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#A1A1AA]">
          <input
            type="checkbox"
            checked={onlineOnly}
            onChange={(e) => setOnlineOnly(e.target.checked)}
            className="accent-[#CDFA48]"
          />
          Apenas atendimento online
        </label>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-[20px] bg-[#171717]" />
            ))}
          </div>
        ) : profiles.length === 0 ? (
          <Card padding="lg" className="text-center text-sm text-[#A1A1AA]">
            Nenhum profissional publicado com esses filtros ainda.
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {profiles.map((p) => (
              <Link key={p.id} href={`/profissionais/${p.slug}`}>
                <Card interactive padding="md" className="flex h-full flex-col justify-between space-y-3">
                  <div className="space-y-3">
                    {p.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.photoUrl} alt={p.displayName} className="h-44 w-full rounded-[14px] object-cover" />
                    ) : (
                      <div className="flex h-44 items-center justify-center rounded-[14px] bg-[#242424] text-4xl font-bold text-[#CDFA48]">
                        {p.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="text-base font-bold">{p.displayName}</h2>
                        {p.isVerified && (
                          <CheckCircle2 className="h-4 w-4 text-[#CDFA48]" aria-label="Profissional verificado" />
                        )}
                      </div>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-[#A1A1AA]">
                        <MapPin className="h-3.5 w-3.5" />
                        {p.city ?? "Online"} {p.state ?? ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="accent">{p.modality === "TRAINER" ? "Personal" : "Nutri"}</Badge>
                    {p.isSponsored && <Badge tone="warning">Patrocinado</Badge>}
                    {p.offersOnline && <Badge tone="neutral">Online</Badge>}
                    {p.hourlyRateCents !== null && (
                      <Badge tone="neutral">
                        {(p.hourlyRateCents / 100).toLocaleString("pt-BR", {
                          style: "currency",
                          currency: "BRL",
                        })}
                        /sessão
                      </Badge>
                    )}
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
