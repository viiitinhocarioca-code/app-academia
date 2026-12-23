"use client";

import React, { useState } from "react";
import { Dumbbell } from "lucide-react";
import { resolveExerciseCover } from "@/components/student/treinos/detalhes-catalog";
import type { ExecutionExerciseState } from "@/modules/execution/contracts";

interface ExecutionExerciseGridProps {
  exercises: ExecutionExerciseState[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

function getExerciseVisualStatus(
  ex: ExecutionExerciseState,
  isCurrent: boolean,
): { label: string; textCls: string } {
  if (isCurrent) {
    return { label: "Atual", textCls: "text-[#CCEC7D]" };
  }
  if (ex.status === "COMPLETED") {
    return { label: "Concluído", textCls: "text-emerald-400" };
  }
  if (ex.status === "PARTIAL") {
    return { label: "Parcial", textCls: "text-amber-300" };
  }
  if (ex.status === "SKIPPED") {
    const isUnavail = ex.skippedReason?.toLowerCase().includes("indispon");
    return {
      label: isUnavail ? "Indisponível" : "Pulado",
      textCls: "text-red-300",
    };
  }
  if (ex.deferred) {
    return { label: "Adiado", textCls: "text-amber-300" };
  }
  if (ex.status === "IN_PROGRESS" || ex.sets.length > 0) {
    return { label: "Em execução", textCls: "text-sky-300" };
  }
  return { label: "Aguardando", textCls: "text-[#A5ABA5]" };
}

function shortExerciseName(name: string): string {
  const cleaned = name.trim();
  if (cleaned.length <= 24) return cleaned;
  return cleaned;
}

function ExerciseThumb({ ex }: { ex: ExecutionExerciseState }) {
  const [failed, setFailed] = useState(false);
  const coverSlug = resolveExerciseCover({
    exerciseId: ex.exerciseId ?? "",
    name: ex.name,
    equipment: ex.equipment,
  });

  const isStaticMediaImage =
    Boolean(ex.mediaUrl) &&
    ex.mediaType !== "VIDEO" &&
    !ex.mediaUrl?.toLowerCase().endsWith(".mp4");

  const src = coverSlug
    ? `/detalhes-treino-assets/capas/${coverSlug}-640.webp`
    : isStaticMediaImage
      ? ex.mediaUrl!
      : null;

  if (!src || failed) {
    return (
      <div className="flex h-12 w-14 shrink-0 items-center justify-center rounded-[10px] border border-[#303730] bg-[#121513] text-[#A5ABA5]">
        <Dumbbell className="h-5 w-5" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="h-12 w-14 shrink-0 overflow-hidden rounded-[10px] border border-white/[0.06] bg-[#121513]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover object-center"
      />
    </div>
  );
}

/**
 * Ficha Visual — Grade de 2 colunas do Modelo 02.
 * Exibe miniaturas individuais por ID, nome quebrado sem corte e status em texto legível.
 */
export function ExecutionExerciseGrid({
  exercises,
  currentIndex,
  onSelect,
}: ExecutionExerciseGridProps) {
  return (
    <section aria-label="Ficha visual dos exercícios">
      <div className="grid grid-cols-2 gap-2.5">
        {exercises.map((ex, idx) => {
          const isCurrent = idx === currentIndex;
          const visual = getExerciseVisualStatus(ex, isCurrent);

          return (
            <button
              key={ex.id}
              type="button"
              onClick={() => onSelect(idx)}
              aria-current={isCurrent ? "step" : undefined}
              className={`flex min-h-[64px] min-w-0 items-center gap-2.5 rounded-[14px] border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCEC7D] ${
                isCurrent
                  ? "border-[#CCEC7D] bg-[#1D2218]"
                  : ex.status === "COMPLETED"
                    ? "border-emerald-500/30 bg-[#1A1D1A] hover:border-emerald-400/50"
                    : "border-[#303730] bg-[#1A1D1A] hover:border-[#495249]"
              }`}
            >
              <ExerciseThumb ex={ex} />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words text-[12px] font-bold leading-tight text-[#F4F5F1]">
                  {shortExerciseName(ex.name)}
                </p>
                <p className={`mt-1 text-[11px] font-semibold ${visual.textCls}`}>
                  {visual.label}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
