"use client";

import React, { useState } from "react";
import { CheckCircle2, QrCode } from "lucide-react";
import { MerchantShell } from "@/components/layout/MerchantShell";
import { Button, Card, Input } from "@/components/ui/primitives";

export default function ValidarBeneficioPage() {
  const [tokenCode, setTokenCode] = useState("");
  const [result, setResult] = useState<{
    benefitTitle: string;
    discountLabel: string;
    participantFirstName: string;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function handleValidate(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setResult(null);
    const res = await fetch("/api/club/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tokenCode }),
    });
    const j = await res.json();
    if (!res.ok) {
      setErr(j.error ?? "Código inválido ou já utilizado.");
      return;
    }
    setResult(j);
    setTokenCode("");
  }

  return (
    <MerchantShell
      title="Validar Benefício (QR / Código)"
      subtitle="Validação atômica de uso único — zero acesso a dados clínicos do aluno"
    >
      <Card padding="lg" className="max-w-lg space-y-4">
        <div className="flex items-center gap-2 text-[#CDFA48]">
          <QrCode className="h-5 w-5" />
          <h2 className="text-base font-semibold">Validar token do passaporte</h2>
        </div>
        <form onSubmit={handleValidate} className="space-y-3">
          <Input
            label="Código apresentado pelo aluno"
            value={tokenCode}
            onChange={(e) => setTokenCode(e.target.value.toUpperCase())}
            placeholder="BEN-XXXXXXXXXX"
            required
          />
          <Button type="submit" size="lg" fullWidth>
            Confirmar utilização
          </Button>
        </form>
        {err && <p className="text-sm text-red-300">{err}</p>}
        {result && (
          <div className="flex items-start gap-2 rounded-[12px] border border-emerald-400/30 bg-emerald-400/10 p-3 text-sm text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Benefício validado!</p>
              <p className="text-xs">
                {result.benefitTitle} ({result.discountLabel}) — Participante: {result.participantFirstName}
              </p>
            </div>
          </div>
        )}
      </Card>
    </MerchantShell>
  );
}
