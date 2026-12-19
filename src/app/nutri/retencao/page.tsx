"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { NutritionistShell } from "@/components/layout/NutritionistShell";
import { Badge, Card } from "@/components/ui/primitives";

interface RetentionPayload {
  summary: {
    totalPatients: number;
    inactivePatients: number;
    patientsNeedingAttention: number;
  };
  patients: Array<{
    studentId: string;
    name: string;
    email: string;
    daysSinceAccess: number | null;
    daysSinceMeal: number | null;
    alerts: Array<{ category: string; label: string; detail: string }>;
  }>;
}

export default function NutriRetentionPage() {
  const [data, setData] = useState<RetentionPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/nutritionist/retention", { cache: "no-store" })
      .then(async (res) => {
        if (res.ok) setData((await res.json()) as RetentionPayload);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <NutritionistShell
      title="CRM de Retenção Nutricional"
      subtitle="Ausência de registro no app nunca é tratada automaticamente como abandono clínico"
    >
      {loading || !data ? (
        <div className="h-48 animate-pulse rounded-[18px] bg-[#171717]" />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card padding="md">
              <p className="text-xs text-[#A1A1AA]">Pacientes ativos</p>
              <p className="mt-1 text-2xl font-bold">{data.summary.totalPatients}</p>
            </Card>
            <Card padding="md">
              <p className="text-xs text-[#A1A1AA]">Sem acesso/registro recente</p>
              <p className="mt-1 text-2xl font-bold text-amber-300">
                {data.summary.inactivePatients}
              </p>
            </Card>
            <Card padding="md">
              <p className="text-xs text-[#A1A1AA]">Com alertas abertos</p>
              <p className="mt-1 text-2xl font-bold text-[#CDFA48]">
                {data.summary.patientsNeedingAttention}
              </p>
            </Card>
          </div>

          <div className="space-y-3">
            {data.patients.map((p) => (
              <Link key={p.studentId} href={`/nutri/pacientes/${p.studentId}`}>
                <Card padding="md" className="space-y-2 hover:border-[#CDFA48]/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#F5F5F5]">{p.name}</p>
                      <p className="text-xs text-[#A1A1AA]">
                        Último acesso: {p.daysSinceAccess === null ? "—" : `${p.daysSinceAccess}d`} • Último registro alimentar: {p.daysSinceMeal === null ? "—" : `${p.daysSinceMeal}d`}
                      </p>
                    </div>
                    {p.alerts.length === 0 ? (
                      <Badge tone="accent">
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                        Em dia
                      </Badge>
                    ) : (
                      <Badge tone="warning">
                        <AlertTriangle className="mr-1 h-3.5 w-3.5" />
                        {p.alerts.length} alerta(s)
                      </Badge>
                    )}
                  </div>
                  {p.alerts.length > 0 && (
                    <div className="space-y-1 text-xs text-[#A1A1AA]">
                      {p.alerts.map((a, i) => (
                        <p key={i}>
                          <strong className="text-[#F5F5F5]">{a.label}:</strong> {a.detail}
                        </p>
                      ))}
                    </div>
                  )}
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}
    </NutritionistShell>
  );
}
