"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Copy, UserPlus, Users } from "lucide-react";
import { NutritionistShell } from "@/components/layout/NutritionistShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface PatientRow {
  linkId: string;
  linkStatus: string;
  studentId: string;
  name: string;
  email: string;
  goal: string | null;
  lastAccessAt: string | null;
  activePlan: { id: string; name: string; version: number; validUntil: string | null } | null;
  lastMealLogDate: string | null;
  hasRestrictions: boolean;
}

export default function NutriPatientsPage() {
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/nutritionist/patients", { cache: "no-store" });
      if (!res.ok) {
        setError("Não foi possível carregar os pacientes.");
        return;
      }
      const json = await res.json();
      setPatients(json.patients ?? json.items ?? []);
    } catch {
      setError("Falha de conexão.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function handleGenerateInvite(e: React.FormEvent) {
    e.preventDefault();
    setCreatingInvite(true);
    setInviteCode(null);
    setError(null);
    try {
      const res = await fetch("/api/professional/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modality: "NUTRITIONIST",
          email: inviteEmail.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao gerar convite.");
        return;
      }
      setInviteCode(json.invite?.inviteCode ?? "");
      setInviteEmail("");
    } finally {
      setCreatingInvite(false);
    }
  }

  return (
    <NutritionistShell
      title="Meus Pacientes"
      subtitle="Convide alunos existentes ou gerencie planos e anamneses nutricionais"
    >
      <div className="space-y-6">
        <Card padding="lg" className="space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-[#CDFA48]" />
            <h2 className="text-base font-semibold">Convidar paciente</h2>
          </div>
          <form onSubmit={handleGenerateInvite} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                label="E-mail do paciente (opcional)"
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="paciente@email.com"
              />
            </div>
            <Button type="submit" loading={creatingInvite}>
              Gerar código de vínculo
            </Button>
          </form>
          {inviteCode && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-4 py-3">
              <div>
                <p className="text-xs text-[#A1A1AA]">
                  Envie este código ao aluno (Meu Perfil → Profissionais Vinculados):
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[#CDFA48]">
                  {inviteCode}
                </p>
              </div>
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  navigator.clipboard?.writeText(inviteCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                <Copy className="h-4 w-4" />
                {copied ? "Copiado!" : "Copiar"}
              </Button>
            </div>
          )}
          {error && <p className="text-sm text-red-300">{error}</p>}
        </Card>

        {loading ? (
          <div className="h-40 animate-pulse rounded-[18px] bg-[#171717]" />
        ) : patients.length === 0 ? (
          <Card padding="lg" className="text-center">
            <Users className="mx-auto h-8 w-8 text-[#A1A1AA]" />
            <p className="mt-2 text-sm text-[#A1A1AA]">
              Nenhum paciente vinculado ainda. Gere um código de convite acima.
            </p>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {patients.map((p) => (
              <Link key={p.studentId} href={`/nutri/pacientes/${p.studentId}`}>
                <Card
                  padding="md"
                  className="h-full space-y-2 transition-colors hover:border-[#CDFA48]/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-semibold text-[#F5F5F5]">{p.name}</p>
                      <p className="text-xs text-[#A1A1AA]">{p.email}</p>
                    </div>
                    <Badge tone={p.linkStatus === "ACTIVE" ? "accent" : "neutral"}>
                      {p.linkStatus}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs text-[#A1A1AA]">
                    {p.activePlan ? (
                      <span>
                        Plano: <strong className="text-[#F5F5F5]">{p.activePlan.name}</strong> (v{p.activePlan.version})
                      </span>
                    ) : (
                      <span>Sem plano publicado</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                    <span>
                      Último registro: {p.lastMealLogDate ?? "—"}
                    </span>
                    {p.hasRestrictions && (
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Restrições/alergias
                      </span>
                    )}
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </NutritionistShell>
  );
}
