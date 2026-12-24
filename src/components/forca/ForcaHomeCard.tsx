"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { StudentForcaDTO } from "@/modules/forca/service";
import { brDate } from "./ui";

const TODAY = {
  NORMAL: "Treino completo liberado hoje",
  SHORT: "Hoje, treino curto",
  REST: "Hoje é dia de descansar",
  EMERGENCY: "Procure atendimento médico",
} as const;

/** Aparece só para quem está no acompanhamento. */
export function ForcaHomeCard() {
  const [data, setData] = useState<StudentForcaDTO | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/forca", { cache: "no-store" })
      .then(async (res) => {
        if (res.ok && !cancelled) setData((await res.json()) as StudentForcaDTO);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  if (!data?.enrollment) return null;

  const decision = data.wellness?.decision;
  const dotColor = data.enrollment.needsClearance
    ? "bg-amber-400"
    : decision === "EMERGENCY"
      ? "bg-red-400"
      : decision === "REST" || decision === "SHORT"
        ? "bg-amber-400"
        : "bg-[#CBEA77]";

  const title = data.enrollment.needsClearance
    ? "Falta a liberação do médico"
    : decision
      ? TODAY[decision]
      : "Como você está hoje?";
  const next = data.treatment?.nextDate;
  const detail = [
    next && `Próxima aplicação: ${next === data.today ? "hoje" : brDate(next)}`,
    data.treatment && !next && "Confirme a data da próxima aplicação",
    !data.weekly && "check-in da semana pendente",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href="/app/forca"
      className="flex min-h-[64px] items-center justify-between gap-3 rounded-[16px] border border-[#2D302D] bg-[#181A19] px-4 py-3 transition-colors hover:bg-[#222422]"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} aria-hidden="true" />
        <span className="min-w-0">
          <strong className="block truncate text-sm font-bold text-[#F5F5F5]">{title}</strong>
          {detail && <span className="mt-0.5 block truncate text-xs text-[#A1A1AA]">{detail}</span>}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
    </Link>
  );
}
