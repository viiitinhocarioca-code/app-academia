"use client";

import { useEffect } from "react";
import { Clock, Layers, X } from "lucide-react";
import {
  ExerciseMediaViewer,
  type DistributableMediaItem,
} from "@/components/workout/ExerciseMediaViewer";
import {
  formatInstructionStep,
  resolveExerciseCover,
  type WorkoutDetailExercise,
} from "@/components/student/treinos/detalhes-catalog";

interface ExerciseExecutionModalProps {
  exercise: WorkoutDetailExercise | null;
  order: number | null;
  onClose: () => void;
}

function inferMediaItem(
  exercise: WorkoutDetailExercise,
): DistributableMediaItem[] {
  if (!exercise.hasAuthorizedMedia || !exercise.mediaUrl) {
    return [];
  }
  const url = exercise.mediaUrl;
  const lower = url.toLowerCase();
  const isVideo = lower.endsWith(".mp4") || lower.endsWith(".webm");
  const isAnimation = lower.endsWith(".gif") || lower.endsWith(".webp");
  return [
    {
      id: `${exercise.exerciseId}-primary`,
      type: isVideo ? "VIDEO" : isAnimation ? "ANIMATION" : "IMAGE",
      url,
      format: isVideo ? "mp4" : undefined,
    },
  ];
}

export function ExerciseExecutionModal({
  exercise,
  order,
  onClose,
}: ExerciseExecutionModalProps) {
  useEffect(() => {
    if (!exercise) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [exercise, onClose]);

  if (!exercise) return null;

  const media = inferMediaItem(exercise);
  const coverSlug = resolveExerciseCover(exercise);
  const coverUrl = coverSlug
    ? `/detalhes-treino-assets/capas/${coverSlug}-960.webp`
    : null;
  const showEnglishName =
    exercise.englishName &&
    exercise.englishName.trim().toLowerCase() !==
      exercise.name.trim().toLowerCase();
  const setsLabel = exercise.sets === 1 ? "série" : "séries";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="execution-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="safe-bottom flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-[24px] border border-[#303730] bg-[#141715] shadow-2xl sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#303730] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#CCEC7D]">
              {order ? `Exercício ${order} · ` : ""}
              {exercise.muscleGroup}
            </p>
            <h2
              id="execution-modal-title"
              className="mt-0.5 break-words text-[18px] font-extrabold leading-snug text-[#F4F5F1]"
            >
              {exercise.name}
            </h2>
            <p className="text-[12px] text-[#A5ABA5]">
              {exercise.equipment}
              {showEnglishName ? ` · ${exercise.englishName}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar execução"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1A1D1A] text-[#F4F5F1] transition-colors hover:bg-[#252A25]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <ExerciseMediaViewer
            compact
            autoPlayVideo
            exerciseName={exercise.name}
            muscleGroup={exercise.muscleGroup}
            equipment={exercise.equipment}
            posterUrl={coverUrl}
            fallbackCoverUrl={coverUrl}
            media={media}
          />

          <div className="flex flex-wrap gap-2 text-xs">
            {exercise.sets > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#303730] bg-[#1A1D1A] px-3 py-1 font-medium tabular-nums text-[#F4F5F1]">
                <Layers className="h-3.5 w-3.5 text-[#CCEC7D]" aria-hidden="true" />
                {exercise.sets} {setsLabel} × {exercise.repsRange} reps
              </span>
            )}
            {exercise.restSeconds > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#303730] bg-[#1A1D1A] px-3 py-1 tabular-nums text-[#A5ABA5]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {exercise.restSeconds}s descanso
              </span>
            )}
            {exercise.targetLoadKg !== null && (
              <span className="inline-flex items-center rounded-full border border-[#CCEC7D]/40 bg-[#1B2115] px-3 py-1 font-semibold tabular-nums text-[#CCEC7D]">
                Meta: {exercise.targetLoadKg} kg
              </span>
            )}
          </div>

          {exercise.notes?.trim() && (
            <div className="rounded-[14px] border border-[#CCEC7D]/25 bg-[#1B2216] px-3.5 py-2.5 text-xs leading-relaxed text-[#E4E7E4]">
              <strong className="font-semibold text-[#CCEC7D]">
                Observação do personal:{" "}
              </strong>
              {exercise.notes}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#A5ABA5]">
              Instruções detalhadas de execução
            </h3>
            {exercise.instructions.length > 0 ? (
              <ol className="space-y-2.5">
                {exercise.instructions.map((step, i) => {
                  const parsed = formatInstructionStep(step);
                  return (
                    <li
                      key={i}
                      className="flex items-start gap-3 rounded-[14px] border border-[#303730] bg-[#1A1D1A] p-3 text-[13px] leading-relaxed text-[#E4E7E4]"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#CCEC7D] text-[11px] font-extrabold tabular-nums text-[#0E1110]">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        {parsed.label && (
                          <p className="text-[12px] font-bold text-[#CCEC7D]">
                            {parsed.label}
                          </p>
                        )}
                        <p className={parsed.label ? "mt-0.5" : ""}>{parsed.body}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="rounded-[14px] border border-[#303730] bg-[#1A1D1A] px-3.5 py-3 text-xs text-[#A5ABA5]">
                Instruções detalhadas ainda não cadastradas para este exercício.
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0 border-t border-[#303730] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[14px] bg-[#CCEC7D] text-[14px] font-extrabold text-[#0E1110]"
          >
            Voltar ao treino
          </button>
        </div>
      </div>
    </div>
  );
}
