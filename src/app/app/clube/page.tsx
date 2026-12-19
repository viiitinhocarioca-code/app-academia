"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Gift, QrCode, ShieldCheck, Ticket } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface PassportPayload {
  member: {
    name: string;
    memberCode: string;
    memberSince: string;
    qrSvgPaths: string[];
    qrSize: number;
  };
  redemptions: Array<{
    id: string;
    tokenCode: string;
    benefitTitle: string;
    partnerName: string;
    discountLabel: string;
    status: string;
    expiresAt: string;
    qrSvgPaths: string[];
  }>;
  privacyNotice: string;
}

interface BenefitRow {
  id: string;
  title: string;
  description: string;
  partnerName: string;
  discountLabel: string;
  benefitType: string;
  city: string | null;
  neighborhood: string | null;
  endsAt: string;
}

function QrSvg({ paths, size }: { paths: string[]; size: number }) {
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="h-36 w-36 rounded-[12px] bg-white p-2"
      aria-label="QR Code de identificação do Clube"
    >
      <path d={paths.join("")} fill="#090909" />
    </svg>
  );
}

export default function ClubeBeneficiosPage() {
  const [passport, setPassport] = useState<PassportPayload | null>(null);
  const [benefits, setBenefits] = useState<BenefitRow[]>([]);
  const [city, setCity] = useState("");
  const [needsAuth, setNeedsAuth] = useState(false);
  const [activeToken, setActiveToken] = useState<{
    tokenCode: string;
    qrSvgPaths: string[];
    qrSize: number;
  } | null>(null);

  const load = useCallback(async () => {
    const [pRes, bRes] = await Promise.all([
      fetch("/api/club/passport", { cache: "no-store" }),
      fetch(`/api/club/benefits${city ? `?city=${encodeURIComponent(city)}` : ""}`, {
        cache: "no-store",
      }),
    ]);
    if (pRes.status === 401) {
      setNeedsAuth(true);
      return;
    }
    if (pRes.ok) {
      setPassport(await pRes.json());
      setNeedsAuth(false);
    }
    if (bRes.ok) {
      setBenefits((await bRes.json()).benefits ?? []);
    }
  }, [city]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function generateToken(benefitId: string) {
    const res = await fetch("/api/club/passport", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ benefitId }),
    });
    if (res.ok) {
      const json = await res.json();
      setActiveToken(json.token);
      await load();
    }
  }

  return (
    <StudentShell
      header={
        <div>
          <h1 className="text-lg font-bold text-[#F5F5F5]">Clube de Benefícios</h1>
          <p className="text-xs text-[#A1A1AA]">Passaporte Digital &amp; vantagens locais</p>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={load} />
      ) : (
        <div className="space-y-4">
          {/* Passaporte Digital (Referência 4) */}
          {passport && (
            <Card padding="lg" className="space-y-4 border-[#CDFA48]/35 bg-gradient-to-b from-[#1a1f0e] to-[#171717] text-center">
              <div className="flex items-center justify-between text-left">
                <div>
                  <Badge tone="accent">Passaporte Digital</Badge>
                  <h2 className="mt-1.5 text-lg font-bold">{passport.member.name}</h2>
                  <p className="font-mono text-xs text-[#CDFA48]">{passport.member.memberCode}</p>
                </div>
                <QrCode className="h-6 w-6 text-[#CDFA48]" />
              </div>

              <div className="flex justify-center">
                <QrSvg
                  paths={activeToken ? activeToken.qrSvgPaths : passport.member.qrSvgPaths}
                  size={activeToken ? activeToken.qrSize : passport.member.qrSize}
                />
              </div>

              {activeToken && (
                <div className="rounded-[12px] bg-[#242424] px-3 py-2">
                  <p className="text-[11px] text-[#A1A1AA]">Token de uso único gerado:</p>
                  <p className="font-mono text-lg font-bold text-[#CDFA48]">
                    {activeToken.tokenCode}
                  </p>
                </div>
              )}

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#A1A1AA]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#CDFA48]" />
                {passport.privacyNotice}
              </p>
            </Card>
          )}

          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Filtrar benefícios por cidade..."
            className="min-h-[44px] w-full rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
          />

          <div className="space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#CDFA48]">
              <Gift className="h-4 w-4" />
              Benefícios disponíveis ({benefits.length})
            </p>
            {benefits.length === 0 ? (
              <Card padding="lg" className="text-center text-sm text-[#A1A1AA]">
                Nenhum benefício ativo cadastrado para esta região ainda.
              </Card>
            ) : (
              benefits.map((b) => (
                <Card key={b.id} padding="md" className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#F5F5F5]">{b.title}</p>
                      <p className="text-xs text-[#A1A1AA]">
                        {b.partnerName} {b.city ? `· ${b.city}` : ""}
                      </p>
                    </div>
                    <Badge tone="accent">{b.discountLabel}</Badge>
                  </div>
                  <p className="text-xs text-[#A1A1AA]">{b.description}</p>
                  <Button size="md" fullWidth onClick={() => generateToken(b.id)}>
                    <Ticket className="h-4 w-4" />
                    Gerar QR / Código de uso único
                  </Button>
                </Card>
              ))
            )}
          </div>
        </div>
      )}
    </StudentShell>
  );
}
