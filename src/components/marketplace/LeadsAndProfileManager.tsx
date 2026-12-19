"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Globe, Users } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface LeadRow {
  id: string;
  visitorName: string;
  visitorEmail: string;
  visitorPhone: string | null;
  goal: string | null;
  status: string;
  notes: string | null;
}

const LEAD_STATUSES = [
  "NEW",
  "IN_CONTACT",
  "PROPOSAL_SENT",
  "AWAITING_RESPONSE",
  "CONVERTED",
  "NOT_CONVERTED",
];

export function LeadsAndProfileManager({ modality }: { modality: "TRAINER" | "NUTRITIONIST" }) {
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [registrationCode, setRegistrationCode] = useState("");
  const [specialties, setSpecialties] = useState("");
  const [isPublished, setIsPublished] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [slug, setSlug] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [lRes, pRes] = await Promise.all([
      fetch(`/api/professional/leads?modality=${modality}`, { cache: "no-store" }),
      fetch("/api/professional/public-profile", { cache: "no-store" }),
    ]);
    if (lRes.ok) setLeads((await lRes.json()).leads ?? []);
    if (pRes.ok) {
      const profiles = (await pRes.json()).profiles ?? [];
      const mine = profiles.find((p: { modality: string }) => p.modality === modality);
      if (mine) {
        setDisplayName(mine.displayName ?? "");
        setBio(mine.bio ?? "");
        setCity(mine.city ?? "");
        setRegistrationCode(mine.registrationCode ?? "");
        setSpecialties((mine.specialties ?? []).join(", "));
        setIsPublished(Boolean(mine.isPublished));
        setSlug(mine.slug);
      }
    }
  }, [modality]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/professional/public-profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        modality,
        displayName,
        bio: bio || null,
        city: city || null,
        registrationCode: registrationCode || null,
        specialties: specialties.split(",").map((s) => s.trim()).filter(Boolean),
        isPublished,
      }),
    });
    const j = await res.json();
    if (res.ok) {
      setSlug(j.profile?.slug ?? slug);
      setMsg("Perfil público salvo! Selo de verificado é exibido somente após aprovação administrativa.");
    } else {
      setMsg(j.error ?? "Erro ao salvar perfil.");
    }
  }

  async function updateStatus(leadId: string, status: string) {
    await fetch("/api/professional/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadId, status }),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-[#CDFA48]" />
            <h2 className="text-base font-semibold">Perfil Público no Marketplace</h2>
          </div>
          {slug && isPublished && (
            <a href={`/profissionais/${slug}`} className="text-xs text-[#CDFA48] hover:underline">
              Ver página pública →
            </a>
          )}
        </div>
        <form onSubmit={saveProfile} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Nome público" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            <Input label={modality === "TRAINER" ? "CREF" : "CRN"} value={registrationCode} onChange={(e) => setRegistrationCode(e.target.value)} />
            <Input label="Cidade" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label="Especialidades (vírgula)" value={specialties} onChange={(e) => setSpecialties(e.target.value)} />
          </div>
          <Input label="Biografia / apresentação" value={bio} onChange={(e) => setBio(e.target.value)} />
          <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
            <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} className="accent-[#CDFA48]" />
            Autorizo publicar este perfil profissional no Marketplace (nenhum dado de aluno será exposto)
          </label>
          <Button type="submit">Salvar perfil público</Button>
          {msg && <p className="text-xs text-[#CDFA48]">{msg}</p>}
        </form>
      </Card>

      <Card padding="lg" className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-[#CDFA48]" />
          <h2 className="text-base font-semibold">CRM de Interessados ({leads.length})</h2>
        </div>
        {leads.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">Nenhum interessado recebido ainda.</p>
        ) : (
          leads.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#242424] px-3.5 py-3 text-xs">
              <div>
                <p className="font-semibold text-[#F5F5F5]">{l.visitorName}</p>
                <p className="text-[#A1A1AA]">{l.visitorEmail} {l.visitorPhone ? `· ${l.visitorPhone}` : ""}</p>
                {l.goal && <p className="text-[#A1A1AA]">Objetivo: {l.goal}</p>}
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={l.status === "CONVERTED" ? "success" : "accent"}>{l.status}</Badge>
                <select
                  value={l.status}
                  onChange={(e) => updateStatus(l.id, e.target.value)}
                  className="min-h-[36px] rounded-[8px] border border-white/10 bg-[#171717] px-2 text-xs text-[#F5F5F5]"
                >
                  {LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
