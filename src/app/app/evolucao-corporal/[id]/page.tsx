"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Trash2 } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import {
  formatOriginLabelPt,
  formatSourceLabelPt,
  type BodyAssessmentDTO,
} from "@/modules/body-evolution/contracts";
import {
  formatBrDateFull,
  formatKgPt,
} from "@/components/student/body-evolution/types";

interface DetailPayload {
  assessment: BodyAssessmentDTO;
  auditLogs: Array<{ id: string; action: string; actorRole: string | null; createdAt: string }>;
}

export default function BodyAssessmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [data, setData] = useState<DetailPayload | null>(null);
  const [weight, setWeight] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/student/body-evolution/${id}`, { cache: "no-store" });
    if (!res.ok) {
      setErr("Registro não encontrado ou sem permissão.");
      return;
    }
    const json = (await res.json()) as DetailPayload;
    setData(json);
    setWeight(String(json.assessment.weightKg));
    setNotes(json.assessment.notes ?? "");
  }, [id]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number(weight.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < 15 || parsed > 450) {
      setErr("Peso inválido.");
      return;
    }
    setSaving(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/student/body-evolution/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weightKg: parsed, notes: notes.trim() || null }),
      });
      if (!res.ok) {
        setErr("Erro ao salvar alteração.");
        return;
      }
      setMsg("Registro atualizado com rastreabilidade salva.");
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmShared() {
    const res = await fetch(`/api/student/body-evolution/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmMeasurement: true }),
    });
    if (res.ok) {
      setMsg("Medição confirmada e incluída nos gráficos!");
      await load();
    }
  }

  async function handleDelete() {
    const res = await fetch(`/api/student/body-evolution/${id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/app/evolucao-corporal?tab=historico");
    } else {
      setErr("Não foi possível excluir este registro.");
    }
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center gap-2.5">
          <Link
            href="/app/evolucao-corporal?tab=historico"
            aria-label="Voltar ao histórico"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="text-base font-bold text-[#F5F5F5]">Detalhes da pesagem</h1>
        </div>
      }
    >
      {err && !data ? (
        <div className="rounded-[16px] border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-200">
          {err}
        </div>
      ) : !data ? (
        <div className="h-44 animate-pulse rounded-[18px] bg-[#181A19]" />
      ) : (
        <div className="space-y-4">
          {msg && (
            <div className="rounded-[12px] border border-[#CBEA77]/30 bg-[#CBEA77]/10 px-3 py-2 text-xs text-[#e8ff9c]">
              {msg}
            </div>
          )}
          {err && (
            <div className="rounded-[12px] border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {err}
            </div>
          )}

          {data.assessment.needsUserConfirmation && (
            <div className="rounded-[16px] border border-amber-400/35 bg-amber-500/10 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-amber-100">
                Esta medição veio de uma balança compartilhada e aguarda sua confirmação.
              </p>
              <button
                type="button"
                onClick={() => void handleConfirmShared()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#CBEA77] px-4 text-xs font-bold text-[#0D0F0F]"
              >
                <CheckCircle2 className="h-4 w-4" />
                Confirmar que é minha pesagem
              </button>
            </div>
          )}

          <div className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-2">
            <p className="text-xs text-[#A1A1AA]">
              {formatBrDateFull(data.assessment.localDate)} ·{" "}
              {formatSourceLabelPt(data.assessment.sourceType)}
            </p>
            <p className="text-2xl font-bold tabular-nums text-[#CBEA77]">
              {formatKgPt(data.assessment.weightKg)}
            </p>
            <p className="text-[11px] text-[#A1A1AA]">
              Origem do dado: {formatOriginLabelPt(data.assessment.measurementOrigin)}
              {data.assessment.deviceManufacturer
                ? ` · ${data.assessment.deviceManufacturer}`
                : ""}
            </p>
          </div>

          {data.assessment.measurements.length > 0 && (
            <div className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-2">
              <h2 className="text-sm font-bold text-[#F5F5F5]">Indicadores registrados</h2>
              <ul className="divide-y divide-[#2D302D]/70 text-xs">
                {data.assessment.measurements.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#F5F5F5]">{m.namePt}</p>
                      <p className="text-[10px] text-[#A1A1AA]">
                        {formatOriginLabelPt(m.origin)}
                        {m.isProprietaryIndex ? " · Índice proprietário" : ""}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums text-[#F5F5F5]">
                      {m.value.toLocaleString("pt-BR")} {m.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <form
            onSubmit={handleSave}
            className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-3"
          >
            <h2 className="text-sm font-bold text-[#F5F5F5]">Editar registro</h2>
            <label className="block space-y-1 text-xs">
              <span className="text-[#A1A1AA]">Peso (kg)</span>
              <input
                type="text"
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="min-h-[42px] w-full rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 text-sm text-[#F5F5F5]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#A1A1AA]">Observações</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-[12px] border border-[#2D302D] bg-[#222422] px-3 py-2 text-xs text-[#F5F5F5]"
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] w-full rounded-full bg-[#CBEA77] text-xs font-bold text-[#0D0F0F] disabled:opacity-50"
            >
              {saving ? "Salvando..." : "Salvar alterações"}
            </button>
          </form>

          <div className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[#A1A1AA]">
              Rastreabilidade ({data.auditLogs.length})
            </h2>
            <ul className="space-y-1 text-[11px] text-[#A1A1AA]">
              {data.auditLogs.map((log) => (
                <li key={log.id} className="flex justify-between gap-2">
                  <span>{log.action}</span>
                  <span className="tabular-nums">
                    {new Date(log.createdAt).toLocaleString("pt-BR")}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[18px] border border-red-400/25 bg-[#181A19] p-4">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full border border-red-400/30 bg-red-500/10 text-xs font-semibold text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Excluir registro
              </button>
            ) : (
              <div className="space-y-2 text-xs">
                <p className="text-red-200">
                  Confirmar exclusão deste registro? O restante do histórico será preservado.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[38px] rounded-full border border-[#2D302D] bg-[#222422] text-[#F5F5F5]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    className="min-h-[38px] rounded-full bg-red-500 font-bold text-white"
                  >
                    Confirmar exclusão
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </StudentShell>
  );
}
