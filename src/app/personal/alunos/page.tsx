"use client";

import React, { useState } from "react";
import { Search, UserPlus } from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import { DEMO_TRAINER_STUDENTS } from "@/data/demo";

export default function PersonalStudentsPage() {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [inviteOpen, setInviteOpen] = useState(false);

  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteGoal, setInviteGoal] = useState("");
  const [inviteResult, setInviteResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const filtered = DEMO_TRAINER_STUDENTS.filter((s) => {
    const matchesQuery =
      s.name.toLowerCase().includes(query.toLowerCase()) ||
      s.email.toLowerCase().includes(query.toLowerCase());
    const matchesStatus =
      statusFilter === "Todos" || s.status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setInviteResult(null);
    try {
      const res = await fetch("/api/trainer/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: inviteName,
          email: inviteEmail,
          goal: inviteGoal,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setInviteResult(
          `Convite real criado! Token de ativação: ${data.invite.rawToken}`,
        );
      } else {
        setInviteResult(
          `Modo demonstração (${data.error ?? "faça login como personal para gravar no banco"}).`,
        );
      }
      setInviteName("");
      setInviteEmail("");
      setInviteGoal("");
    } catch {
      setInviteResult("Não foi possível conectar ao servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <TrainerShell
      title="Gerenciamento de Alunos"
      subtitle="Ambiente isolado por profissional · Convites e aderência"
      action={
        <Button onClick={() => setInviteOpen((v) => !v)}>
          <UserPlus className="h-4 w-4" />
          Convidar aluno
        </Button>
      }
    >
      {inviteOpen && (
        <Card padding="lg" className="mb-5 border-[#CDFA48]/30">
          <h2 className="text-base font-semibold text-[#F5F5F5]">
            Enviar convite de ativação
          </h2>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            O aluno recebe um token único e ativa a conta mediante consentimento LGPD.
          </p>
          <form onSubmit={handleInvite} className="mt-4 grid gap-3 sm:grid-cols-3">
            <Input
              label="Nome do aluno"
              placeholder="Ex: Fernanda Lima"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              required
            />
            <Input
              label="E-mail"
              type="email"
              placeholder="fernanda@email.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
            />
            <Input
              label="Objetivo"
              placeholder="Hipertrofia"
              value={inviteGoal}
              onChange={(e) => setInviteGoal(e.target.value)}
            />
            <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
              <Button type="submit" loading={loading}>
                Gerar convite
              </Button>
              {inviteResult && (
                <p className="text-xs text-[#CDFA48] break-all">{inviteResult}</p>
              )}
            </div>
          </form>
        </Card>
      )}

      {/* Busca e filtro */}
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
          {["Todos", "Ativo", "Atenção", "Pendente"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[42px] shrink-0 rounded-full px-4 text-xs font-semibold ${
                statusFilter === st
                  ? "bg-[#CDFA48] text-[#090909]"
                  : "border border-white/10 bg-[#171717] text-[#A1A1AA]"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de alunos */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {filtered.map((student) => (
          <Card key={student.id} padding="md">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#F5F5F5]">
                  {student.name}
                </h3>
                <p className="text-xs text-[#A1A1AA]">{student.email}</p>
              </div>
              <Badge
                tone={
                  student.status === "Ativo"
                    ? "success"
                    : student.status === "Atenção"
                      ? "warning"
                      : "neutral"
                }
              >
                {student.status}
              </Badge>
            </div>

            <div className="mt-3 space-y-1 text-xs text-[#A1A1AA]">
              <p>
                <span className="text-[#F5F5F5]">Objetivo:</span> {student.goal}
              </p>
              <p>
                <span className="text-[#F5F5F5]">Ficha ativa:</span>{" "}
                {student.activePlan}
              </p>
              <p>
                <span className="text-[#F5F5F5]">Último treino:</span>{" "}
                {student.lastWorkoutLabel}
              </p>
            </div>

            {student.alertMessage && (
              <p className="mt-3 rounded-[10px] bg-amber-400/10 px-3 py-2 text-xs text-amber-300">
                {student.alertMessage}
              </p>
            )}
          </Card>
        ))}
      </div>
    </TrainerShell>
  );
}
