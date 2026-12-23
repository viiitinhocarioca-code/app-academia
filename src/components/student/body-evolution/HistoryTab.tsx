"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatDeltaPt } from "@/modules/body-evolution/contracts";
import { formatBrDate, formatKgPt, type BodyHistoryRow } from "./types";

export function HistoryTab({ history }: { history: BodyHistoryRow[] }) {
  if (history.length === 0) {
    return (
      <div className="rounded-[18px] border border-dashed border-[#2D302D] bg-[#181A19] p-6 text-center space-y-1.5">
        <p className="text-sm font-semibold text-[#F5F5F5]">Sem pesagens no histórico</p>
        <p className="text-xs text-[#A1A1AA]">
          Cada pesagem registrada cria um item permanente que não é reiniciado ao trocar de treino ou nutricionista.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[18px] border border-[#2D302D] bg-[#181A19]">
      <div className="grid grid-cols-[64px_1fr_1fr_20px] gap-2 border-b border-[#2D302D] bg-[#1F2220] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-[#A1A1AA]">
        <span>Data</span>
        <span>Peso / Var.</span>
        <span>Origem</span>
        <span />
      </div>

      <ul className="divide-y divide-[#2D302D]/70">
        {history.map((row) => (
          <li key={row.id}>
            <Link
              href={`/app/evolucao-corporal/${row.id}`}
              className="grid min-h-[58px] grid-cols-[64px_1fr_1fr_20px] items-center gap-2 px-3 py-2.5 transition-colors hover:bg-[#222422]"
            >
              <span className="text-xs font-semibold tabular-nums text-[#F5F5F5]">
                {formatBrDate(row.localDate)}
              </span>

              <div className="min-w-0">
                <p className="text-xs font-bold tabular-nums text-[#F5F5F5]">
                  {formatKgPt(row.weightKg)}
                </p>
                <p className="truncate text-[10px] tabular-nums text-[#A1A1AA]">
                  {row.isInitialRecord
                    ? "Registro inicial"
                    : formatDeltaPt(row.deltaFromPreviousKg, "kg")}
                </p>
              </div>

              <div className="min-w-0">
                <p className="truncate text-xs text-[#D4D4D8]">{row.sourceLabel}</p>
                {row.deviceManufacturer && (
                  <p className="truncate text-[10px] text-[#A1A1AA]">
                    {row.deviceManufacturer}
                  </p>
                )}
              </div>

              <ChevronRight className="h-4 w-4 text-[#A1A1AA]" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
