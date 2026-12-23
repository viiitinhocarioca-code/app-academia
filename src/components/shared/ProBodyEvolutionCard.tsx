"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Lock, Plus, Scale } from "lucide-react";
import { formatDeltaPt } from "@/modules/body-evolution/contracts";
import { Card } from "@/components/ui/primitives";
import { WeighingFormModal } from "@/components/student/body-evolution/WeighingFormModal";
import {
  formatBrDate,
  formatKgPt,
  type BodyEvolutionOverviewPayload,
} from "@/components/student/body-evolution/types";

interface ProBodyEvolutionCardProps {
  role: "TRAINER" | "NUTRITIONIST";
  studentId: string;
}

export function ProBodyEvolutionCard({
  role,
  studentId,
}: ProBodyEvolutionCardProps) {
  const apiBase =
    role === "TRAINER"
      ? `/api/trainer/students/${studentId}/body-evolution`
      : `/api/nutritionist/patients/${studentId}/body-evolution`;

  const [data, setData] = useState<BodyEvolutionOverviewPayload | null>(null);
  const [revoked, setRevoked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(apiBase, { cache: "no-store" });
      if (res.status === 403) {
        setRevoked(true);
        setData(null);
        return;
      }
      if (res.ok) {
        setRevoked(false);
        setData((await res.json()) as BodyEvolutionOverviewPayload);
      }
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-[#CDFA48]" />
          <h2 className="text-sm font-semibold text-[#F5F5F5]">
            Evolução Corporal {role === "TRAINER" ? "(Protocolo)" : "(Nutrição)"}
          </h2>
        </div>

        {!revoked && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[#CDFA48] px-3 text-[11px] font-bold text-[#090909]"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar avaliação
            </button>
            <a
              href={`${apiBase}/report?format=pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/15 px-3 text-[11px] font-medium text-[#F5F5F5]"
            >
              <Download className="h-3.5 w-3.5" />
              PDF
            </a>
          </div>
        )}
      </div>

      {loading ? (
        <div className="h-20 animate-pulse rounded-xl bg-[#242424]" />
      ) : revoked ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p>
            O aluno ainda não liberou os dados corporais para você. Peça para ele abrir Evolução Corporal → Dispositivos → Privacidade e compartilhamento.
          </p>
        </div>
      ) : !data || data.summary.totalConfirmed === 0 ? (
        <p className="text-xs text-[#A1A1AA]">
          Nenhuma pesagem registrada ainda. Avaliações salvas aqui não alteram automaticamente treinos ou dietas.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#242424] p-2.5">
              <p className="text-[10px] text-[#A1A1AA]">Inicial</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-[#F5F5F5]">
                {formatKgPt(data.summary.initialWeightKg)}
              </p>
            </div>
            <div className="rounded-xl bg-[#242424] p-2.5">
              <p className="text-[10px] text-[#A1A1AA]">Atual</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-[#CDFA48]">
                {formatKgPt(data.summary.currentWeightKg)}
              </p>
            </div>
            <div className="rounded-xl bg-[#242424] p-2.5">
              <p className="text-[10px] text-[#A1A1AA]">Variação</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-[#F5F5F5]">
                {formatDeltaPt(data.summary.totalDeltaKg, "kg")}
              </p>
            </div>
          </div>

          <ul className="divide-y divide-white/10 text-xs">
            {data.history.slice(0, 5).map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-2 py-2">
                <span className="tabular-nums text-[#D4D4D8]">
                  {formatBrDate(h.localDate)} · <strong>{formatKgPt(h.weightKg)}</strong>
                </span>
                <span className="truncate text-[11px] text-[#A1A1AA]">
                  {h.sourceLabel}
                </span>
              </li>
            ))}
          </ul>

          <p className="text-[10px] text-[#A1A1AA]">
            {role === "NUTRITIONIST"
              ? "Dados corporais não alteram planos alimentares ou metas calóricas automaticamente."
              : "Histórico preservado independentemente da troca de ficha ou protocolo."}
          </p>
        </div>
      )}

      <WeighingFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={load}
        endpoint={apiBase}
        defaultHeightCm={data?.student.heightCm ?? null}
        title={
          role === "TRAINER"
            ? "Nova avaliação corporal (Personal)"
            : "Nova avaliação corporal (Nutricionista)"
        }
        isProfessional
      />
    </Card>
  );
}
