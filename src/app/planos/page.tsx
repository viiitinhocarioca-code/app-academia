"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Dumbbell } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface PlanItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  profileType: string;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  maxActiveStudents: number | null;
  maxActivePatients: number | null;
  maxProducts: number | null;
  trialDays: number;
  discountPercent: number;
  isPopular: boolean;
  features: string[];
}

const PROFILE_FILTERS = [
  { key: "", label: "Todos" },
  { key: "TRAINER", label: "Personal" },
  { key: "NUTRITIONIST", label: "Nutricionista" },
  { key: "MERCHANT", label: "Lojista" },
  { key: "ORGANIZATION", label: "Academias" },
  { key: "MULTI", label: "Multiprofissional" },
];

function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}

export default function PlanosPage() {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [cycle, setCycle] = useState<"MONTHLY" | "YEARLY">("MONTHLY");
  const [profileFilter, setProfileFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = profileFilter ? `?profileType=${profileFilter}` : "";
      const res = await fetch(`/api/plans${qs}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setPlans(json.plans ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [profileFilter]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-8 text-[#F5F5F5] sm:px-6">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[42px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Link>
          <div className="flex items-center gap-2">
            <Dumbbell className="h-5 w-5 text-[#CDFA48]" />
            <span className="font-bold">ApexFit Planos</span>
          </div>
        </div>

        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge tone="accent">Planos &amp; Assinaturas SaaS</Badge>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              Escolha o plano ideal para sua operação
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[#A1A1AA]">
              Valores configurados exclusivamente no painel administrativo. Alunos vinculados utilizam o aplicativo gratuitamente.
            </p>
          </div>

          {/* Toggle Mensal / Anual (Referência 1) */}
          <div className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-[#171717] px-4 py-2 text-sm">
            <button
              type="button"
              onClick={() => setCycle("MONTHLY")}
              className={cycle === "MONTHLY" ? "font-semibold text-[#F5F5F5]" : "text-[#A1A1AA]"}
            >
              Mensal
            </button>
            <button
              type="button"
              aria-label="Alternar periodicidade"
              onClick={() => setCycle((c) => (c === "MONTHLY" ? "YEARLY" : "MONTHLY"))}
              className="relative h-6 w-11 rounded-full bg-[#242424] transition-colors"
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-[#CDFA48] transition-all ${
                  cycle === "YEARLY" ? "left-5" : "left-0.5"
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => setCycle("YEARLY")}
              className={cycle === "YEARLY" ? "font-semibold text-[#CDFA48]" : "text-[#A1A1AA]"}
            >
              Anual
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {PROFILE_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setProfileFilter(f.key)}
              className={`min-h-[38px] rounded-full border px-4 text-xs font-medium transition-colors ${
                profileFilter === f.key
                  ? "border-[#CDFA48] bg-[#CDFA48] text-[#090909]"
                  : "border-white/10 bg-[#171717] text-[#A1A1AA] hover:text-[#F5F5F5]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid gap-5 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-80 animate-pulse rounded-[22px] bg-[#171717]" />
            ))}
          </div>
        ) : plans.length === 0 ? (
          <Card padding="lg" className="space-y-3 text-center">
            <h2 className="text-lg font-semibold">Nenhum plano comercial cadastrado ainda</h2>
            <p className="text-sm text-[#A1A1AA]">
              Os preços nunca são fixados no código. Um administrador pode criar planos em{" "}
              <Link href="/admin/financeiro" className="text-[#CDFA48] hover:underline">
                /admin/financeiro
              </Link>
              .
            </p>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {plans.map((plan) => {
              const priceCents =
                cycle === "YEARLY"
                  ? Math.round(plan.yearlyPriceCents / 12)
                  : plan.monthlyPriceCents;
              return (
                <div
                  key={plan.id}
                  className={`relative flex flex-col justify-between rounded-[22px] border p-6 ${
                    plan.isPopular
                      ? "border-[#CDFA48] bg-[#171717] shadow-[0_0_0_1px_rgba(205,250,72,0.2)]"
                      : "border-white/[0.1] bg-[#141414]"
                  }`}
                >
                  {plan.isPopular && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#CDFA48] px-3 py-1 text-[11px] font-bold text-[#090909]">
                      Mais Popular
                    </span>
                  )}

                  <div className="space-y-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                        {plan.profileType} · {plan.name}
                      </p>
                      <div className="mt-2 flex items-baseline gap-1">
                        <span className="text-4xl font-bold text-[#F5F5F5]">
                          {formatBRL(priceCents)}
                        </span>
                        <span className="text-xs text-[#A1A1AA]">/mês</span>
                      </div>
                      {cycle === "YEARLY" && (
                        <p className="mt-0.5 text-[11px] text-[#CDFA48]">
                          Cobrado anualmente ({formatBRL(plan.yearlyPriceCents)}/ano)
                        </p>
                      )}
                      {plan.description && (
                        <p className="mt-2 text-xs leading-relaxed text-[#A1A1AA]">
                          {plan.description}
                        </p>
                      )}
                    </div>

                    <Link href={`/checkout/${plan.slug}?cycle=${cycle}`} className="block">
                      <Button
                        fullWidth
                        size="lg"
                        variant={plan.isPopular ? "primary" : "secondary"}
                      >
                        Selecionar Plano
                      </Button>
                    </Link>

                    <div className="space-y-2 border-t border-white/[0.08] pt-4 text-xs text-[#F5F5F5]">
                      {plan.trialDays > 0 && (
                        <div className="flex items-center gap-2 text-[#CDFA48]">
                          <Check className="h-4 w-4 shrink-0" />
                          <span>{plan.trialDays} dias de avaliação gratuita</span>
                        </div>
                      )}
                      {plan.maxActiveStudents !== null && (
                        <div className="flex items-center gap-2">
                          <Check className="h-4 w-4 shrink-0 text-[#CDFA48]" />
                          <span>Até {plan.maxActiveStudents} alunos ativos</span>
                        </div>
                      )}
                      {plan.maxActivePatients !== null && (
                        <div className="flex items-center gap-2">
                          <Check className="h-4 w-4 shrink-0 text-[#CDFA48]" />
                          <span>Até {plan.maxActivePatients} pacientes ativos</span>
                        </div>
                      )}
                      {plan.maxProducts !== null && (
                        <div className="flex items-center gap-2">
                          <Check className="h-4 w-4 shrink-0 text-[#CDFA48]" />
                          <span>Até {plan.maxProducts} produtos ativos</span>
                        </div>
                      )}
                      {plan.features.map((feat, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Check className="h-4 w-4 shrink-0 text-[#CDFA48]" />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
