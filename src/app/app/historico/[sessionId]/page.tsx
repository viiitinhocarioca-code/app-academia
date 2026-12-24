"use client";

import React, { Suspense, use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, RefreshCw, X } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { SessionBackground } from "@/components/student/treinos/history/SessionBackground";
import { LinkedWatchDataCard } from "@/components/student/atividades/LinkedWatchDataCard";
import type { HistoryExerciseDTO, HistorySessionDTO } from "@/modules/workouts/protocol-history";
import {
  formatKgPt,
  formatLocalDatePt,
  getExerciseStatusLabel,
  getSessionStatusMeta,
  isSessionResumable,
  safeReturnPath,
  sessionProgressPercent,
  splitDayLabel,
  type SessionTone,
} from "@/modules/workouts/history-view";
import { resolveSessionBackground } from "@/modules/workouts/session-backgrounds";

const TONE_PILL: Record<SessionTone, string> = {
  lime: "bg-[#CEF07B]/15 text-[#CEF07B]",
  blue: "bg-sky-400/15 text-sky-300",
  green: "bg-emerald-400/15 text-emerald-300",
  amber: "bg-amber-400/15 text-amber-300",
  neutral: "bg-white/10 text-[#A7ADA6]",
};

interface DetailPayload {
  timeZone: string;
  session: HistorySessionDTO;
}

function isTimedSet(durationSeconds: number | null, loadKg: number): boolean {
  return Boolean(durationSeconds && durationSeconds > 0 && loadKg === 0);
}

function setSummary(
  ex: HistoryExerciseDTO,
  st: { loadKg: number; reps: number; durationSeconds: number | null },
): string {
  if (isTimedSet(st.durationSeconds, st.loadKg)) return `${st.durationSeconds} s`;
  // Carga 0 registrada em exercício de peso corporal não é "0 kg" nem série ausente.
  const load = !ex.volumeComparable && st.loadKg === 0 ? "Peso corporal" : formatKgPt(st.loadKg);
  return `${load} · ${st.reps} reps`;
}

function prescribedText(ex: HistoryExerciseDTO): string {
  const reps = ex.prescribedReps;
  const needsUnit = /\d/.test(reps) && !/rep|\bs\b|seg|min/i.test(reps);
  return `${ex.prescribedSets} × ${reps}${needsUnit ? " reps" : ""}`;
}

function SessionDetailContent({ sessionId }: { sessionId: string }) {
  const search = useSearchParams();
  const backHref = safeReturnPath(search.get("from"));
  const [data, setData] = useState<DetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/history/${encodeURIComponent(sessionId)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setError({
          status: res.status,
          message:
            res.status === 404
              ? "Sessão não encontrada."
              : "Não foi possível carregar os detalhes do treino.",
        });
        return;
      }
      setData((await res.json()) as DetailPayload);
    } catch {
      setError({ status: 0, message: "Sem conexão para consultar este treino." });
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const session = data?.session ?? null;
  const timeZone = data?.timeZone ?? "America/Sao_Paulo";

  const background = useMemo(
    () =>
      session
        ? resolveSessionBackground({
            explicitAssetId: session.backgroundAssetId,
            profile: {
              dayName: splitDayLabel(session.dayLabel).subtitle,
              exercises: session.exercises.map((e) => ({
                name: e.name,
                muscleGroup: e.muscleGroup,
                equipment: e.equipment,
              })),
            },
          })
        : null,
    [session],
  );

  const iconBtn =
    "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#30352E] bg-[#1B1E1B] text-[#F4F5F0]";

  return (
    <StudentShell
      hideBottomNav
      surfaceClassName="bg-[#101211]"
      containerClassName="max-w-[540px] md:max-w-[700px]"
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link href={backHref} aria-label="Voltar ao histórico" className={iconBtn}>
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <h1 className="overflow-hidden text-ellipsis whitespace-nowrap text-[22px] font-bold leading-tight text-[#F4F5F0]">
                Detalhes do treino
              </h1>
              <p className="overflow-hidden text-ellipsis whitespace-nowrap text-[13px] text-[#A7ADA6]">
                Sessão registrada
              </p>
            </div>
          </div>
          <Link href={backHref} aria-label="Fechar detalhes" className={iconBtn}>
            <X className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
      }
    >
      {loading && !session ? (
        <div className="space-y-3" aria-busy="true" aria-label="Carregando detalhes">
          <div className="h-44 animate-pulse rounded-2xl bg-[#1B1E1B]" />
          <div className="h-24 animate-pulse rounded-2xl bg-[#1B1E1B]" />
          <div className="h-36 animate-pulse rounded-2xl bg-[#1B1E1B]" />
        </div>
      ) : error && !session ? (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-red-500/25 bg-[#1A1515] p-4 text-[14px] text-red-200"
        >
          <p>{error.message}</p>
          {error.status !== 404 && (
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-red-400/40 px-4 font-semibold text-red-100"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Tentar novamente
            </button>
          )}
          <Link
            href={backHref}
            className="flex min-h-[48px] items-center justify-center rounded-full border border-[#30352E] text-[15px] font-semibold text-[#F4F5F0]"
          >
            Voltar ao histórico
          </Link>
        </div>
      ) : session && background ? (
        <SessionDetailBody
          session={session}
          timeZone={timeZone}
          background={background}
          backHref={backHref}
        />
      ) : null}
    </StudentShell>
  );
}

