"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Circle } from "lucide-react";
import { Button, Card } from "@/components/ui/primitives";

interface OnboardingPayload {
  roleKey: string;
  completedCount: number;
  totalCount: number;
  percent: number;
  steps: Array<{ key: string; label: string; href: string; completed: boolean }>;
}

export default function OnboardingPage() {
  const [roleKey, setRoleKey] = useState("TRAINER");
  const [data, setData] = useState<OnboardingPayload | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/onboarding?roleKey=${roleKey}`, { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }, [roleKey]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function toggleStep(stepKey: string, completed: boolean) {
    const res = await fetch("/api/onboarding", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roleKey, stepKey, completed }),
    });
    if (res.ok) setData(await res.json());
  }

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-8 text-[#F5F5F5] sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/personal" className="rounded-xl border border-white/10 bg-[#171717] p-2.5">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold">Configuração Inicial</h1>
            <p className="text-xs text-[#A1A1AA]">Complete os primeiros passos no seu ritmo</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {["TRAINER", "NUTRITIONIST", "MERCHANT", "ORGANIZATION"].map((k) => (
            <Button key={k} variant={roleKey === k ? "primary" : "secondary"} onClick={() => setRoleKey(k)}>
              {k}
            </Button>
          ))}
        </div>

        {data && (
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span>Progresso</span>
              <strong className="text-[#CDFA48]">
                {data.completedCount}/{data.totalCount} ({data.percent}%)
              </strong>
            </div>
            <div className="h-2.5 rounded-full bg-[#242424]">
              <div className="h-2.5 rounded-full bg-[#CDFA48]" style={{ width: `${data.percent}%` }} />
            </div>

            <div className="space-y-2.5 pt-2">
              {data.steps.map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-3 rounded-[12px] bg-[#242424] px-3.5 py-3">
                  <button
                    type="button"
                    onClick={() => toggleStep(s.key, !s.completed)}
                    className="flex items-center gap-2.5 text-left text-sm"
                  >
                    {s.completed ? (
                      <CheckCircle2 className="h-5 w-5 text-[#CDFA48]" />
                    ) : (
                      <Circle className="h-5 w-5 text-[#A1A1AA]" />
                    )}
                    <span className={s.completed ? "text-[#A1A1AA] line-through" : "text-[#F5F5F5]"}>
                      {s.label}
                    </span>
                  </button>
                  <Link href={s.href} className="text-xs font-medium text-[#CDFA48] hover:underline">
                    Abrir →
                  </Link>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
