"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Apple,
  ArrowLeft,
  CheckCircle2,
  Dumbbell,
  Store,
} from "lucide-react";
import { Button, Card, Input } from "@/components/ui/primitives";

type Modality = "TRAINER" | "NUTRITIONIST" | "MERCHANT";

const MODALITY_CARDS: Array<{
  key: Modality;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: "TRAINER",
    title: "Personal Trainer",
    description: "Gerencie alunos, prescreva fichas de musculação, corridas e retenção.",
    icon: Dumbbell,
  },
  {
    key: "NUTRITIONIST",
    title: "Nutricionista",
    description: "Anamnese, planos alimentares flexíveis, TACO, agenda e lista de compras.",
    icon: Apple,
  },
  {
    key: "MERCHANT",
    title: "Lojista Parceiro",
    description: "Vitrine de produtos reais, cupons e campanhas com opt-in explícito.",
    icon: Store,
  },
];

export default function CadastroProfissionalPage() {
  const [selected, setSelected] = useState<Modality[]>(["TRAINER"]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [cref, setCref] = useState("");
  const [crn, setCrn] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [lgpdConsent, setLgpdConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function toggleModality(m: Modality) {
    setSelected((prev) =>
      prev.includes(m) ? prev.filter((item) => item !== m) : [...prev, m],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selected.length === 0) {
      setError("Selecione pelo menos uma modalidade profissional.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register-professional", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          modalities: selected,
          cref: cref.trim() || undefined,
          crn: crn.trim() || undefined,
          businessName: businessName.trim() || undefined,
          lgpdConsent,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Não foi possível concluir o cadastro.");
        return;
      }
      setDone(true);
    } catch {
      setError("Falha de conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-8 text-[#F5F5F5]">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <Link
          href="/login"
          className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para login
        </Link>

        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Cadastro Profissional — ApexFit
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Escolha uma ou mais modalidades. Todos os perfis passam por verificação e aprovação administrativa antes da liberação do painel.
          </p>
        </div>

        {done ? (
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center gap-3 text-[#CDFA48]">
              <CheckCircle2 className="h-6 w-6" />
              <h2 className="text-lg font-semibold">Cadastro enviado para análise</h2>
            </div>
            <p className="text-sm text-[#A1A1AA]">
              Sua conta foi criada com status <strong className="text-[#F5F5F5]">PENDING</strong> nas modalidades selecionadas ({selected.join(", ")}). Assim que um administrador aprovar seu perfil, você poderá alternar entre seus painéis pelo seletor de ambiente sem precisar criar outra conta.
            </p>
            <Link href="/login">
              <Button size="lg" fullWidth>
                Ir para login
              </Button>
            </Link>
          </Card>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-3">
              <p className="text-sm font-medium text-[#F5F5F5]">
                Selecione suas modalidades (pode combinar livremente):
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                {MODALITY_CARDS.map((card) => {
                  const Icon = card.icon;
                  const active = selected.includes(card.key);
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => toggleModality(card.key)}
                      className={`flex min-h-[120px] flex-col items-start gap-2 rounded-[16px] border p-4 text-left transition-colors ${
                        active
                          ? "border-[#CDFA48] bg-[#CDFA48]/10 text-[#F5F5F5]"
                          : "border-white/10 bg-[#171717] text-[#A1A1AA] hover:border-white/25"
                      }`}
                    >
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-[10px] ${
                          active ? "bg-[#CDFA48] text-[#090909]" : "bg-[#242424] text-[#F5F5F5]"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-sm font-semibold text-[#F5F5F5]">
                        {card.title}
                      </span>
                      <span className="text-xs leading-relaxed text-[#A1A1AA]">
                        {card.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Card padding="lg" className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Nome completo"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Dra. Marina Alves"
                />
                <Input
                  label="E-mail profissional"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="contato@seuconsultorio.com"
                />
              </div>

              <Input
                label="Senha"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Mínimo 8 caracteres"
              />

              {selected.includes("TRAINER") && (
                <Input
                  label="CREF (opcional no envio)"
                  value={cref}
                  onChange={(e) => setCref(e.target.value)}
                  placeholder="000000-G/SP"
                />
              )}
              {selected.includes("NUTRITIONIST") && (
                <Input
                  label="CRN (opcional no envio)"
                  value={crn}
                  onChange={(e) => setCrn(e.target.value)}
                  placeholder="CRN-3 00000"
                />
              )}
              {selected.includes("MERCHANT") && (
                <Input
                  label="Nome fantasia da loja"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  required
                  placeholder="Pulse Fitness Store"
                />
              )}

              <label className="flex items-start gap-2.5 rounded-[12px] border border-white/10 bg-[#242424] p-3 text-xs text-[#A1A1AA]">
                <input
                  type="checkbox"
                  checked={lgpdConsent}
                  onChange={(e) => setLgpdConsent(e.target.checked)}
                  required
                  className="mt-0.5 h-4 w-4 accent-[#CDFA48]"
                />
                <span>
                  Li e concordo com os termos de privacidade e tratamento de dados pessoais conforme a LGPD.
                </span>
              </label>

              {error && (
                <div
                  role="alert"
                  className="rounded-[12px] border border-red-400/30 bg-red-400/10 px-3.5 py-2.5 text-sm text-red-300"
                >
                  {error}
                </div>
              )}

              <Button type="submit" size="lg" fullWidth loading={loading}>
                Solicitar cadastro profissional
              </Button>
            </Card>
          </form>
        )}
      </div>
    </div>
  );
}
