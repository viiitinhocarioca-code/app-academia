"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ClipboardPlus,
  Copy,
  Droplets,
  Send,
} from "lucide-react";
import { NutritionistShell } from "@/components/layout/NutritionistShell";
import { ProBodyEvolutionCard } from "@/components/shared/ProBodyEvolutionCard";
import { ForcaProCard } from "@/components/forca/ForcaProCard";
import { RaioXCard } from "@/components/shared/RaioXCard";
import { StudentActivitiesSection } from "@/components/trainer/StudentActivitiesSection";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface PatientDetailPayload {
  student: {
    id: string;
    name: string;
    email: string;
    goal: string | null;
    weightKg: number | null;
    heightCm: number | null;
  };
  anamnesis: {
    goals: string | null;
    eatingHabits: string | null;
    dailyRoutine: string | null;
    foodPreferences: string | null;
    foodAversions: string | null;
    dietaryRestrictions: string[];
    allergies: string[];
    intolerances: string[];
    clinicalNotes: string | null;
    medicationsSupplements: string | null;
    professionalNotes: string | null;
  } | null;
  plans: Array<{
    id: string;
    name: string;
    status: string;
    version: number;
    validUntil: string | null;
    meals: Array<{ id: string; title: string; modality: string }>;
  }>;
  recentMealLogs: Array<{
    id: string;
    mealTitleSnapshot: string;
    localDate: string;
    loggedTime: string | null;
    notes: string | null;
  }>;
  hydrationGoal: { dailyTargetMl: number } | null;
}

