"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Apple,
  ArrowRight,
  Bell,
  CalendarCheck,
  Clock,
  Droplets,
  Dumbbell,
  Footprints,
  History,
  Play,
  RotateCcw,
  Store,
  Trophy,
  UserCheck,
  WifiOff,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Badge, Button, Card, ProgressBar } from "@/components/ui/primitives";
import { generateMutationId, createOfflineExecutionStore } from "@/modules/execution/offline-store";

interface StudentHomePayload {
  student: { id: string; name: string; email: string; goal: string | null };
  trainerName: string;
  activePlan: {
    id: string;
    name: string;
    goal: string | null;
    version: number;
    validUntil: string | null;
    days: Array<{ id: string; label: string; name: string; exerciseCount: number }>;
  } | null;
  suggestedDay: {
    id: string;
    label: string;
    name: string;
    exerciseCount: number;
    planId: string;
    planName: string;
  } | null;
  inProgressSession: {
    id: string;
    dayId: string | null;
    planId: string | null;
    planName: string;
    dayLabel: string;
    status: string;
    startedAt: string;
    completedSets: number;
    prescribedSets: number;
  } | null;
  recentSessions: Array<{
    id: string;
    planName: string;
    dayLabel: string;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    durationSeconds: number;
    totalVolumeKg: number;
    completedSets: number;
    difficultyRating: string | null;
  }>;
  unreadNotificationsCount?: number;
  routineSummary?: {
    percent: number;
    completedCount: number;
    totalCount: number;
    checkInDoneToday: boolean;
    nextActivity: { title: string; href: string } | null;
  } | null;
  hydrationSummary?: {
    todayTotalMl: number;
    dailyTargetMl: number;
    percent: number;
    remainingMl: number;
  } | null;
  runningSummary?: {
    dailyGoalKm: number;
    completedKm: number;
    percent: number;
  } | null;
  gamificationSummary?: {
    level: number;
    levelTitle: string;
    totalXp: number;
    levelProgressPercent: number;
    activeDaysStreak: number;
    unlockedCount: number;
    totalCount: number;
    latestAchievement: {
      code: string;
      title: string;
      tier: string;
      unlockedAt: string | null;
    } | null;
  } | null;
}

