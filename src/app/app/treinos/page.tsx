import Link from "next/link";
import { ArrowRight, Clock, Dumbbell, Play } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Card } from "@/components/ui/primitives";
import { DEMO_WORKOUT_DAYS } from "@/data/demo";

export default function StudentWorkoutsListPage() {
  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#F5F5F5]">
              Fichas de treino
            </h1>
            <p className="text-xs text-[#A1A1AA]">
              Protocolo Hipertrofia ABC · Versão 1
            </p>
          </div>
          <Badge tone="accent">3 dias</Badge>
        </div>
      }
    >
      <div className="space-y-4">
        {DEMO_WORKOUT_DAYS.map((day, index) => (
          <Card key={day.id} padding="lg" className="relative overflow-hidden">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone={index === 0 ? "accent" : "neutral"}>
                    {day.label}
                  </Badge>
                  <span className="text-xs text-[#A1A1AA]">
                    {day.lastDoneLabel}
                  </span>
                </div>
                <h2 className="mt-2.5 text-lg font-semibold text-[#F5F5F5]">
                  {day.title}
                </h2>
                <p className="mt-1 text-sm text-[#A1A1AA]">{day.subtitle}</p>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#242424] text-[#CDFA48]">
                <Dumbbell className="h-5 w-5" />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[#A1A1AA]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#CDFA48]" />
                {day.estimatedMinutes} min
              </span>
              <span>·</span>
              <span>{day.exercises.length} exercícios</span>
              <span>·</span>
              <span>{day.muscles.join(", ")}</span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <Link
                href={`/app/treinos/${day.id}`}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c2c2c]"
              >
                Ver detalhes
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={`/app/treinos/${day.id}/executar`}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-[12px] bg-[#CDFA48] px-3 text-sm font-semibold text-[#090909] hover:bg-[#d8ff66]"
              >
                <Play className="h-4 w-4 fill-current" />
                Iniciar
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </StudentShell>
  );
}
