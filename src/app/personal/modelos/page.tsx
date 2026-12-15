"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Copy, Edit3, Play, Trash2 } from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { TrainerAuthPrompt } from "@/components/trainer/TrainerAuthGate";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface TemplateRow {
  id: string;
  name: string;
  description: string | null;
  goal: string | null;
  level: string | null;
  daysPerWeek: number;
  updatedAt: string;
}

interface StudentOption {
  student: { id: string; user: { name: string } };
}

interface PlanRow {
  id: string;
  name: string;
  status: string;
  version: number;
  student: { id: string; user: { name: string } };
  days: Array<{ label: string }>;
}

export default function PersonalTemplatesPage() {
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [selectedStudentByTemplate, setSelectedStudentByTemplate] = useState<
    Record<string, string>
  >({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);

  const loadAll = useCallback(async () => {
    const [tRes, sRes, pRes] = await Promise.all([
      fetch("/api/trainer/templates", { cache: "no-store" }),
      fetch("/api/trainer/students", { cache: "no-store" }),
      fetch("/api/trainer/plans", { cache: "no-store" }),
    ]);

    if (tRes.status === 401 || sRes.status === 401) {
      setNeedsAuth(true);
      return;
    }

    setNeedsAuth(false);
    if (tRes.ok) {
      const tj = await tRes.json();
      setTemplates(tj.templates ?? []);
    }
    if (sRes.ok) {
      const sj = await sRes.json();
      const list = (sj.students ?? []) as StudentOption[];
      setStudents(list);
    }
    if (pRes.ok) {
      const pj = await pRes.json();
      setPlans(pj.plans ?? []);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/trainer/templates", { cache: "no-store" }),
      fetch("/api/trainer/students", { cache: "no-store" }),
      fetch("/api/trainer/plans", { cache: "no-store" }),
    ]).then(async ([tRes, sRes, pRes]) => {
      if (cancelled) return;
      if (tRes.status === 401 || sRes.status === 401) {
        setNeedsAuth(true);
        return;
      }
      setNeedsAuth(false);
      if (tRes.ok) {
        const tj = await tRes.json();
        if (!cancelled) setTemplates(tj.templates ?? []);
      }
      if (sRes.ok) {
        const sj = await sRes.json();
        if (!cancelled) setStudents((sj.students ?? []) as StudentOption[]);
      }
      if (pRes.ok) {
        const pj = await pRes.json();
        if (!cancelled) setPlans(pj.plans ?? []);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function applyTemplate(templateId: string) {
    const studentId =
      selectedStudentByTemplate[templateId] ?? students[0]?.student.id;
    if (!studentId) return;
    setFeedback(null);
    const res = await fetch(`/api/trainer/templates/${templateId}/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, status: "DRAFT" }),
    });
    if (res.ok) {
      setFeedback("Modelo aplicado! Nova ficha criada como rascunho.");
      await loadAll();
    }
  }

  async function deleteTemplate(templateId: string) {
    await fetch(`/api/trainer/templates/${templateId}`, { method: "DELETE" });
    await loadAll();
  }

  async function duplicatePlan(planId: string, studentId: string) {
    setFeedback(null);
    const res = await fetch(`/api/trainer/plans/${planId}/duplicate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetStudentId: studentId }),
    });
    if (res.ok) {
      setFeedback("Ficha duplicada como novo rascunho independente!");
      await loadAll();
    }
  }

  return (
    <TrainerShell
      title="Modelos Reutilizáveis & Cópias"
      subtitle="Adapte modelos para diferentes alunos sem modificar fichas já publicadas"
      action={
        <Link
          href="/personal/fichas/nova"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[#CDFA48] px-4 text-sm font-semibold text-[#090909]"
        >
          Criar no Construtor
        </Link>
      }
    >
      {needsAuth && <TrainerAuthPrompt onAuthenticated={loadAll} />}

      {feedback && (
        <Card className="mb-4 border-[#CDFA48]/40 text-sm text-[#CDFA48]">
          {feedback}
        </Card>
      )}

      {!needsAuth && (
        <div className="space-y-6">
          <section>
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Modelos salvos ({templates.length})
            </h2>
            {templates.length === 0 ? (
              <Card className="mt-3 p-6 text-sm text-[#A1A1AA]">
                Nenhum modelo salvo ainda. No Construtor de Fichas você pode clicar em &ldquo;Salvar como Modelo&rdquo;.
              </Card>
            ) : (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {templates.map((tpl) => (
                  <Card key={tpl.id} padding="md" className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <ClipboardList className="h-4 w-4 text-[#CDFA48]" />
                          <h3 className="text-base font-semibold text-[#F5F5F5]">
                            {tpl.name}
                          </h3>
                        </div>
                        <p className="mt-1 text-xs text-[#A1A1AA]">
                          {tpl.daysPerWeek} dia(s) · {tpl.goal || "Geral"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Link
                          href={`/personal/modelos/${tpl.id}/editar`}
                          aria-label={`Editar modelo ${tpl.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[#A1A1AA] hover:bg-[#242424] hover:text-[#CDFA48]"
                        >
                          <Edit3 className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => deleteTemplate(tpl.id)}
                          aria-label={`Excluir modelo ${tpl.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[#A1A1AA] hover:bg-red-400/15 hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {students.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        <select
                          aria-label="Selecionar aluno para aplicar modelo"
                          value={
                            selectedStudentByTemplate[tpl.id] ??
                            students[0].student.id
                          }
                          onChange={(e) =>
                            setSelectedStudentByTemplate((prev) => ({
                              ...prev,
                              [tpl.id]: e.target.value,
                            }))
                          }
                          className="min-h-[42px] flex-1 rounded-[12px] border border-white/10 bg-[#090909] px-3 text-xs text-[#F5F5F5]"
                        >
                          {students.map((s) => (
                            <option key={s.student.id} value={s.student.id}>
                              {s.student.user.name}
                            </option>
                          ))}
                        </select>
                        <Button onClick={() => applyTemplate(tpl.id)}>
                          <Play className="h-3.5 w-3.5" />
                          Aplicar
                        </Button>
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Duplicar fichas existentes
            </h2>
            <div className="mt-3 space-y-2.5">
              {plans.map((p) => (
                <Card
                  key={p.id}
                  padding="sm"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#F5F5F5]">
                        {p.name}
                      </span>
                      <Badge tone={p.status === "PUBLISHED" ? "accent" : "warning"}>
                        {p.status} · v{p.version}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#A1A1AA]">
                      Aluno: {p.student.user.name} · {p.days.length} divisão(ões)
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/personal/fichas/${p.id}/editar`}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] border border-white/10 bg-[#242424] px-3 text-xs font-medium text-[#F5F5F5]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar
                    </Link>
                    <Button
                      variant="secondary"
                      onClick={() => duplicatePlan(p.id, p.student.id)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicar
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        </div>
      )}
    </TrainerShell>
  );
}
