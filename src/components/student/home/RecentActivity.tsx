"use client";

import Link from "next/link";
import { CheckCircle2, ChevronRight } from "lucide-react";
import {
  formatDuration,
  formatShortDatePt,
  type StudentHomePayload,
} from "./types";

interface RecentActivityProps {
  recentSessions: StudentHomePayload["recentSessions"];
}

export function RecentActivity({ recentSessions }: RecentActivityProps) {
  return (
    <section aria-labelledby="recent-activity-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="recent-activity-heading"
          className="text-[17px] font-bold tracking-tight text-[#F5F5F5]"
        >
          Atividade recente
        </h2>
        <Link
          href="/app/historico"
          className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F5]"
        >
          Histórico
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {recentSessions.length === 0 ? (
        <div className="rounded-[16px] border border-[#2D302D] bg-[#181A19] px-4 py-4">
          <p className="text-sm text-[#A1A1AA]">
            Nenhum treino registrado ainda. Conclua sua primeira sessão para acompanhar o histórico real aqui.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#2D302D]/80 overflow-hidden rounded-[16px] border border-[#2D302D] bg-[#181A19]">
          {recentSessions.slice(0, 4).map((sess) => {
            const isCompleted = sess.status === "COMPLETED";
            return (
              <Link
                key={sess.id}
                href="/app/historico"
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[#222422]"
              >
                <CheckCircle2
                  className={`h-5 w-5 shrink-0 ${
                    isCompleted ? "text-[#CBEA77]" : "text-amber-400"
                  }`}
                  strokeWidth={1.9}
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#F5F5F5]">
                    {sess.dayLabel}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#A1A1AA]">
                    {formatShortDatePt(sess.startedAt)} ·{" "}
                    {formatDuration(sess.durationSeconds)}
                    {sess.completedSets > 0 ? ` · ${sess.completedSets} séries` : ""}
                    {!isCompleted ? " · Parcial" : ""}
                  </p>
                </div>

                <ChevronRight className="h-4 w-4 shrink-0 text-[#A1A1AA]" />
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
