import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Play, Timer } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Card } from "@/components/ui/primitives";
import { getExerciseById, getWorkoutDayById } from "@/data/demo";

export default async function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const day = getWorkoutDayById(id);
  if (!day) {
    notFound();
  }

  return (
    <StudentShell
      hideBottomNav
      header={
        <div className="flex items-center justify-between">
          <Link
            href="/app/treinos"
            className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            Fichas
          </Link>
          <Badge tone="accent">{day.label}</Badge>
        </div>
      }
    >
      <div className="pb-24">
        <h1 className="text-2xl font-bold tracking-tight text-[#F5F5F5]">
          {day.title}
        </h1>
        <p className="mt-1 text-sm text-[#A1A1AA]">{day.subtitle}</p>

        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <Card padding="sm" className="text-center">
            <p className="text-xs text-[#A1A1AA]">Exercícios</p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#F5F5F5]">
              {day.exercises.length}
            </p>
          </Card>
          <Card padding="sm" className="text-center">
            <p className="text-xs text-[#A1A1AA]">Duração</p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#F5F5F5]">
              {day.estimatedMinutes} min
            </p>
          </Card>
          <Card padding="sm" className="text-center">
            <p className="text-xs text-[#A1A1AA]">Séries totais</p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#CDFA48]">
              {day.exercises.reduce((acc, item) => acc + item.sets, 0)}
            </p>
          </Card>
        </div>

        <div className="mt-6 space-y-3">
          {day.exercises.map((item, idx) => {
            const ex = getExerciseById(item.exerciseId);
            if (!ex) return null;
            return (
              <Card key={item.id} padding="md">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#242424] text-xs font-bold text-[#CDFA48]">
                      {idx + 1}
                    </span>
                    <div>
                      <h2 className="text-base font-semibold text-[#F5F5F5]">
                        {ex.namePt}
                      </h2>
                      <p className="text-xs text-[#A1A1AA]">
                        {ex.muscleGroup} · {ex.equipment}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-[12px] bg-[#242424] p-2.5 text-center">
                  <div>
                    <p className="text-[11px] text-[#A1A1AA]">Séries × Reps</p>
                    <p className="tabular-nums mt-0.5 text-sm font-semibold text-[#F5F5F5]">
                      {item.sets} × {item.repsRange}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#A1A1AA]">Carga alvo</p>
                    <p className="tabular-nums mt-0.5 text-sm font-semibold text-[#CDFA48]">
                      {item.targetLoadKg} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#A1A1AA]">Descanso</p>
                    <p className="tabular-nums mt-0.5 flex items-center justify-center gap-1 text-sm font-semibold text-[#F5F5F5]">
                      <Timer className="h-3.5 w-3.5 text-[#A1A1AA]" />
                      {item.restSeconds}s
                    </p>
                  </div>
                </div>

                {item.notes && (
                  <p className="mt-2.5 text-xs text-[#A1A1AA]">
                    Obs.: {item.notes}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      </div>

      {/* Barra fixa inferior de 1 toque */}
      <div className="safe-bottom fixed bottom-0 left-1/2 z-40 w-full max-w-[520px] -translate-x-1/2 border-t border-white/[0.08] bg-[#171717]/95 px-4 pt-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Link
            href={`/app/treinos/${day.id}/descanso`}
            className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[14px] border border-white/10 bg-[#242424] px-4 text-sm font-medium text-[#F5F5F5]"
          >
            <Clock className="h-4 w-4 text-[#CDFA48]" />
            Timer
          </Link>
          <Link
            href={`/app/treinos/${day.id}/executar`}
            className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#CDFA48] px-5 text-base font-semibold text-[#090909] hover:bg-[#d8ff66]"
          >
            <Play className="h-4 w-4 fill-current" />
            Iniciar Treino
          </Link>
        </div>
      </div>
    </StudentShell>
  );
}
