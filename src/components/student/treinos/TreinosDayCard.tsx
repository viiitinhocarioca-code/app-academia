"use client";

import Link from "next/link";
import { ChevronRight, Loader2, Play, RotateCcw } from "lucide-react";
import {
  resolveWorkoutBackdrop,
  TreinosResponsiveImage,
} from "@/components/student/treinos/TreinosResponsiveImage";

export interface StudentPlanDayExercise {
  id: string;
  exerciseId: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  sets: number;
  repsRange: string;
  targetLoadKg: number | null;
  restSeconds: number;
  notes: string | null;
}

export interface StudentPlanDay {
  id: string;
  label: string;
  name: string;
  notes: string | null;
  activeSessionId: string | null;
  exercises: StudentPlanDayExercise[];
}

interface TreinosDayCardProps {
  day: StudentPlanDay;
  starting: boolean;
  onStartOrResume: (day: StudentPlanDay) => void;
}

function parseDivisionLabel(label: string): {
  eyebrow: string;
  code: string | null;
} {
  const trimmed = label.trim();
  const match = trimmed.match(/^(?:treino\s+)?([a-z0-9]{1,2})$/i);
  if (match) {
    const code = match[1].toUpperCase();
    const eyebrow = /^treino\s+/i.test(trimmed)
      ? trimmed.toUpperCase()
      : `TREINO ${code}`;
    return { eyebrow, code };
  }
  return { eyebrow: trimmed.toUpperCase(), code: null };
}

function formatStartCta(label: string): string {
  const trimmed = label.trim();
  if (/^treino\b/i.test(trimmed)) {
    return `Iniciar ${trimmed.replace(/^treino/i, "treino")}`;
  }
  if (/^[a-z0-9]{1,2}$/i.test(trimmed)) {
    return `Iniciar treino ${trimmed.toUpperCase()}`;
  }
  return `Iniciar ${trimmed}`;
}

export function TreinosDayCard({
  day,
  starting,
  onStartOrResume,
}: TreinosDayCardProps) {
  const backdrop = resolveWorkoutBackdrop(day);
  const { eyebrow, code } = parseDivisionLabel(day.label);
  const exerciseCount = day.exercises.length;
  const totalSets = day.exercises.reduce(
    (sum, ex) => sum + (Number.isFinite(ex.sets) ? ex.sets : 0),
    0,
  );
  const isInProgress = Boolean(day.activeSessionId);
  const exerciseLabel = exerciseCount === 1 ? "exercício" : "exercícios";
  const setsLabel = totalSets === 1 ? "série" : "séries";

  return (
    <article className="overflow-hidden rounded-[20px] border border-white/[0.09] bg-[#161817]">
      <div className="relative flex min-h-[178px] flex-col justify-between gap-4 p-4 sm:p-5">
        <TreinosResponsiveImage
          kind="fundo"
          name={backdrop}
          sizes="(max-width: 767px) 100vw, (max-width: 1023px) 640px, 440px"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-90"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(18,20,19,0.98) 0%, rgba(18,20,19,0.90) 40%, rgba(18,20,19,0.44) 68%, rgba(18,20,19,0.12) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(18,20,19,0.06) 0%, rgba(18,20,19,0.14) 55%, rgba(18,20,19,0.90) 100%)",
          }}
        />

        <div className="relative z-10 max-w-[68%] min-[375px]:max-w-[64%]">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#CBEF6D]">
            {eyebrow}
          </p>

          {code ? (
            <div className="mt-1.5 flex items-stretch gap-3">
              <span
                aria-hidden="true"
                className="select-none text-[44px] font-black leading-[0.88] tracking-tight text-[#CBEF6D] min-[375px]:text-[50px]"
              >
                {code}
              </span>
              <span
                aria-hidden="true"
                className="my-0.5 w-px shrink-0 bg-white/15"
              />
              <div className="flex min-w-0 flex-col justify-center">
                <h3 className="break-words text-[16px] font-bold leading-snug text-[#F5F5F5] min-[375px]:text-[17px]">
                  {day.name}
                </h3>
                <p className="mt-1 text-xs tabular-nums text-[#C4C4CC]">
                  {exerciseCount} {exerciseLabel} · {totalSets} {setsLabel}
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-1.5">
              <h3 className="break-words text-[17px] font-bold leading-snug text-[#F5F5F5]">
                {day.name}
              </h3>
              <p className="mt-1 text-xs tabular-nums text-[#C4C4CC]">
                {exerciseCount} {exerciseLabel} · {totalSets} {setsLabel}
              </p>
            </div>
          )}

          {isInProgress && (
            <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#171B16]/90 px-3 py-1 text-xs font-medium text-[#E5E7EB] backdrop-blur-sm">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[#CBEF6D]"
              />
              Em andamento
            </span>
          )}
        </div>

        <div className="relative z-10 flex items-center gap-2.5">
          <button
            type="button"
            disabled={starting}
            onClick={() => onStartOrResume(day)}
            aria-label={isInProgress ? "Retomar treino" : formatStartCta(day.label)}
            title={isInProgress ? "Retomar treino" : formatStartCta(day.label)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#CBEF6D] text-[#0B0D0C] transition-all hover:bg-[#d7f587] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {starting ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : isInProgress ? (
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Play
                className="h-5 w-5 translate-x-[1px] fill-current"
                aria-hidden="true"
              />
            )}
          </button>

          <Link
            href={`/app/treinos/${day.id}`}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#121413]/85 px-4 text-xs font-semibold text-[#F5F5F5] backdrop-blur-sm transition-colors hover:border-white/30 hover:bg-[#1E211F]"
          >
            <span>Ver exercícios</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
