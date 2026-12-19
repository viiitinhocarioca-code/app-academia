"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, MapPin, Send } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface PublicProfileDetail {
  slug: string;
  modality: string;
  displayName: string;
  bio: string | null;
  specialties: string[];
  education: string | null;
  registrationCode: string | null;
  isVerified: boolean;
  city: string | null;
  state: string | null;
  offersInPerson: boolean;
  offersOnline: boolean;
  availabilityNote: string | null;
}

export default function PublicProfileDetailPage() {
  const params = useParams<{ slug: string }>();
  const [profile, setProfile] = useState<PublicProfileDetail | null>(null);
  const [visitorName, setVisitorName] = useState("");
  const [visitorEmail, setVisitorEmail] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [goal, setGoal] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/marketplace/${params.slug}`, { cache: "no-store" })
      .then(async (res) => {
        if (res.ok) setProfile((await res.json()).profile);
      })
      .catch(() => {});
  }, [params.slug]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const res = await fetch(`/api/marketplace/${params.slug}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitorName,
        visitorEmail,
        visitorPhone: visitorPhone || null,
        goal: goal || null,
        message: message || null,
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setErr(j.error ?? "Não foi possível enviar sua solicitação.");
      return;
    }
    setSent(true);
  }

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-8 text-[#F5F5F5]">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href="/profissionais" className="inline-flex min-h-[42px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]">
          <ArrowLeft className="h-4 w-4" />
          Voltar ao marketplace
        </Link>

        {!profile ? (
          <div className="h-56 animate-pulse rounded-[18px] bg-[#171717]" />
        ) : (
          <div className="space-y-6">
            <Card padding="lg" className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold">{profile.displayName}</h1>
                {profile.isVerified && (
                  <Badge tone="success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verificado
                  </Badge>
                )}
              </div>
              <p className="flex items-center gap-1.5 text-sm text-[#A1A1AA]">
                <MapPin className="h-4 w-4" />
                {profile.city ?? "Online"} {profile.state ?? ""} ·{" "}
                {profile.modality === "TRAINER" ? "Personal Trainer" : "Nutricionista"}
                {profile.registrationCode ? ` · ${profile.registrationCode}` : ""}
              </p>
              {profile.bio && <p className="text-sm leading-relaxed text-[#F5F5F5]">{profile.bio}</p>}
              {profile.specialties.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {profile.specialties.map((s) => (
                    <Badge key={s} tone="accent">{s}</Badge>
                  ))}
                </div>
              )}
            </Card>

            <Card padding="lg" className="space-y-4">
              <h2 className="text-lg font-semibold">Solicitar contato / acompanhamento</h2>
              {sent ? (
                <p className="rounded-[12px] border border-[#CDFA48]/30 bg-[#CDFA48]/10 p-4 text-sm text-[#CDFA48]">
                  Solicitação enviada! O profissional retornará pelos dados informados.
                </p>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="Seu nome" required value={visitorName} onChange={(e) => setVisitorName(e.target.value)} />
                    <Input label="Seu e-mail" type="email" required value={visitorEmail} onChange={(e) => setVisitorEmail(e.target.value)} />
                    <Input label="WhatsApp / Telefone" value={visitorPhone} onChange={(e) => setVisitorPhone(e.target.value)} />
                    <Input label="Objetivo" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Hipertrofia, corrida, saúde..." />
                  </div>
                  <Input label="Mensagem" value={message} onChange={(e) => setMessage(e.target.value)} />
                  {err && <p className="text-sm text-red-300">{err}</p>}
                  <Button type="submit" size="lg" fullWidth>
                    <Send className="h-4 w-4" />
                    Enviar solicitação
                  </Button>
                </form>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