export default function NutriPatientDetailPage() {
  const params = useParams<{ studentId: string }>();
  const studentId = params.studentId;
  const [data, setData] = useState<PatientDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [goals, setGoals] = useState("");
  const [allergies, setAllergies] = useState("");
  const [intolerances, setIntolerances] = useState("");
  const [restrictions, setRestrictions] = useState("");
  const [eatingHabits, setEatingHabits] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [hydrationMl, setHydrationMl] = useState("2500");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/nutritionist/patients/${studentId}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setErr("Paciente não encontrado ou sem permissão.");
        return;
      }
      const json = (await res.json()) as PatientDetailPayload;
      setData(json);
      setGoals(json.anamnesis?.goals ?? "");
      setAllergies((json.anamnesis?.allergies ?? []).join(", "));
      setIntolerances((json.anamnesis?.intolerances ?? []).join(", "));
      setRestrictions((json.anamnesis?.dietaryRestrictions ?? []).join(", "));
      setEatingHabits(json.anamnesis?.eatingHabits ?? "");
      setClinicalNotes(json.anamnesis?.clinicalNotes ?? "");
      setHydrationMl(String(json.hydrationGoal?.dailyTargetMl ?? 2500));
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  function splitTags(raw: string): string[] {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  async function saveAnamnesis(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(`/api/nutritionist/patients/${studentId}/anamnesis`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goals: goals || null,
          allergies: splitTags(allergies),
          intolerances: splitTags(intolerances),
          dietaryRestrictions: splitTags(restrictions),
          eatingHabits: eatingHabits || null,
          clinicalNotes: clinicalNotes || null,
        }),
      });
      if (!res.ok) {
        const j = await res.json();
        setErr(j.error ?? "Erro ao salvar anamnese.");
        return;
      }
      setMsg("Anamnese salva com sucesso.");
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function saveHydration() {
    setMsg(null);
    setErr(null);
    const res = await fetch(`/api/nutritionist/patients/${studentId}/hydration-goal`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dailyTargetMl: Number(hydrationMl) || 2500 }),
    });
    if (!res.ok) {
      const j = await res.json();
      setErr(j.error ?? "Erro ao atualizar meta hídrica.");
      return;
    }
    setMsg("Meta diária de hidratação atualizada.");
    await load();
  }

  async function publishPlan(planId: string) {
    const res = await fetch(`/api/nutritionist/plans/${planId}/publish`, {
      method: "POST",
    });
    if (res.ok) {
      setMsg("Plano alimentar publicado para o aluno.");
      await load();
    }
  }

  async function duplicatePlan(planId: string) {
    const res = await fetch(`/api/nutritionist/plans/${planId}/duplicate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetStudentId: studentId }),
    });
    if (res.ok) {
      setMsg("Plano duplicado em rascunho.");
      await load();
    }
  }

  return (
    <NutritionistShell
      title={data?.student.name ?? "Ficha do Paciente"}
      subtitle={data?.student.email}
      action={
        <div className="flex items-center gap-2">
          <Link href="/nutri/pacientes">
            <Button variant="secondary" size="md">
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </Button>
          </Link>
          <Link href={`/nutri/planos/novo?studentId=${studentId}`}>
            <Button size="md">
              <ClipboardPlus className="h-4 w-4" />
              Novo Plano
            </Button>
          </Link>
        </div>
      }
    >
      {loading || !data ? (
        <div className="h-48 animate-pulse rounded-[18px] bg-[#171717]" />
      ) : (
        <div className="space-y-6">
          <RaioXCard role="NUTRITIONIST" studentId={studentId} />
          <ForcaProCard role="NUTRITIONIST" studentId={studentId} />
          <StudentActivitiesSection
            studentId={studentId}
            endpoint={`/api/nutritionist/patients/${studentId}/atividades`}
            title="Atividades do paciente"
          />

          {msg && (
            <div className="rounded-[12px] border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-4 py-2.5 text-sm text-[#CDFA48]">
              {msg}
            </div>
          )}
          {err && (
            <div className="rounded-[12px] border border-red-400/30 bg-red-400/10 px-4 py-2.5 text-sm text-red-300">
              {err}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <Card padding="lg" className="space-y-4 lg:col-span-2">
              <h2 className="text-base font-semibold">Anamnese Nutricional</h2>
              <form onSubmit={saveAnamnesis} className="space-y-3">
                <Input
                  label="Objetivos"
                  value={goals}
                  onChange={(e) => setGoals(e.target.value)}
                  placeholder="Ex.: recomposição corporal, performance na corrida"
                />
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    label="Alergias (vírgula)"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="amendoim, glúten"
                  />
                  <Input
                    label="Intolerâncias (vírgula)"
                    value={intolerances}
                    onChange={(e) => setIntolerances(e.target.value)}
                    placeholder="lactose"
                  />
                  <Input
                    label="Restrições (vírgula)"
                    value={restrictions}
                    onChange={(e) => setRestrictions(e.target.value)}
                    placeholder="vegetariano"
                  />
                </div>
                <Input
                  label="Hábitos alimentares"
                  value={eatingHabits}
                  onChange={(e) => setEatingHabits(e.target.value)}
                />
                <Input
                  label="Observações clínicas (acesso restrito)"
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                />
                <Button type="submit" loading={saving}>
                  Salvar anamnese
                </Button>
              </form>
            </Card>

            <Card padding="lg" className="space-y-4">
              <div className="flex items-center gap-2">
                <Droplets className="h-5 w-5 text-sky-400" />
                <h2 className="text-base font-semibold">Meta Hídrica</h2>
              </div>
              <Input
                label="Meta diária (ml)"
                type="number"
                min={500}
                max={8000}
                step={100}
                value={hydrationMl}
                onChange={(e) => setHydrationMl(e.target.value)}
              />
              <Button variant="secondary" fullWidth onClick={saveHydration}>
                Atualizar meta de água
              </Button>
              <p className="text-xs text-[#A1A1AA]">
                Integrada diretamente ao módulo de Hidratação e à auditoria do paciente.
              </p>
            </Card>
          </div>

          <Card padding="lg" className="space-y-4">
            <h2 className="text-base font-semibold">Planos Alimentares</h2>
            {data.plans.length === 0 ? (
              <p className="text-sm text-[#A1A1AA]">Nenhum plano criado para este paciente.</p>
            ) : (
              <div className="space-y-3">
                {data.plans.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[#242424] px-4 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-[#F5F5F5]">{p.name}</p>
                        <Badge tone={p.status === "PUBLISHED" ? "accent" : "neutral"}>
                          {p.status} • v{p.version}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#A1A1AA]">
                        {p.meals.length} refeição(ões) • Validade: {p.validUntil ?? "Sem limite"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.status === "DRAFT" && (
                        <Button size="md" onClick={() => publishPlan(p.id)}>
                          <Send className="h-3.5 w-3.5" />
                          Publicar
                        </Button>
                      )}
                      <Button variant="secondary" size="md" onClick={() => duplicatePlan(p.id)}>
                        <Copy className="h-3.5 w-3.5" />
                        Duplicar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card padding="lg" className="space-y-3">
            <h2 className="text-base font-semibold">Registros alimentares recentes</h2>
            {data.recentMealLogs.length === 0 ? (
              <p className="text-sm text-[#A1A1AA]">Sem registros recentes.</p>
            ) : (
              <div className="space-y-2">
                {data.recentMealLogs.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between rounded-[10px] bg-[#242424] px-3.5 py-2.5 text-sm"
                  >
                    <span>{l.mealTitleSnapshot}</span>
                    <span className="text-xs text-[#A1A1AA]">
                      {l.localDate} {l.loggedTime ?? ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <ProBodyEvolutionCard role="NUTRITIONIST" studentId={studentId} />
        </div>
      )}
    </NutritionistShell>
  );
}
