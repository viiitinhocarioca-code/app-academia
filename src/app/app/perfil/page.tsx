"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { DEMO_MODE } from "@/lib/demo";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarCheck,
  CreditCard,
  HeartPulse,
  Download,
  Droplets,
  LogOut,
  Ruler,
  Scale,
  Shield,
  ShieldCheck,
  TrendingUp,
  Trophy,
  User,
  UserCheck,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import { clearAllOfflineExecutionData } from "@/modules/execution/offline-store";
import { clearAllRoutineOfflineData } from "@/modules/routine/offline-store";

interface StudentProfileResponse {
  student: {
    id: string;
    name: string;
    email: string;
    goal: string | null;
    notes: string | null;
    memberSince: string;
  };
  trainer: {
    name: string;
    email: string;
    brandName: string | null;
    cref: string | null;
  } | null;
  stats: {
    completedWorkouts: number;
    partialWorkouts: number;
    feedbackCount: number;
  };
}

export default function StudentProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<StudentProfileResponse | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [linkedProfs, setLinkedProfs] = useState<{
    trainers: Array<{ linkId: string; id: string; name: string; brandName: string | null; status: string }>;
    nutritionists: Array<{ linkId: string; id: string; name: string; clinicName: string | null; status: string }>;
  } | null>(null);
  const [inviteCode, setInviteCode] = useState("");
  const [linkMsg, setLinkMsg] = useState<string | null>(null);
  const [linkErr, setLinkErr] = useState<string | null>(null);

  const loadLinkedProfs = useCallback(async () => {
    try {
      const res = await fetch("/api/student/professionals", { cache: "no-store" });
      if (res.ok) setLinkedProfs(await res.json());
    } catch {
      // ignora erro offline
    }
  }, []);

  async function acceptInviteCode(e: React.FormEvent) {
    e.preventDefault();
    setLinkMsg(null);
    setLinkErr(null);
    const res = await fetch("/api/student/professionals/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: inviteCode.trim() }),
    });
    const json = await res.json();
    if (!res.ok) {
      setLinkErr(json.error ?? "Código inválido ou expirado.");
      return;
    }
    setInviteCode("");
    setLinkMsg("Profissional vinculado à sua conta!");
    await loadLinkedProfs();
  }

  async function unlinkProfessional(modality: "TRAINER" | "NUTRITIONIST", linkId: string) {
    setLinkMsg(null);
    const res = await fetch("/api/student/professionals", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modality, linkId }),
    });
    if (res.ok) {
      setLinkMsg("Vínculo encerrado. Seu histórico anterior foi preservado.");
      await loadLinkedProfs();
    }
  }

  const loadProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/student/profile", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (res.ok) {
        setProfile((await res.json()) as StudentProfileResponse);
        setNeedsAuth(false);
        void loadLinkedProfs();
      }
    } finally {
      setLoading(false);
    }
  }, [loadLinkedProfs]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/profile", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          return;
        }
        if (res.ok) {
          setProfile((await res.json()) as StudentProfileResponse);
          setNeedsAuth(false);
          void loadLinkedProfs();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadLinkedProfs]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      clearAllOfflineExecutionData();
      clearAllRoutineOfflineData();
      if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({ type: "CLEAR_CACHES" });
      }
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <StudentShell
      header={<h1 className="text-lg font-bold text-[#F5F5F5]">Meu Perfil</h1>}
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={loadProfile} />
      ) : loading || !profile ? (
        <div className="space-y-3">
          <div className="h-36 animate-pulse rounded-[18px] bg-[#171717]" />
          <div className="h-28 animate-pulse rounded-[18px] bg-[#171717]" />
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#CDFA48]/15 text-[#CDFA48]">
              <User className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-[#F5F5F5]">
                {profile.student.name}
              </h2>
              <p className="truncate text-xs text-[#A1A1AA]">
                {profile.student.email}
              </p>
              {profile.student.goal && (
                <Badge tone="accent" className="mt-1.5">
                  {profile.student.goal}
                </Badge>
              )}
            </div>
          </Card>

          <div className="grid grid-cols-3 gap-2.5">
            <Card padding="sm">
              <p className="text-[11px] text-[#A1A1AA]">Concluídos</p>
              <p className="mt-1 tabular-nums text-xl font-bold text-[#CDFA48]">
                {profile.stats.completedWorkouts}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-[11px] text-[#A1A1AA]">Parciais</p>
              <p className="mt-1 tabular-nums text-xl font-bold text-[#F5F5F5]">
                {profile.stats.partialWorkouts}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-[11px] text-[#A1A1AA]">Feedbacks</p>
              <p className="mt-1 tabular-nums text-xl font-bold text-[#F5F5F5]">
                {profile.stats.feedbackCount}
              </p>
            </Card>
          </div>

          {profile.trainer && (
            <Card className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#CDFA48]">
                <UserCheck className="h-4 w-4" />
                Personal Trainer responsável
              </div>
              <p className="text-base font-semibold text-[#F5F5F5]">
                {profile.trainer.name}
              </p>
              <p className="text-xs text-[#A1A1AA]">
                {profile.trainer.brandName ?? "Prescrição personalizada"}
                {profile.trainer.cref ? ` · CREF ${profile.trainer.cref}` : ""}
              </p>
            </Card>
          )}

          <Card padding="sm" className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              <UserCheck className="h-4 w-4 text-[#CDFA48]" />
              Profissionais Vinculados
            </div>
            {(linkedProfs?.trainers ?? []).map((t) => (
              <div key={t.linkId} className="flex items-center justify-between gap-2 rounded-[10px] bg-[#242424] px-3 py-2 text-xs">
                <div>
                  <p className="font-semibold text-[#F5F5F5]">{t.name}</p>
                  <p className="text-[#A1A1AA]">Personal Trainer</p>
                </div>
                <Button variant="secondary" onClick={() => unlinkProfessional("TRAINER", t.linkId)}>
                  Encerrar
                </Button>
              </div>
            ))}
            {(linkedProfs?.nutritionists ?? []).map((n) => (
              <div key={n.linkId} className="flex items-center justify-between gap-2 rounded-[10px] bg-[#242424] px-3 py-2 text-xs">
                <div>
                  <p className="font-semibold text-[#F5F5F5]">{n.name}</p>
                  <p className="text-[#A1A1AA]">Nutricionista</p>
                </div>
                <Button variant="secondary" onClick={() => unlinkProfessional("NUTRITIONIST", n.linkId)}>
                  Encerrar
                </Button>
              </div>
            ))}
            <form onSubmit={acceptInviteCode} className="flex gap-2">
              <div className="flex-1">
                <Input
                  placeholder="Código de convite (ex.: NUTRI-...)"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" variant="secondary">
                Vincular
              </Button>
            </form>
            {linkMsg && <p className="text-xs text-[#CDFA48]">{linkMsg}</p>}
            {linkErr && <p className="text-xs text-red-300">{linkErr}</p>}
          </Card>

          <Card padding="sm" className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F5F5F5]">
              <ShieldCheck className="h-4 w-4 text-[#CDFA48]" />
              Privacidade & Offline (PWA)
            </div>
            <p className="text-xs leading-relaxed text-[#A1A1AA]">
              Seus registros de treino pertencem apenas ao seu perfil e ao personal vinculado, com sincronização segura e proteção conforme a LGPD.
            </p>
          </Card>

          <section className="space-y-3 rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Atalhos e Configurações
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/app/forca"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
              >
                <HeartPulse className="h-4 w-4 shrink-0 text-[#CBEA77]" />
                <span className="truncate">Força</span>
              </Link>
              <Link
                href="/app/evolucao-corporal"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
              >
                <Scale className="h-4 w-4 shrink-0 text-[#CBEA77]" />
                <span className="truncate">Evolução Corporal</span>
              </Link>
              <Link
                href="/app/rotina"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
              >
                <CalendarCheck className="h-4 w-4 shrink-0 text-[#CBEA77]" />
                <span className="truncate">Minha Rotina</span>
              </Link>
              <Link
                href="/app/hidratacao"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
              >
                <Droplets className="h-4 w-4 shrink-0 text-sky-400" />
                <span className="truncate">Hidratação</span>
              </Link>
              <Link
                href="/app/evolucao"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
              >
                <TrendingUp className="h-4 w-4 shrink-0 text-[#CBEA77]" />
                <span className="truncate">Evolução de cargas</span>
              </Link>
              <Link
                href="/app/notificacoes"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
              >
                <Bell className="h-4 w-4 shrink-0 text-[#CBEA77]" />
                <span className="truncate">Notificações</span>
              </Link>
              <Link
                href="/app/avaliacoes"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
              >
                <Ruler className="h-4 w-4 shrink-0 text-[#CBEA77]" />
                <span className="truncate">Avaliações</span>
              </Link>
              <Link
                href="/app/conquistas"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
              >
                <Trophy className="h-4 w-4 shrink-0 text-[#CBEA77]" />
                <span className="truncate">Conquistas</span>
              </Link>
              <Link
                href="/app/permissoes"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
              >
                <Shield className="h-4 w-4 shrink-0 text-[#CBEA77]" />
                <span className="truncate">Permissões</span>
              </Link>
              {!DEMO_MODE && (
                <Link
                  href="/app/consultoria"
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
                >
                  <CreditCard className="h-4 w-4 shrink-0 text-[#CBEA77]" />
                  <span className="truncate">Consultoria</span>
                </Link>
              )}
              <a
                href="/api/student/privacy/export"
                download="apexfit-lgpd-export.json"
                className="col-span-2 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
              >
                <Download className="h-4 w-4 shrink-0 text-[#CBEA77]" />
                Exportar meus dados (LGPD)
              </a>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href="/app/historico"
              className="inline-flex min-h-[46px] items-center justify-center rounded-[14px] border border-white/10 bg-[#171717] text-sm font-medium text-[#F5F5F5]"
            >
              Histórico completo
            </Link>
            <Button
              variant="danger"
              loading={loggingOut}
              onClick={handleLogout}
            >
              <LogOut className="h-4 w-4" />
              Sair da conta
            </Button>
          </div>
        </div>
      )}
    </StudentShell>
  );
}