function SessionDetailBody({
  session,
  timeZone,
  background,
  backHref,
}: {
  session: HistorySessionDTO;
  timeZone: string;
  background: ReturnType<typeof resolveSessionBackground>;
  backHref: string;
}) {
  const meta = getSessionStatusMeta(session.status);
  const { title, subtitle } = splitDayLabel(session.dayLabel);
  const date = formatLocalDatePt(session.startedAt, timeZone);
  const pct = sessionProgressPercent(session.completedSetsTotal, session.prescribedSetsTotal);
  const exCount = session.totalExercisesCount;
  const resumable = isSessionResumable(session.status);

  return (
    <div className="space-y-4">
      <section
        aria-label="Resumo da sessão"
        className="relative overflow-hidden rounded-2xl border border-[#30352E] bg-[#1B1E1B]"
      >
        <SessionBackground background={background} eager />
        <div className="relative min-h-[176px] p-4 pr-[38%] min-[430px]:pr-[42%]">
          <p className="text-[12px] font-bold uppercase tracking-wide text-[#CEF07B]">
            {session.weekKnown ? `Semana ${session.weekNumber} · ${date}` : date}
          </p>
          <h2 className="mt-1.5 break-words text-[30px] font-bold leading-none text-[#F4F5F0]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-2 break-words text-[19px] font-bold leading-tight text-[#F4F5F0]">
              {subtitle}
            </p>
          )}
          {session.muscleGroups.length > 0 && (
            <p className="mt-1.5 break-words text-[13px] text-[#A7ADA6]">
              {session.muscleGroups.join(" · ")}
            </p>
          )}
          <p className="mt-1.5 break-words text-[14px] text-[#A7ADA6]">
            {session.planName} · v{session.planVersion}
          </p>
          <span
            className={`mt-3 inline-block rounded-lg px-3 py-1.5 text-[14px] font-semibold ${TONE_PILL[meta.tone]}`}
          >
            {meta.label}
          </span>
        </div>
      </section>

      <section
        aria-label="Progresso da sessão"
        className="rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-4"
      >
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[16px] text-[#A7ADA6]">Séries registradas</p>
          <p className="text-[22px] font-bold tabular-nums text-[#F4F5F0]">
            {session.completedSetsTotal} de {session.prescribedSetsTotal}
          </p>
        </div>
        <div
          role="progressbar"
          aria-label="Séries registradas"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#2A2F28]"
        >
          <div className="h-full rounded-full bg-[#CEF07B]" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-2.5 flex items-center justify-between text-[14px] text-[#A7ADA6]">
          <span>{pct}% concluído</span>
          <span>
            {exCount} {exCount === 1 ? "exercício" : "exercícios"}
          </span>
        </div>
      </section>

      <LinkedWatchDataCard workoutSessionId={session.id} />

      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[22px] font-bold text-[#F4F5F0]">Exercícios da sessão</h2>
        <p className="text-[15px] tabular-nums text-[#A7ADA6]">
          {session.completedExercisesCount}/{exCount}
        </p>
      </div>

      <ol className="space-y-3">
        {session.exercises.map((ex, idx) => (
          <li key={ex.id} className="rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-4">
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#CEF07B]/10 text-[24px] font-bold text-[#CEF07B]"
              >
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-[18px] font-bold leading-snug text-[#F4F5F0]">
                  {ex.name}
                </h3>
                <p className="mt-1 break-words text-[15px] text-[#A7ADA6]">{ex.equipment}</p>
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3 border-b border-[#30352E] pb-3">
              <p className="text-[16px] font-bold text-[#F4F5F0]">Prescrito: {prescribedText(ex)}</p>
              <p className="shrink-0 text-[15px] text-[#A7ADA6]">
                {getExerciseStatusLabel(ex.status)}
              </p>
            </div>
            {ex.sets.length > 0 ? (
              <ul className="mt-3 space-y-1.5">
                {ex.sets.map((st) => (
                  <li
                    key={st.id ?? `${ex.id}-${st.setNumber}`}
                    className="rounded-xl bg-[#101211] px-3 py-2 text-[14px] tabular-nums"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-3">
                      <span className="text-[#A7ADA6]">Série {st.setNumber}</span>
                      <span className="font-semibold text-[#F4F5F0]">{setSummary(ex, st)}</span>
                    </div>
                    {st.notes && (
                      <p className="mt-1 break-words text-[12px] text-[#A7ADA6]">{st.notes}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[15px] text-[#A7ADA6]">
                {ex.skippedReason ?? "Nenhuma série registrada"}
              </p>
            )}
          </li>
        ))}
      </ol>

      {resumable && (
        <section className="rounded-2xl border border-[#30352E] bg-[#1B1E1B] p-4">
          <h2 className="text-[18px] font-bold text-[#F4F5F0]">
            {session.status === "PAUSED" ? "Sessão pausada" : "Sessão em andamento"}
          </h2>
          <p className="mt-1 text-[15px] text-[#A7ADA6]">Os registros aparecerão após cada série.</p>
          <Link
            href={`/app/treinos/${session.id}/executar`}
            className="mt-3 flex min-h-[48px] items-center justify-center rounded-full bg-[#CEF07B] text-[15px] font-bold text-[#101211]"
          >
            Retomar treino
          </Link>
        </section>
      )}

      <Link
        href={backHref}
        className="flex min-h-[56px] items-center justify-center rounded-full border border-[#30352E] bg-[#1B1E1B] text-[17px] font-bold text-[#F4F5F0]"
      >
        Voltar ao histórico
      </Link>
    </div>
  );
}

export default function SessionHistoryDetailPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = use(params);
  return (
    <Suspense fallback={null}>
      <SessionDetailContent sessionId={sessionId} />
    </Suspense>
  );
}
