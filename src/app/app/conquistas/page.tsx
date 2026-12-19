"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Flame,
  Info,
  Sparkles,
  Target,
  Trophy,
  X,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { AchievementMedal } from "@/components/gamification/AchievementMedal";
import { Badge, Card, ProgressBar } from "@/components/ui/primitives";
import type {
  AchievementProgressDTO,
  StudentGamificationDashboardData,
} from "@/modules/gamification/contracts";

export default function StudentAchievementsPage() {
  const [data, setData] = useState<StudentGamificationDashboardData | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"badges" | "challenges" | "streaks">("badges");
  const [selectedBadge, setSelectedBadge] = useState<AchievementProgressDTO | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/student/gamification", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) throw new Error("Falha ao carregar conquistas.");
      const json = (await res.json()) as StudentGamificationDashboardData;
      setNeedsAuth(false);
      setError(null);
      setData(json);
    } catch {
      setError("Não foi possível carregar sua central de conquistas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadData]);

  function openBadge(badge: AchievementProgressDTO) {
    setSelectedBadge(badge);
    if (badge.unlocked && typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(25);
    }
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/app"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#171717] text-[#F5F5F5]"
              aria-label="Voltar"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-semibold text-[#F5F5F5]">
                Conquistas & Nível
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                {data
                  ? `${data.unlockedCount}/${data.totalCount} medalhas • Nível ${data.level}`
                  : "Progresso real verificado no servidor"}
              </p>
            </div>
          </div>

          {data && <Badge tone="accent">Nv. {data.level}</Badge>}
        </div>
      }
    >
      <div className="space-y-4 py-3">
        {needsAuth ? (
          <StudentAuthPrompt onAuthenticated={loadData} />
        ) : loading ? (
          <div className="space-y-3">
            <div className="h-36 animate-pulse rounded-2xl bg-[#171717]" />
            <div className="h-52 animate-pulse rounded-2xl bg-[#171717]" />
          </div>
        ) : error ? (
          <Card className="p-4 text-sm text-rose-300">{error}</Card>
        ) : data ? (
          <>
            {/* Card Principal de Nível & XP */}
            <Card className="relative overflow-hidden border-[#CDFA48]/25 bg-gradient-to-br from-[#1d2212] via-[#171717] to-[#121212] p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#CDFA48]">
                    <Trophy className="h-3.5 w-3.5" />
                    Nível {data.level} • {data.levelTitle}
                  </span>
                  <p className="mt-2 text-4xl font-extrabold tracking-tight tabular-nums text-[#F5F5F5]">
                    {data.totalXp.toLocaleString("pt-BR")}
                    <span className="ml-1.5 text-sm font-medium text-[#A1A1AA]">
                      XP total
                    </span>
                  </p>
                </div>

                <div className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#242424]">
                  <span className="text-lg font-bold tabular-nums text-[#CDFA48]">
                    {data.unlockedCount}
                  </span>
                  <span className="text-[10px] uppercase text-[#A1A1AA]">
                    Medalhas
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                  <span>Progresso para o nível {data.level + 1}</span>
                  <span className="tabular-nums text-[#F5F5F5]">
                    {data.currentLevelXp} / {data.nextLevelXp} XP ({data.levelProgressPercent}%)
                  </span>
                </div>
                <ProgressBar value={data.levelProgressPercent} />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-white/6 bg-black/25 px-3 py-2 text-center">
                  <p className="text-lg font-bold tabular-nums text-[#F5F5F5]">
                    {data.streaks.activeDaysStreak}
                  </p>
                  <p className="text-[10px] text-[#A1A1AA]">Sequência ativa</p>
                </div>
                <div className="rounded-xl border border-white/6 bg-black/25 px-3 py-2 text-center">
                  <p className="text-lg font-bold tabular-nums text-[#F5F5F5]">
                    {data.stats.completedWorkouts}
                  </p>
                  <p className="text-[10px] text-[#A1A1AA]">Treinos</p>
                </div>
                <div className="rounded-xl border border-white/6 bg-black/25 px-3 py-2 text-center">
                  <p className="text-lg font-bold tabular-nums text-[#F5F5F5]">
                    {data.stats.totalRunKm.toFixed(1)}
                  </p>
                  <p className="text-[10px] text-[#A1A1AA]">km corridos</p>
                </div>
              </div>
            </Card>

            {/* Abas: Medalhas / Desafios / Sequências & XP */}
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/8 bg-[#171717] p-1">
              {[
                { id: "badges" as const, label: "Medalhas", icon: Award },
                { id: "challenges" as const, label: "Desafios", icon: Target },
                { id: "streaks" as const, label: "Sequências", icon: Flame },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#CDFA48] text-[#090909]"
                        : "text-[#A1A1AA] hover:text-[#F5F5F5]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            {tab === "badges" && (
              <div className="space-y-4">
                {data.nextBadges.length > 0 && (
                  <Card className="space-y-3 p-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-[#F5F5F5]">
                        Próximas medalhas
                      </h2>
                      <Sparkles className="h-4 w-4 text-[#CDFA48]" />
                    </div>
                    <div className="space-y-2.5">
                      {data.nextBadges.map((badge) => (
                        <button
                          key={badge.code}
                          type="button"
                          onClick={() => openBadge(badge)}
                          className="flex w-full items-center gap-3 rounded-xl border border-white/6 bg-[#242424]/70 p-3 text-left transition-colors hover:border-white/15"
                        >
                          <AchievementMedal
                            tier={badge.tier}
                            category={badge.category}
                            shape={badge.shape}
                            unlocked={false}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-[#F5F5F5]">
                              {badge.title}
                            </p>
                            <p className="truncate text-xs text-[#A1A1AA]">
                              {badge.currentValue}/{badge.targetValue} {badge.unitLabel} • +{badge.xpReward} XP
                            </p>
                          </div>
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#CDFA48]/45 bg-[#171717] text-xs font-bold tabular-nums text-[#CDFA48]">
                            {badge.progressPercent}%
                          </div>
                        </button>
                      ))}
                    </div>
                  </Card>
                )}

                <Card className="p-4">
                  <h2 className="mb-3 text-sm font-semibold text-[#F5F5F5]">
                    Galeria de medalhas ({data.unlockedCount}/{data.totalCount})
                  </h2>
                  <div className="grid grid-cols-3 gap-3">
                    {data.achievements.map((badge) => (
                      <button
                        key={badge.code}
                        type="button"
                        onClick={() => openBadge(badge)}
                        className="flex flex-col items-center gap-2 rounded-2xl border border-white/6 bg-[#242424]/55 p-3 text-center transition-colors hover:border-white/20"
                      >
                        <AchievementMedal
                          tier={badge.tier}
                          category={badge.category}
                          shape={badge.shape}
                          unlocked={badge.unlocked}
                          size="md"
                        />
                        <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#F5F5F5]">
                          {badge.title}
                        </p>
                        <span className="text-[10px] tabular-nums text-[#A1A1AA]">
                          {badge.unlocked ? `+${badge.xpReward} XP` : `${badge.progressPercent}%`}
                        </span>
                      </button>
                    ))}
                  </div>
                </Card>
              </div>
            )}

            {tab === "challenges" && (
              <div className="space-y-3">
                {data.challenges.map((ch) => (
                  <Card key={ch.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge tone={ch.period === "WEEKLY" ? "accent" : "neutral"}>
                            {ch.period === "WEEKLY" ? "Semanal" : "Mensal"}
                          </Badge>
                          {ch.status === "COMPLETED" && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Concluído
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-[#F5F5F5]">
                          {ch.title}
                        </h3>
                        <p className="text-xs text-[#A1A1AA]">{ch.description}</p>
                      </div>
                      <span className="shrink-0 rounded-xl border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-2.5 py-1 text-xs font-bold tabular-nums text-[#CDFA48]">
                        +{ch.xpReward} XP
                      </span>
                    </div>
                    <ProgressBar value={ch.progressPercent} />
                    <div className="flex items-center justify-between text-[11px] text-[#A1A1AA]">
                      <span className="tabular-nums">
                        {ch.currentValue} / {ch.targetValue} ({ch.progressPercent}%)
                      </span>
                      <span>
                        {ch.startDate} → {ch.endDate}
                      </span>
                    </div>
                  </Card>
                ))}
              </div>
            )}

            {tab === "streaks" && (
              <div className="space-y-3">
                <Card className="grid grid-cols-2 gap-3 p-4">
                  {[
                    { label: "Sequência ativa", val: `${data.streaks.activeDaysStreak}d` },
                    { label: "Recorde histórico", val: `${data.streaks.longestStreakDays}d` },
                    { label: "Treinos seguidos", val: `${data.streaks.workoutStreakDays}d` },
                    { label: "Hidratação seguida", val: `${data.streaks.hydrationStreakDays}d` },
                    { label: "Rotina completa", val: `${data.streaks.routineStreakDays}d` },
                    { label: "Check-ins seguidos", val: `${data.streaks.checkInStreakDays}d` },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-white/8 bg-[#242424]/70 p-3"
                    >
                      <p className="text-2xl font-bold tabular-nums text-[#CDFA48]">
                        {item.val}
                      </p>
                      <p className="text-xs text-[#A1A1AA]">{item.label}</p>
                    </div>
                  ))}
                </Card>

                <Card className="flex items-start gap-2.5 border-sky-400/20 bg-sky-500/8 p-3.5 text-xs text-sky-100">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                  <div className="space-y-1">
                    <p>{data.streaks.prescribedRestDaysNote}</p>
                    <p className="text-sky-200/80">{data.responsiblePlayNote}</p>
                  </div>
                </Card>

                <Card className="space-y-2.5 p-4">
                  <h2 className="text-sm font-semibold text-[#F5F5F5]">
                    Histórico recente de XP
                  </h2>
                  {data.recentXp.length === 0 ? (
                    <p className="text-xs text-[#A1A1AA]">
                      Conclua treinos, corridas, check-ins ou metas diárias para acumular XP.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {data.recentXp.map((tx) => (
                        <li
                          key={tx.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/6 bg-[#242424]/60 px-3 py-2 text-xs"
                        >
                          <span className="truncate text-[#F5F5F5]">
                            {tx.description}
                          </span>
                          <span className="shrink-0 font-bold tabular-nums text-[#CDFA48]">
                            +{tx.xpAmount} XP
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            )}
          </>
        ) : null}
      </div>

      {/* Modal de detalhe da medalha */}
      {selectedBadge && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <Card className="relative w-full max-w-sm space-y-4 border-white/15 bg-[#171717] p-6 text-center">
            <button
              type="button"
              onClick={() => setSelectedBadge(null)}
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#242424] text-[#A1A1AA]"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex justify-center pt-2">
              <AchievementMedal
                tier={selectedBadge.tier}
                category={selectedBadge.category}
                shape={selectedBadge.shape}
                unlocked={selectedBadge.unlocked}
                size="lg"
              />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#F5F5F5]">
                {selectedBadge.title}
              </h3>
              <p className="mt-1 text-sm text-[#A1A1AA]">
                {selectedBadge.description}
              </p>
            </div>
            <div className="space-y-1.5 rounded-xl border border-white/8 bg-[#242424] p-3">
              <p className="text-xs font-semibold text-[#CDFA48]">
                {selectedBadge.unlocked
                  ? `Desbloqueada em ${selectedBadge.unlockedAt?.slice(0, 10)} • +${selectedBadge.xpReward} XP`
                  : `Progresso: ${selectedBadge.currentValue}/${selectedBadge.targetValue} ${selectedBadge.unitLabel} (${selectedBadge.progressPercent}%)`}
              </p>
              <ProgressBar value={selectedBadge.progressPercent} />
            </div>
          </Card>
        </div>
      )}
    </StudentShell>
  );
}