function formatDuration(seconds: number) {
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins} min`;
}

export default function StudentHomePage() {
  const router = useRouter();
  const [data, setData] = useState<StudentHomePayload | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineActiveSessionId, setOfflineActiveSessionId] = useState<string | null>(null);

  const loadHome = useCallback(async () => {
    try {
      const res = await fetch("/api/student/home", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setError("Não foi possível carregar sua tela inicial.");
        setLoading(false);
        return;
      }
      const json = (await res.json()) as StudentHomePayload;
      setNeedsAuth(false);
      setData(json);
    } catch {
      const store = createOfflineExecutionStore();
      const cached = store.getActiveSession();
      if (cached) {
        setOfflineActiveSessionId(cached.sessionId);
      } else {
        setError("Sem conexão no momento. Conecte-se para carregar suas fichas.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/home", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          return;
        }
        if (!res.ok) {
          setError("Não foi possível carregar sua tela inicial.");
          return;
        }
        const json = (await res.json()) as StudentHomePayload;
        setData(json);
        setNeedsAuth(false);
      })
      .catch(() => {
        if (cancelled) return;
        const store = createOfflineExecutionStore();
        const cached = store.getActiveSession();
        if (cached) {
          setOfflineActiveSessionId(cached.sessionId);
        } else {
          setError("Sem conexão no momento. Conecte-se para carregar suas fichas.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleStartSuggested(dayId: string) {
    if (starting) return;
    setStarting(true);
    setError(null);
    try {
      const res = await fetch("/api/student/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dayId,
          clientSessionUuid: generateMutationId("sess"),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao iniciar treino.");
        setStarting(false);
        return;
      }
      const store = createOfflineExecutionStore();
      store.saveServerSessionSnapshot(json.executionState);
      router.push(`/app/treinos/${json.executionState.sessionId}/executar`);
    } catch {
      setError("Não foi possível conectar ao servidor para iniciar uma nova sessão.");
      setStarting(false);
    }
  }

  async function handleQuickWater250() {
    try {
      const res = await fetch("/api/student/hydration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volumeMl: 250,
          containerLabel: "Copo rápido (Home)",
          clientMutationId: generateMutationId("hyd-home"),
        }),
      });
      if (res.ok) {
        await loadHome();
      }
    } catch {
      router.push("/app/hidratacao");
    }
  }

  const firstName = data?.student.name.split(" ")[0] ?? "Aluno";

  return (
    <StudentShell>
      {needsAuth ? (
        <div className="pt-4">
          <h1 className="mb-4 text-2xl font-bold tracking-tight text-[#F5F5F5]">
            Área do Aluno
          </h1>
          <StudentAuthPrompt onAuthenticated={loadHome} />
        </div>
      ) : loading ? (
        <div className="space-y-4 pt-4">
          <div className="h-14 animate-pulse rounded-[16px] bg-[#171717]" />
          <div className="h-52 animate-pulse rounded-[24px] bg-[#171717]" />
          <div className="h-32 animate-pulse rounded-[18px] bg-[#171717]" />
        </div>
      ) : offlineActiveSessionId && !data ? (
        <div className="space-y-4 pt-4">
          <Card padding="lg" className="border-[#CDFA48]/40">
            <div className="flex items-start gap-3">
              <WifiOff className="mt-0.5 h-5 w-5 text-[#CDFA48]" />
              <div>
                <h1 className="text-lg font-bold text-[#F5F5F5]">
                  Treino salvo offline encontrado
                </h1>
                <p className="mt-1 text-sm text-[#A1A1AA]">
                  Você está sem conexão, mas sua sessão ativa continua salva no dispositivo.
                </p>
              </div>
            </div>
            <Link
              href={`/app/treinos/${offlineActiveSessionId}/executar`}
              className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#CDFA48] px-4 text-sm font-semibold text-[#090909]"
            >
              <Play className="h-4 w-4 fill-current" />
              Retomar treino offline
            </Link>
          </Card>
        </div>
      ) : data ? (
        <>
          <div className="flex items-center justify-between pt-2">
            <div>
              <p className="text-sm text-[#A1A1AA]">Bom treino hoje,</p>
              <h1 className="text-2xl font-bold tracking-tight text-[#F5F5F5]">
                {firstName}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-[#171717] px-3 py-1.5 text-xs font-medium text-[#A1A1AA]">
                <UserCheck className="h-3.5 w-3.5 text-[#CDFA48]" />
                <span className="max-w-[115px] truncate">{data.trainerName}</span>
              </div>
              <Link
                href="/app/notificacoes"
                aria-label="Central de notificações"
                className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#171717] text-[#F5F5F5] hover:border-[#CDFA48]/50"
              >
                <Bell className="h-4 w-4 text-[#CDFA48]" />
                {(data.unreadNotificationsCount ?? 0) > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#CDFA48] px-1 text-[10px] font-bold text-[#090909]">
                    {data.unreadNotificationsCount}
                  </span>
                )}
              </Link>
            </div>
          </div>

          <section className="mt-4 grid grid-cols-4 gap-2">
            <Link
              href="/app/rotina"
              className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[16px] border border-white/8 bg-[#171717] p-2 text-center hover:border-[#CDFA48]/40"
            >
              <CalendarCheck className="h-4 w-4 text-[#CDFA48]" />
              <span className="text-[11px] font-medium text-[#F5F5F5]">Rotina</span>
            </Link>
            <Link
              href="/app/hidratacao"
              className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[16px] border border-sky-400/20 bg-[#171717] p-2 text-center hover:border-sky-400/50"
            >
              <Droplets className="h-4 w-4 text-sky-400" />
              <span className="text-[11px] font-medium text-[#F5F5F5]">Água</span>
            </Link>
            <Link
              href="/app/corrida"
              className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[16px] border border-white/8 bg-[#171717] p-2 text-center hover:border-[#CDFA48]/40"
            >
              <Footprints className="h-4 w-4 text-[#CDFA48]" />
              <span className="text-[11px] font-medium text-[#F5F5F5]">Corrida</span>
            </Link>
            <Link
              href="/app/conquistas"
              className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[16px] border border-[#CDFA48]/20 bg-[#171717] p-2 text-center hover:border-[#CDFA48]/50"
            >
              <Trophy className="h-4 w-4 text-[#CDFA48]" />
              <span className="text-[11px] font-medium text-[#F5F5F5]">Conquistas</span>
            </Link>
          </section>

          {/* Resumo compacto da Fase 2: Rotina, Água, Corrida e Nível */}
          <section className="mt-4 grid grid-cols-2 gap-2.5">
            {data.routineSummary && (
              <Link href="/app/rotina" className="block">
                <Card interactive padding="sm" className="h-full space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#CDFA48]">Rotina hoje</span>
                    <span className="tabular-nums text-[#F5F5F5]">
                      {data.routineSummary.percent}%
                    </span>
                  </div>
                  <ProgressBar value={data.routineSummary.percent} />
                  <p className="truncate text-[11px] text-[#A1A1AA]">
                    {data.routineSummary.completedCount}/{data.routineSummary.totalCount} concluídas
                    {!data.routineSummary.checkInDoneToday ? " · Fazer check-in" : ""}
                  </p>
                </Card>
              </Link>
            )}

            {data.hydrationSummary && (
              <Card padding="sm" className="h-full space-y-1.5 border-sky-400/20">
                <div className="flex items-center justify-between text-[11px]">
                  <Link href="/app/hidratacao" className="font-semibold text-sky-400">
                    Hidratação
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleQuickWater250()}
                    className="rounded-md bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-500/35"
                  >
                    +250 ml
                  </button>
                </div>
                <p className="text-sm font-bold tabular-nums text-[#F5F5F5]">
                  {data.hydrationSummary.todayTotalMl}
                  <span className="ml-1 text-[10px] font-normal text-[#A1A1AA]">
                    / {data.hydrationSummary.dailyTargetMl} ml
                  </span>
                </p>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#242424]">
                  <div
                    className="h-full rounded-full bg-sky-400 transition-all"
                    style={{ width: `${Math.min(100, data.hydrationSummary.percent)}%` }}
                  />
                </div>
              </Card>
            )}

            {data.runningSummary && (
              <Link href="/app/corrida" className="block">
                <Card interactive padding="sm" className="h-full space-y-1">
                  <span className="text-[11px] font-semibold text-[#CDFA48]">
                    Meta de corrida
                  </span>
                  <p className="text-sm font-bold tabular-nums text-[#F5F5F5]">
                    {data.runningSummary.completedKm.toFixed(1)} / {data.runningSummary.dailyGoalKm.toFixed(1)} km
                  </p>
                  <ProgressBar value={data.runningSummary.percent} />
                </Card>
              </Link>
            )}

            {data.gamificationSummary && (
              <Link
                href="/app/conquistas"
                className={data.runningSummary ? "block" : "col-span-2 block"}
              >
                <Card interactive padding="sm" className="h-full space-y-1.5 border-[#CDFA48]/20">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#CDFA48]">
                      Nível {data.gamificationSummary.level} · {data.gamificationSummary.activeDaysStreak}d seguidos
                    </span>
                    <span className="tabular-nums text-[#A1A1AA]">
                      {data.gamificationSummary.unlockedCount}/{data.gamificationSummary.totalCount} med.
                    </span>
                  </div>
                  <ProgressBar value={data.gamificationSummary.levelProgressPercent} />
                  {data.gamificationSummary.latestAchievement && (
                    <p className="truncate text-[11px] text-[#A1A1AA]">
                      Última conquista: {data.gamificationSummary.latestAchievement.title}
                    </p>
                  )}
                </Card>
              </Link>
            )}
          </section>

          {error && (
            <div className="mt-4 rounded-[14px] border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {/* Card de treino em andamento */}
          {data.inProgressSession && (
            <section className="mt-5">
              <div className="rounded-[24px] border border-[#CDFA48]/40 bg-[#171717] p-5">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="accent">
                    {data.inProgressSession.status === "PAUSED"
                      ? "Treino pausado"
                      : "Treino em andamento"}
                  </Badge>
                  <span className="tabular-nums text-xs text-[#A1A1AA]">
                    {data.inProgressSession.completedSets}/
                    {data.inProgressSession.prescribedSets} séries
                  </span>
                </div>

                <h2 className="mt-3 text-xl font-bold text-[#F5F5F5]">
                  {data.inProgressSession.dayLabel}
                </h2>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  {data.inProgressSession.planName}
                </p>

                <ProgressBar
                  value={data.inProgressSession.completedSets}
                  max={Math.max(1, data.inProgressSession.prescribedSets)}
                  className="mt-3"
                />

                <Link
                  href={`/app/treinos/${data.inProgressSession.id}/executar`}
                  className="mt-4 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#CDFA48] px-5 text-base font-semibold text-[#090909] transition-colors hover:bg-[#d8ff66]"
                >
                  <RotateCcw className="h-4 w-4" />
                  Retomar treino agora
                </Link>
              </div>
            </section>
          )}

          {/* Próximo treino sugerido */}
          <section className="mt-5">
            {data.suggestedDay ? (
              <div className="relative overflow-hidden rounded-[24px] border border-white/[0.08] bg-[#171717] p-5">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#CDFA48]/10 blur-2xl"
                />
                <div className="relative flex items-center justify-between gap-2">
                  <Badge tone="neutral">Próximo treino sugerido</Badge>
                  <span className="tabular-nums text-xs text-[#A1A1AA]">
                    {data.suggestedDay.exerciseCount} exercícios
                  </span>
                </div>

                <h2 className="relative mt-3 text-2xl font-bold tracking-tight text-[#F5F5F5]">
                  {data.suggestedDay.label} · {data.suggestedDay.name}
                </h2>
                <p className="relative mt-1 text-sm text-[#A1A1AA]">
                  Ficha: {data.suggestedDay.planName}
                  {data.activePlan ? ` (v${data.activePlan.version})` : ""}
                </p>

                <div className="relative mt-5 grid grid-cols-[1fr_auto] gap-2.5">
                  <Button
                    variant={data.inProgressSession ? "secondary" : "primary"}
                    size="lg"
                    loading={starting}
                    onClick={() => handleStartSuggested(data.suggestedDay!.id)}
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Iniciar {data.suggestedDay.label}
                  </Button>
                  <Link
                    href={`/app/treinos/${data.suggestedDay.id}`}
                    className="inline-flex min-h-[50px] items-center justify-center rounded-[14px] border border-white/10 bg-[#242424] px-4 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c2c2c]"
                  >
                    Ver ficha
                  </Link>
                </div>
              </div>
            ) : (
              <Card padding="lg">
                <div className="flex items-start gap-3">
                  <Dumbbell className="mt-0.5 h-5 w-5 text-[#A1A1AA]" />
                  <div>
                    <h2 className="text-base font-semibold text-[#F5F5F5]">
                      Nenhuma ficha publicada ainda
                    </h2>
                    <p className="mt-1 text-sm text-[#A1A1AA]">
                      Seu personal trainer ({data.trainerName}) ainda não publicou uma ficha ativa para você.
                    </p>
                  </div>
                </div>
              </Card>
            )}
          </section>

          {/* Resumo da ficha atual */}
          {data.activePlan && (
            <section className="mt-5">
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#F5F5F5]">
                  Ficha atual · {data.activePlan.name}
                </h2>
                <Link
                  href="/app/treinos"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#CDFA48]"
                >
                  Todas as divisões
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {data.activePlan.days.map((day) => (
                  <Link key={day.id} href={`/app/treinos/${day.id}`}>
                    <Card interactive padding="sm" className="h-full">
                      <div className="flex items-center justify-between">
                        <span className="rounded-md bg-[#CDFA48]/15 px-2 py-0.5 text-xs font-bold text-[#CDFA48]">
                          {day.label}
                        </span>
                        <span className="tabular-nums text-[11px] text-[#A1A1AA]">
                          {day.exerciseCount} ex.
                        </span>
                      </div>
                      <p className="mt-2 truncate text-sm font-semibold text-[#F5F5F5]">
                        {day.name}
                      </p>
                    </Card>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Atividade recente real */}
          <section className="mt-6">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
                <History className="h-4 w-4 text-[#A1A1AA]" />
                Atividade recente
              </h2>
              <Link
                href="/app/historico"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F5]"
              >
                Histórico completo
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {data.recentSessions.length === 0 ? (
              <Card>
                <p className="text-sm text-[#A1A1AA]">
                  Nenhum treino registrado ainda. Conclua sua primeira sessão para acompanhar o histórico real aqui.
                </p>
              </Card>
            ) : (
              <div className="space-y-2.5">
                {data.recentSessions.slice(0, 4).map((sess) => (
                  <Card key={sess.id} padding="sm">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#F5F5F5]">
                          {sess.dayLabel}
                        </p>
                        <p className="mt-0.5 text-xs text-[#A1A1AA]">
                          {new Date(sess.startedAt).toLocaleDateString("pt-BR")} ·{" "}
                          {sess.completedSets} séries ·{" "}
                          {Math.round(sess.totalVolumeKg)} kg
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge
                          tone={
                            sess.status === "COMPLETED" ? "success" : "warning"
                          }
                        >
                          {sess.status === "COMPLETED"
                            ? "Concluído"
                            : "Parcial"}
                        </Badge>
                        <span className="flex items-center gap-1 text-[11px] text-[#A1A1AA]">
                          <Clock className="h-3 w-3" />
                          {formatDuration(sess.durationSeconds)}
                        </span>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section className="mt-5 grid grid-cols-2 gap-3">
            <Link href="/app/alimentacao">
              <Card interactive className="flex h-full flex-col gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#CDFA48]/15 text-[#CDFA48]">
                  <Apple className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">Alimentação</p>
                  <p className="text-[11px] text-[#A1A1AA]">
                    Plano alimentar e lista de compras
                  </p>
                </div>
              </Card>
            </Link>
            <Link href="/app/produtos">
              <Card interactive className="flex h-full flex-col gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#CDFA48]/15 text-[#CDFA48]">
                  <Store className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">Produtos</p>
                  <p className="text-[11px] text-[#A1A1AA]">
                    Ofertas e cupons de parceiros
                  </p>
                </div>
              </Card>
            </Link>
            <Link href="/app/academias">
              <Card interactive className="flex h-full flex-col gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#CDFA48]/15 text-[#CDFA48]">
                  <Dumbbell className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">Academias &amp; Viagem</p>
                  <p className="text-[11px] text-[#A1A1AA]">
                    Ambiente atual e modo viagem
                  </p>
                </div>
              </Card>
            </Link>
            <Link href="/app/clube">
              <Card interactive className="flex h-full flex-col gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#CDFA48]/15 text-[#CDFA48]">
                  <Trophy className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">Clube &amp; QR</p>
                  <p className="text-[11px] text-[#A1A1AA]">
                    Passaporte digital de benefícios
                  </p>
                </div>
              </Card>
            </Link>
            <Link href="/app/eventos">
              <Card interactive className="flex h-full flex-col gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#CDFA48]/15 text-[#CDFA48]">
                  <CalendarCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">Eventos</p>
                  <p className="text-[11px] text-[#A1A1AA]">
                    Corridas, aulões e workshops
                  </p>
                </div>
              </Card>
            </Link>
          </section>

          <section className="mt-3 grid grid-cols-2 gap-3">
            <Link
              href="/app/mensagens"
              className="flex min-h-[44px] items-center justify-center rounded-[12px] border border-white/10 bg-[#171717] text-xs font-medium text-[#F5F5F5] hover:bg-[#242424]"
            >
              Mensagens
            </Link>
            <Link
              href="/profissionais"
              className="flex min-h-[44px] items-center justify-center rounded-[12px] border border-white/10 bg-[#171717] text-xs font-medium text-[#CDFA48] hover:bg-[#242424]"
            >
              Encontrar profissional
            </Link>
          </section>

          <section className="mt-5">
            <Link href="/app/evolucao">
              <Card interactive className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#CDFA48]/15 text-[#CDFA48]">
                    <CalendarCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#F5F5F5]">
                      Acompanhar evolução real
                    </p>
                    <p className="text-xs text-[#A1A1AA]">
                      Gráficos de carga, repetições e frequência semanal
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#A1A1AA]" />
              </Card>
            </Link>
          </section>
        </>
      ) : (
        <Card className="mt-4">
          <p className="text-sm text-red-400">
            {error ?? "Erro inesperado ao carregar tela inicial."}
          </p>
        </Card>
      )}
    </StudentShell>
  );
}
