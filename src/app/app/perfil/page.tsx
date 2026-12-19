"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarCheck,
  Download,
  Droplets,
  LogOut,
  Ruler,
  Shield,
  ShieldCheck,
  TrendingUp,
  Trophy,
  User,
  UserCheck,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Badge, Button, Card } from "@/components/ui/primitives";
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
      }
    } finally {
      setLoading(false);
    }
  }, []);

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
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

          <Card padding="sm" className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F5F5F5]">
              <ShieldCheck className="h-4 w-4 text-[#CDFA48]" />
              Privacidade & Offline (PWA)
            </div>
            <p className="text-xs leading-relaxed text-[#A1A1AA]">
              Seus registros de treino pertencem apenas ao seu perfil e ao personal vinculado, com sincronização segura e proteção conforme a LGPD.
            </p>
          </Card>

          <Card padding="sm" className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Atalhos & Configurações
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/app/rotina"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-white/10 bg-[#202020] px-3 text-xs font-medium text-[#F5F5F5]"
              >
                <CalendarCheck className="h-4 w-4 text-[#CDFA48]" />
                Minha Rotina
              </Link>
              <Link
                href="/app/hidratacao"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-sky-400/20 bg-[#202020] px-3 text-xs font-medium text-[#F5F5F5]"
              >
                <Droplets className="h-4 w-4 text-sky-400" />
                Hidratação
              </Link>
              <Link
                href="/app/evolucao"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-white/10 bg-[#202020] px-3 text-xs font-medium text-[#F5F5F5]"
              >
                <TrendingUp className="h-4 w-4 text-[#CDFA48]" />
                Evolução
              </Link>
              <Link
                href="/app/notificacoes"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-white/10 bg-[#202020] px-3 text-xs font-medium text-[#F5F5F5]"
              >
                <Bell className="h-4 w-4 text-[#CDFA48]" />
                Notificações
              </Link>
              <Link
                href="/app/avaliacoes"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-white/10 bg-[#202020] px-3 text-xs font-medium text-[#F5F5F5]"
              >
                <Ruler className="h-4 w-4 text-[#CDFA48]" />
                Avaliações
              </Link>
              <Link
                href="/app/conquistas"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[#CDFA48]/25 bg-[#202020] px-3 text-xs font-medium text-[#F5F5F5]"
              >
                <Trophy className="h-4 w-4 text-[#CDFA48]" />
                Conquistas
              </Link>
              <Link
                href="/app/permissoes"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-white/10 bg-[#202020] px-3 text-xs font-medium text-[#F5F5F5]"
              >
                <Shield className="h-4 w-4 text-[#CDFA48]" />
                Permissões
              </Link>
              <a
                href="/api/student/privacy/export"
                download="apexfit-lgpd-export.json"
                className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] border border-white/10 bg-[#202020] px-3 text-xs font-medium text-[#F5F5F5]"
              >
                <Download className="h-4 w-4 text-[#CDFA48]" />
                Exportar meus dados (LGPD)
              </a>
            </div>
          </Card>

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
