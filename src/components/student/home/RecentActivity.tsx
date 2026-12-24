"use client";

import Link from "next/link";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { TimelineRow } from "@/components/student/treinos/history/TimelineRow";
import {
  sessionDurationMinutes,
  splitDayLabel,
  timelineDateParts,
} from "@/modules/workouts/history-view";
import type { StudentHomePayload } from "./types";

interface RecentActivityProps {
  /** Treinos concluídos e atividades livres mais recentes, do mais novo ao mais antigo. */
  sessions: NonNullable<StudentHomePayload["recentCompleted"]>;
  timeZone?: string;
}

/**
 * Atividade recente em linha do tempo, no mesmo padrão do Histórico de Treinos.
 * Título e grupos vêm do rótulo gravado na própria sessão (nunca de uma letra fixa).
 */
export function RecentActivity({
  sessions,
  timeZone = "America/Sao_Paulo",
}: RecentActivityProps) {
  const items = sessions.slice(0, 4);

  return (
    <section aria-labelledby="recent-activity-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="recent-activity-heading"
          className="text-[17px] font-bold tracking-tight text-[#F3F5F1]"
        >
          Atividade recente
        </h2>
        <Link
          href="/app/historico"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-0.5 pl-3 text-xs font-medium text-[#A7ADA7] hover:text-[#F3F5F1]"
        >
          Histórico
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="rounded-[16px] border border-[#2C322E] bg-[#191D1B] px-4 py-4">
          <p className="text-sm text-[#A7ADA7]">
            Nenhum treino concluído ainda. Finalize sua primeira sessão para acompanhar o histórico aqui.
          </p>
        </div>
      ) : (
        <ol className="list-none">
          {items.map((sess, idx) => {
            const isActivity = sess.kind === "ACTIVITY";
            const { title, subtitle } = isActivity
              ? { title: "Atividade", subtitle: sess.dayLabel }
              : splitDayLabel(sess.dayLabel);
            const groups = subtitle ?? (sess.muscleGroups.length > 0 ? sess.muscleGroups.join(", ") : null);
            const mins = sessionDurationMinutes(sess.durationSeconds);
            const { day, monthShort } = timelineDateParts(sess.startedAt, timeZone);
            const stats = [
              mins !== null ? `${mins} min` : null,
              sess.completedSets > 0
                ? `${sess.completedSets} ${sess.completedSets === 1 ? "série" : "séries"}`
                : null,
              sess.detail ?? null,
            ].filter(Boolean) as string[];
            const href = sess.href ?? `/app/historico/${sess.id}?from=${encodeURIComponent("/app")}`;
            return (
              <TimelineRow
                key={sess.id}
                day={day}
                monthShort={monthShort}
                dotClassName="bg-[#CDEF7F]"
                isFirst={idx === 0}
                isLast={idx === items.length - 1}
              >
                <Link
                  href={href}
                  aria-label={`${title}${groups ? `, ${groups}` : ""}, concluído${
                    stats.length ? `, ${stats.join(", ")}` : ""
                  }. Abrir detalhes`}
                  className="flex min-h-[44px] items-center gap-3 rounded-[16px] border border-[#2C322E] bg-[#191D1B] py-3 pl-3.5 pr-3 transition-colors hover:border-[#495249] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CDEF7F]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-bold uppercase tracking-wide text-[#CDEF7F]">
                      {title}
                    </p>
                    {groups && (
                      <p className="mt-0.5 break-words text-[15px] font-semibold leading-snug text-[#F3F5F1]">
                        {groups}
                      </p>
                    )}
                    {stats.length > 0 && (
                      <p className="mt-1 text-[12px] tabular-nums text-[#A7ADA7]">
                        {stats.join(" · ")}
                      </p>
                    )}
                  </div>
                  <CheckCircle2
                    className="h-5 w-5 shrink-0 text-[#CDEF7F]"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#A7ADA7]" aria-hidden="true" />
                </Link>
              </TimelineRow>
            );
          })}
        </ol>
      )}
    </section>
  );
}
