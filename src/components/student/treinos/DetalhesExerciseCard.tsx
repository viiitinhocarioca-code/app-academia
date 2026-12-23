"use client";

import { useState, Fragment } from "react";
import { Clock, Layers, Play, Target } from "lucide-react";
import {
  resolveExerciseCover,
  type WorkoutDetailExercise,
} from "@/components/student/treinos/detalhes-catalog";

interface DetalhesExerciseCardProps {
  exercise: WorkoutDetailExercise;
  index: number;
  onOpenExecution: (exercise: WorkoutDetailExercise, order: number) => void;
}

export function DetalhesExerciseCard({
  exercise,
  index,
  onOpenExecution,
}: DetalhesExerciseCardProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const order = index + 1;
  const coverSlug = resolveExerciseCover(exercise);
  const showCover = Boolean(coverSlug && !imageFailed);
  const setsLabel = exercise.sets === 1 ? "série" : "séries";
  const trimmedNote = exercise.notes?.trim() || null;

  const srcSet = coverSlug
    ? [640, 960, 1440]
        .map(
          (w) => `/detalhes-treino-assets/capas/${coverSlug}-${w}.webp ${w}w`,
        )
        .join(", ")
    : "";

  const metrics: Array<{
    key: string;
    content: React.ReactNode;
  }> = [];

  if (exercise.sets > 0) {
    metrics.push({
      key: "sets",
      content: (
        <span className="inline-flex max-w-full items-center gap-1.5 tabular-nums text-[#E4E4E7]">
          <Layers
            className="h-4 w-4 shrink-0 text-[#CBEF6D]"
            aria-hidden="true"
          />
          <span className="break-words">
            {exercise.sets} {setsLabel} × {exercise.repsRange} reps
          </span>
        </span>
      ),
    });
  }

  if (exercise.restSeconds > 0) {
    metrics.push({
      key: "rest",
      content: (
        <span className="inline-flex max-w-full items-center gap-1.5 tabular-nums text-[#E4E4E7]">
          <Clock
            className="h-4 w-4 shrink-0 text-[#CBEF6D]"
            aria-hidden="true"
          />
          <span>{exercise.restSeconds}s descanso</span>
        </span>
      ),
    });
  }

  if (exercise.targetLoadKg !== null) {
    metrics.push({
      key: "load",
      content: (
        <span className="inline-flex max-w-full items-center gap-1.5 tabular-nums text-[#E4E4E7]">
          <Target
            className="h-4 w-4 shrink-0 text-[#CBEF6D]"
            aria-hidden="true"
          />
          <span>Meta: {exercise.targetLoadKg} kg</span>
        </span>
      ),
    });
  }

  return (
    <article className="min-w-0 overflow-hidden rounded-[16px] border border-white/[0.09] bg-[#161817]">
      {showCover && coverSlug && (
        <button
          type="button"
          onClick={() => onOpenExecution(exercise, order)}
          aria-label={`Ver execução de ${exercise.name}`}
          className="block w-full overflow-hidden border-b border-white/[0.06] bg-[#121413] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#CBEF6D]"
        >
          <picture className="contents">
            <source
              type="image/webp"
              srcSet={srcSet}
              sizes="(max-width: 767px) 100vw, 680px"
            />
            <img
              src={`/detalhes-treino-assets/capas/${coverSlug}-960.webp`}
              srcSet={srcSet}
              sizes="(max-width: 767px) 100vw, 680px"
              alt=""
              loading={index < 2 ? "eager" : "lazy"}
              decoding="async"
              onError={() => setImageFailed(true)}
              className="block aspect-[2/1] w-full bg-[#121413] object-cover object-center transition-transform duration-300 hover:scale-[1.015]"
            />
          </picture>
        </button>
      )}

      <div className="min-w-0 bg-[#161817] p-4 sm:p-[18px]">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2.5">
          <div className="min-w-0 flex-[1_1_180px]">
            <p className="text-xs font-bold text-[#CBEF6D]">
              Exercício {order} · {exercise.muscleGroup}
            </p>
            <h2 className="mt-1 break-words text-[18px] font-bold leading-snug tracking-tight text-[#F5F5F5] [overflow-wrap:anywhere] sm:text-[19px]">
              {exercise.name}
            </h2>
            <p className="mt-0.5 break-words text-xs text-[#A1A1AA]">
              {exercise.equipment}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenExecution(exercise, order)}
            className="inline-flex min-h-[44px] max-w-full flex-none items-center justify-center gap-1.5 rounded-[12px] border border-[#CBEF6D]/75 bg-[#191E15] px-4 text-xs font-bold text-[#F5F5F5] transition-colors hover:bg-[#CBEF6D]/15 active:scale-[0.99]"
          >
            <Play
              className="h-3.5 w-3.5 shrink-0 fill-[#CBEF6D] text-[#CBEF6D]"
              aria-hidden="true"
            />
            <span>Execução</span>
          </button>
        </div>

        {metrics.length > 0 && (
          <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
            {metrics.map((metric, idx) => (
              <Fragment key={metric.key}>
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="hidden h-3.5 w-px shrink-0 bg-white/15 min-[390px]:inline-block"
                  />
                )}
                {metric.content}
              </Fragment>
            ))}
          </div>
        )}

        {trimmedNote && (
          <p className="mt-2.5 break-words text-xs leading-relaxed text-[#D4D4D8]">
            <strong className="font-semibold text-[#F5F5F5]">Obs.:</strong>{" "}
            {trimmedNote}
          </p>
        )}
      </div>
    </article>
  );
}
