"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ForcaHomeCard } from "@/components/forca/ForcaHomeCard";
import { getForcaStartPath } from "@/components/forca/start";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Play, WifiOff } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Card } from "@/components/ui/primitives";
import {
  createOfflineExecutionStore,
  generateMutationId,
} from "@/modules/execution/offline-store";
import {
  formatFullDisplayName,
  type StudentHomePayload,
} from "@/components/student/home/types";
import { StudentHeader } from "@/components/student/home/StudentHeader";
import { MascotBanner } from "@/components/student/home/MascotBanner";
import { QuickActions } from "@/components/student/home/QuickActions";
import { ActiveWorkoutCard } from "@/components/student/home/ActiveWorkoutCard";
import { AutoCloseReviewCard } from "@/components/student/home/AutoCloseReviewCard";
import { DailyGoals } from "@/components/student/home/DailyGoals";
import { NextWorkoutCard } from "@/components/student/home/NextWorkoutCard";
import { RecentActivity } from "@/components/student/home/RecentActivity";
import { EvolutionPreview } from "@/components/student/home/EvolutionPreview";
import { BodyProgressHomeCard } from "@/components/student/home/BodyProgressHomeCard";
import { DEMO_MODE } from "@/lib/demo";
import { ExploreGrid } from "@/components/student/home/ExploreGrid";

export default function StudentHomePage() {
  const router = useRouter();
  const [data, setData] = useState<StudentHomePayload | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [addingWater, setAddingWater] = useState(false);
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
        const checkPath = getForcaStartPath(json.code, dayId);
        if (checkPath) {
          router.push(checkPath);
          return;
        }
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
    if (addingWater) return;
    setAddingWater(true);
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
    } finally {
      setAddingWater(false);
    }
  }

  const fullDisplayName = formatFullDisplayName(data?.student.name);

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
        <div className="space-y-5 pt-1">
          <div className="h-12 animate-pulse rounded-full bg-[#181A19]" />
          <div className="h-[124px] animate-pulse rounded-[16px] bg-[#181A19]" />
          <div className="grid grid-cols-4 gap-3">
            <div className="mx-auto h-14 w-14 animate-pulse rounded-full bg-[#181A19]" />
            <div className="mx-auto h-14 w-14 animate-pulse rounded-full bg-[#181A19]" />
            <div className="mx-auto h-14 w-14 animate-pulse rounded-full bg-[#181A19]" />
            <div className="mx-auto h-14 w-14 animate-pulse rounded-full bg-[#181A19]" />
          </div>
          <div className="h-52 animate-pulse rounded-[20px] bg-[#181A19]" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-24 animate-pulse rounded-[16px] bg-[#181A19]" />
            <div className="h-24 animate-pulse rounded-[16px] bg-[#181A19]" />
          </div>
        </div>
      ) : offlineActiveSessionId && !data ? (
        <div className="space-y-4 pt-4">
          <Card padding="lg" className="border-[#CBEA77]/40 bg-[#181A19]">
            <div className="flex items-start gap-3">
              <WifiOff className="mt-0.5 h-5 w-5 text-[#CBEA77]" />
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
              className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEA77] px-4 text-sm font-bold text-[#0D0F0F]"
            >
              <Play className="h-4 w-4 fill-current" />
              Retomar treino offline
            </Link>
          </Card>
        </div>
      ) : data ? (
        <div className="space-y-5">
          <StudentHeader
            fullDisplayName={fullDisplayName}
            trainerName={data.trainerName}
            unreadNotificationsCount={data.unreadNotificationsCount}
          />

          {!DEMO_MODE && <MascotBanner mascotVariant="male" />}

          <QuickActions />

          {error && (
            <div className="rounded-[14px] border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {data.pendingAutoCloseReview && (
            <AutoCloseReviewCard
              review={data.pendingAutoCloseReview}
              onAnswered={loadHome}
            />
          )}

          <ForcaHomeCard />

          <ActiveWorkoutCard
            inProgressSession={data.inProgressSession}
            suggestedDay={data.suggestedDay}
            activePlan={data.activePlan}
            trainerName={data.trainerName}
            starting={starting}
            onStartSuggested={handleStartSuggested}
          />

          <DailyGoals
            routineSummary={data.routineSummary}
            hydrationSummary={data.hydrationSummary}
            nutritionSummary={data.nutritionSummary}
            gamificationSummary={data.gamificationSummary}
            addingWater={addingWater}
            onQuickWater250={handleQuickWater250}
          />

          <NextWorkoutCard suggestedDay={data.suggestedDay} />

          <RecentActivity sessions={data.recentCompleted ?? []} timeZone={data.timeZone} />

          <EvolutionPreview preview={data.evolutionPreview ?? null} />

          <BodyProgressHomeCard
            summary={data.bodyProgressSummary}
            onUpdated={loadHome}
          />

          {!DEMO_MODE && <ExploreGrid />}
        </div>
      ) : (
        <Card className="mt-4 bg-[#181A19]">
          <p className="text-sm text-red-400">
            {error ?? "Erro inesperado ao carregar tela inicial."}
          </p>
        </Card>
      )}
    </StudentShell>
  );
}
