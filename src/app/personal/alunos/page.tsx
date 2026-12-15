"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Mail, Search, UserPlus } from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { TrainerAuthPrompt } from "@/components/trainer/TrainerAuthGate";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface StudentLinkRow {
  id: string;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
  student: {
    id: string;
    goal: string | null;
    weightKg: number | null;
    user: { id: string; name: string; email: string; isActive: boolean };
    workoutPlans: Array<{ id: string; name: string; version: number }>;
    workoutSessions: Array<{ id: string; finishedAt: string | null }>;
    _count: { workoutSessions: number };
  };
}

export default function PersonalStudentsPage() {
  const [students, setStudents] = useState<StudentLinkRow[]>([]);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "PAUSED" | "ARCHIVED">("ALL");

  const [panelMode, setPanelMode] = useState<"none" | "create" | "invite">("none");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [goal, setGoal] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [refreshTick, setRefreshTick] = useState(0);

  const loadStudents = useCallback(async () => {
    const sp = new URLSearchParams();
    if (query.trim()) sp.set("q", query.trim());
    if (statusFilter !== "ALL") sp.set("status", statusFilter);

    const res = await fetch(`/api/trainer/students?${sp.toString()}`, {
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) {
      setNeedsAuth(true);
      setLoading(false);
      return;
    }
    if (res.ok) {
      const json = await res.json();
      setStudents(json.students ?? []);
      setNeedsAuth(false);
    }
    setLoading(false);
  }, [query, statusFilter]);

  useEffect(() => {
    let cancelled = false;
    const sp = new URLSearchParams();
    if (query.trim()) sp.set("q", query.trim());
    if (statusFilter !== "ALL") sp.set("status", statusFilter);

    fetch(`/api/trainer/students?${sp.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          return;
        }
        if (res.ok) {
          const json = await res.json();
          if (!cancelled) {
            setStudents(json.students ?? []);
            setNeedsAuth(false);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, statusFilter, refreshTick]);

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedbackMsg(null);
    try {
      const res = await fetch("/api/trainer/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, goal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedbackMsg(data.error ?? "Erro ao cadastrar aluno.");
        return;
      }
      setFeedbackMsg(
        data.student?.temporaryPassword
          ? `Aluno cadastrado! Senha inicial: ${data.student.temporaryPassword}`
          : "Aluno vinculado ao seu ambiente com sucesso.",
      );
      setName("");
      setEmail("");
      setGoal("");
      await loadStudents();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendInvite(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedbackMsg(null);
    try {
      const res = await fetch("/api/trainer/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentName: name, email, goal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedbackMsg(data.error ?? "Erro ao gerar convite.");
        return;
      }
      setFeedbackMsg(
        `Convite gerado! Token para ativação em /ativar-conta: ${data.invite.rawToken}`,
      );
      setName("");
      setEmail("");
      setGoal("");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleStatus(studentId: string, current: "ACTIVE" | "PAUSED" | "ARCHIVED") {
    const nextStatus = current === "ACTIVE" ? "PAUSED" : "ACTIVE";
    await fetch(`/api/trainer/students/${studentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linkStatus: nextStatus }),
    });
    await loadStudents();
  }

  return (
    <TrainerShell
      title="Gerenciamento de Alunos"
      subtitle="Cadastre, convide, edite e acompanhe seus alunos com isolamento multitenant"
      action={
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => setPanelMode((m) => (m === "invite" ? "none" : "invite"))}
          >
            <Mail className="h-4 w-4" />
            Convidar
          </Button>
          <Button
            onClick={() => setPanelMode((m) => (m === "create" ? "none" : "create"))}
          >
            <UserPlus className="h-4 w-4" />
            Cadastrar aluno
          </Button>
        </div>
      }
    >
      {needsAuth && (
        <TrainerAuthPrompt onAuthenticated={() => setRefreshTick((t) => t + 1)} />
      )}

      {!needsAuth && panelMode !== "none" && (
        <Card padding="lg" className="mb-5 border-[#CDFA48]/30">
          <h2 className="text-base font-semibold text-[#F5F5F5]">
            {panelMode === "create"
              ? "Cadastrar aluno diretamente"
              : "Enviar convite de ativação (com consentimento LGPD)"}
          </h2>
          <form
            onSubmit={panelMode === "create" ? handleCreateStudent : handleSendInvite}
            className="mt-4 grid gap-3 sm:grid-cols-3"
          >
            <Input
              label="Nome completo"
              placeholder="Ex: Fernanda Lima"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              label="E-mail"
              type="email"
              placeholder="fernanda@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input
              label="Objetivo"
              placeholder="Hipertrofia / Condicionamento"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
            <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
              <Button type="submit" loading={submitting}>
                {panelMode === "create" ? "Salvar cadastro" : "Gerar convite"}
              </Button>
              {feedbackMsg && (
                <p className="text-xs text-[#CDFA48] break-all">{feedbackMsg}</p>
              )}
            </div>
          </form>
        </Card>
      )}

      {!needsAuth && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar aluno por nome ou e-mail..."
                className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#171717] pl-10 pr-4 text-sm text-[#F5F5F5] placeholder:text-[#71717A] focus:border-[#CDFA48] focus:outline-none"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto">
              {(
                [
                  { id: "ALL", label: "Todos" },
                  { id: "ACTIVE", label: "Ativos" },
                  { id: "PAUSED", label: "Pausados" },
                  { id: "ARCHIVED", label: "Desativados" },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`min-h-[42px] shrink-0 rounded-full px-4 text-xs font-semibold ${
                    statusFilter === st.id
                      ? "bg-[#CDFA48] text-[#090909]"
                      : "border border-white/10 bg-[#171717] text-[#A1A1AA]"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {[1, 2].map((i) => (
                <Card key={i} className="h-36 animate-pulse" />
              ))}
            </div>
          ) : students.length === 0 ? (
            <Card className="mt-5 p-6 text-center text-sm text-[#A1A1AA]">
              Nenhum aluno encontrado para os filtros aplicados.
            </Card>
          ) : (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {students.map((row) => {
                const st = row.student;
                const activePlan = st.workoutPlans[0];
                const lastSess = st.workoutSessions[0];
                return (
                  <Card key={row.id} padding="md" className="flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold text-[#F5F5F5]">
                            {st.user.name}
                          </h3>
                          <p className="text-xs text-[#A1A1AA]">{st.user.email}</p>
                        </div>
                        <Badge
                          tone={
                            row.status === "ACTIVE"
                              ? "success"
                              : row.status === "PAUSED"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {row.status === "ACTIVE"
                            ? "Ativo"
                            : row.status === "PAUSED"
                              ? "Pausado"
                              : "Desativado"}
                        </Badge>
                      </div>

                      <div className="mt-3 space-y-1 text-xs text-[#A1A1AA]">
                        <p>
                          <span className="text-[#F5F5F5]">Objetivo:</span>{" "}
                          {st.goal || "Não informado"}
                        </p>
                        <p>
                          <span className="text-[#F5F5F5]">Ficha ativa:</span>{" "}
                          {activePlan
                            ? `${activePlan.name} (v${activePlan.version})`
                            : "Sem ficha publicada"}
                        </p>
                        <p>
                          <span className="text-[#F5F5F5]">Treinos concluídos:</span>{" "}
                          {st._count.workoutSessions}
                          {lastSess?.finishedAt
                            ? ` · Último em ${new Date(lastSess.finishedAt).toLocaleDateString("pt-BR")}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <Link
                        href={`/personal/alunos/${st.id}`}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#242424] px-3 text-xs font-semibold text-[#F5F5F5] hover:bg-[#2c2c2c]"
                      >
                        Abrir ficha &amp; evolução
                        <ArrowRight className="h-3.5 w-3.5 text-[#CDFA48]" />
                      </Link>
                      <Button
                        variant="outline"
                        onClick={() => toggleStatus(st.id, row.status)}
                      >
                        {row.status === "ACTIVE" ? "Pausar" : "Ativar"}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </TrainerShell>
  );
}
