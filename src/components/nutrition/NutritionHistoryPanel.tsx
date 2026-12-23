"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, History, Pencil, RotateCcw } from "lucide-react";
import { NutritionBottomSheet } from "./NutritionBottomSheet";
import { NutritionFoodBadge } from "./NutritionFoodBadge";
import {
  allowsStudentGramAdjustment,
  type MealLogItemSpec,
  type NutritionTotals,
} from "@/modules/nutrition/calculator";
import { formatFoodQuantity } from "@/modules/nutrition/media-catalog";

interface HistoryLogDTO {
  id: string;
  mealPlanMealId: string | null;
  slotType?: string | null;
  mealTitleSnapshot: string;
  localDate: string;
  loggedTime: string | null;
  selectedOption: string | null;
  status: "PENDING" | "BUILDING" | "PARTIAL" | "COMPLETED" | "SKIPPED";
  itemsJson: MealLogItemSpec[];
  prescribedTotalsJson?: NutritionTotals | null;
  consumedTotalsJson: NutritionTotals | null;
  substitutionsJson: Array<{ fromName: string; toName: string }>;
  changeLogJson: Array<{ at: string; action: string; reason?: string }>;
  notes: string | null;
}

interface HistoryResponse {
  period: "day" | "week" | "month";
  startDate: string;
  endDate: string;
  totalLogs: number;
  substitutionsCount: number;
  totals: NutritionTotals;
  logs: HistoryLogDTO[];
}

const WEEKDAYS_PT = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];
const MONTHS_SHORT_PT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

function formatHistoryDateHeading(dateStr: string, todayStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0));
  const label = `${d} ${MONTHS_SHORT_PT[(m || 1) - 1]}`;
  if (dateStr === todayStr) return `Hoje · ${label}`;
  return `${WEEKDAYS_PT[dt.getUTCDay()]} · ${label}`;
}

const STATUS_LABEL: Record<string, string> = {
  COMPLETED: "Registrada",
  PARTIAL: "Parcial",
  SKIPPED: "Não realizada",
  BUILDING: "Em montagem",
  PENDING: "Pendente",
};

/**
 * Tela 14 — Histórico (Layout 01 · Clássico).
 * - Agrupa registros por data com miniatura, título, resumo e seta.
 * - Tocar abre Bottom Sheet com snapshot real (prescrito × consumido, macros, substituições, edições).
 */
export function NutritionHistoryPanel({
  selectedDate,
  todayDate,
  onRepeatValidated,
  onDataChanged,
}: {
  selectedDate: string;
  todayDate: string;
  onRepeatValidated: (payload: {
    logId: string;
    targetMealId: string;
    items: MealLogItemSpec[];
    mealTitle: string;
  }) => Promise<void>;
  onDataChanged: () => Promise<void>;
}) {
  const [period, setPeriod] = useState<"day" | "week" | "month">("week");
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<HistoryLogDTO | null>(null);
  const [editingMode, setEditingMode] = useState(false);
  const [editItems, setEditItems] = useState<Record<string, string>>({});
  const [editReason, setEditReason] = useState("");
  const [saving, setSaving] = useState(false);

  const canCorrectSelected = selectedLog
    ? allowsStudentGramAdjustment(selectedLog.slotType, selectedLog.mealTitleSnapshot)
    : false;

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/student/nutrition/history?period=${period}&date=${encodeURIComponent(selectedDate)}`,
        { cache: "no-store" },
      );
      if (res.ok) {
        setData((await res.json()) as HistoryResponse);
      }
    } finally {
      setLoading(false);
    }
  }, [period, selectedDate]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadHistory();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadHistory]);

  const grouped = useMemo(() => {
    if (!data?.logs) return [];
    const map = new Map<string, HistoryLogDTO[]>();
    for (const log of data.logs) {
      const list = map.get(log.localDate) ?? [];
      list.push(log);
      map.set(log.localDate, list);
    }
    return Array.from(map.entries());
  }, [data]);

  async function handleRepeat(log: HistoryLogDTO) {
    setError(null);
    setFeedback(null);
    const res = await fetch("/api/student/nutrition/validate-repeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        logId: log.id,
        targetMealPlanMealId: log.mealPlanMealId ?? undefined,
      }),
    });
    const json = (await res.json()) as {
      valid: boolean;
      reasons?: string[];
      targetMealId?: string;
      items?: MealLogItemSpec[];
    };
    if (!res.ok || !json.valid || !json.targetMealId) {
      setError(
        json.reasons?.join(" ") ||
          "Esta refeição não é mais compatível com o plano alimentar vigente.",
      );
      return;
    }
    setSelectedLog(null);
    await onRepeatValidated({
      logId: log.id,
      targetMealId: json.targetMealId,
      items: json.items ?? log.itemsJson,
      mealTitle: log.mealTitleSnapshot,
    });
    setFeedback(`"${log.mealTitleSnapshot}" repetida com validação do plano vigente.`);
    await loadHistory();
    await onDataChanged();
  }

  async function handleSaveCorrection() {
    if (!selectedLog || saving) return;
    setSaving(true);
    setError(null);
    try {
      const updatedItems = (selectedLog.itemsJson ?? []).map((it, idx) => {
        const raw = editItems[`${idx}`];
        const parsed = raw !== undefined ? Number(raw.replace(",", ".")) : NaN;
        const g = Number.isFinite(parsed) && parsed >= 0 ? parsed : it.grams;
        return { ...it, grams: g, consumedGrams: g };
      });
      const res = await fetch(`/api/student/nutrition/logs/${selectedLog.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: updatedItems,
          reason: editReason.trim() || "Correção de quantidade consumida",
        }),
      });
      if (!res.ok) {
        setError("Não foi possível salvar a correção.");
        return;
      }
      setEditingMode(false);
      setSelectedLog(null);
      setEditReason("");
      setFeedback("Correção salva e macronutrientes recalculados.");
      await loadHistory();
      await onDataChanged();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[20px] font-bold tracking-tight text-[#F3F5F0]">
          Registros de refeições
        </h2>
        <div className="inline-flex rounded-full border border-[#363B36] bg-[#1A1D1A] p-0.5 text-[11px]">
          {[
            { id: "day", label: "Dia" },
            { id: "week", label: "Semana" },
            { id: "month", label: "Mês" },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id as typeof period)}
              className={`min-h-[30px] rounded-full px-3 font-semibold transition-colors ${
                period === p.id
                  ? "bg-[#D0ED83] text-[#0E1110]"
                  : "text-[#A7ADA7] hover:text-[#F3F5F0]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[14px] bg-red-500/12 p-3 text-[12px] text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="flex items-center gap-2 rounded-[14px] bg-[#20281D] p-3 text-[12px] text-[#D0ED83]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-20 animate-pulse rounded-[16px] bg-[#1A1D1A]" />
          <div className="h-20 animate-pulse rounded-[16px] bg-[#1A1D1A]" />
        </div>
      ) : grouped.length === 0 ? (
        <div className="rounded-[16px] border border-[#363B36] bg-[#1A1D1A] p-6 text-center text-[13px] text-[#A7ADA7]">
          <History className="mx-auto mb-2 h-6 w-6 text-[#687068]" aria-hidden="true" />
          Nenhum registro alimentar neste período.
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(([dateStr, logs]) => (
            <section key={dateStr} className="space-y-2.5">
              <h3 className="text-[13px] font-medium text-[#A7ADA7]">
                {formatHistoryDateHeading(dateStr, todayDate)}
              </h3>
              <div className="space-y-2.5">
                {logs.map((log) => {
                  const firstItem = log.itemsJson?.[0];
                  const shortDesc = log.selectedOption
                    ? log.selectedOption
                    : log.itemsJson && log.itemsJson.length > 0
                      ? log.itemsJson
                          .slice(0, 2)
                          .map((i) => i.name.split(" ")[0])
                          .join(" e ")
                      : STATUS_LABEL[log.status] ?? log.status;
                  const slotHint =
                    log.slotType ??
                    (log.mealTitleSnapshot.toLowerCase().includes("almo")
                      ? "LUNCH"
                      : log.mealTitleSnapshot.toLowerCase().includes("janta")
                        ? "DINNER"
                        : null);

                  return (
                    <button
                      key={log.id}
                      type="button"
                      onClick={() => {
                        setEditingMode(false);
                        const map: Record<string, string> = {};
                        (log.itemsJson ?? []).forEach((it, idx) => {
                          map[`${idx}`] = String(it.consumedGrams ?? it.grams);
                        });
                        setEditItems(map);
                        setEditReason("");
                        setSelectedLog(log);
                      }}
                      className="flex min-h-[78px] w-full items-center gap-3.5 rounded-[16px] border border-[#363B36] bg-[#1A1D1A] p-3 text-left transition-colors hover:border-[#4F564F]"
                    >
                      <NutritionFoodBadge
                        name={log.mealTitleSnapshot}
                        imageUrl={firstItem?.imageUrl}
                        imageKey={firstItem?.imageKey}
                        foodSlug={firstItem?.foodSlug}
                        slotType={slotHint}
                        kind={slotHint ? "meal" : "food"}
                        size="thumb"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[16px] font-bold text-[#F3F5F0]">
                          {log.mealTitleSnapshot}
                        </p>
                        <p className="truncate text-[13px] text-[#A7ADA7]">
                          {shortDesc}
                          {log.loggedTime ? ` · ${log.loggedTime}` : ""}
                        </p>
                      </div>
                      <ChevronRight
                        className="h-5 w-5 shrink-0 text-[#A7ADA7]"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          <p className="pt-1 text-[12px] text-[#A7ADA7]">
            Toque em uma refeição para ver os itens registrados.
          </p>
        </div>
      )}

      {/* Bottom Sheet: Snapshot histórico real + Correção + Repetir */}
      <NutritionBottomSheet
        open={Boolean(selectedLog)}
        onClose={() => {
          setSelectedLog(null);
          setEditingMode(false);
        }}
        title={selectedLog?.mealTitleSnapshot ?? "Registro"}
        subtitle={
          selectedLog
            ? `${selectedLog.localDate}${
                selectedLog.loggedTime ? ` · ${selectedLog.loggedTime}` : ""
              } · ${STATUS_LABEL[selectedLog.status] ?? selectedLog.status}`
            : undefined
        }
      >
        {selectedLog && (!editingMode || !canCorrectSelected) && (
          <div className="space-y-4 text-[13px]">
            <ul className="divide-y divide-white/[0.08]">
              {(selectedLog.itemsJson ?? []).map((it, idx) => (
                <li
                  key={`${idx}-${it.name}`}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="break-words font-medium text-[#F3F5F0]">{it.name}</p>
                    {it.prescribedGrams !== undefined &&
                      it.prescribedGrams !== (it.consumedGrams ?? it.grams) && (
                        <p className="text-[11px] text-[#A7ADA7]">
                          Prescrito: {formatFoodQuantity(it.prescribedGrams, it.unit)}
                        </p>
                      )}
                  </div>
                  <span className="shrink-0 font-bold tabular-nums text-[#D0ED83]">
                    {formatFoodQuantity(it.consumedGrams ?? it.grams, it.unit)}
                  </span>
                </li>
              ))}
            </ul>

            {selectedLog.consumedTotalsJson && selectedLog.status !== "SKIPPED" && (
              <div className="grid grid-cols-4 gap-2 rounded-[14px] bg-[#1A1D1A] p-3 text-center text-[11px]">
                <div>
                  <p className="text-[#A7ADA7]">Kcal</p>
                  <p className="font-bold tabular-nums text-[#D0ED83]">
                    {selectedLog.consumedTotalsJson.hasCompleteComposition
                      ? Math.round(selectedLog.consumedTotalsJson.energyKcal)
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[#A7ADA7]">Prot.</p>
                  <p className="font-bold tabular-nums text-[#F3F5F0]">
                    {selectedLog.consumedTotalsJson.hasCompleteComposition
                      ? `${selectedLog.consumedTotalsJson.proteinGrams.toFixed(0)}g`
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[#A7ADA7]">Carb.</p>
                  <p className="font-bold tabular-nums text-[#F3F5F0]">
                    {selectedLog.consumedTotalsJson.hasCompleteComposition
                      ? `${selectedLog.consumedTotalsJson.carbsGrams.toFixed(0)}g`
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[#A7ADA7]">Fibra</p>
                  <p className="font-bold tabular-nums text-[#F3F5F0]">
                    {selectedLog.consumedTotalsJson.hasCompleteComposition
                      ? `${selectedLog.consumedTotalsJson.fiberGrams.toFixed(1)}g`
                      : "—"}
                  </p>
                </div>
              </div>
            )}

            {Array.isArray(selectedLog.substitutionsJson) &&
              selectedLog.substitutionsJson.length > 0 && (
                <p className="rounded-[12px] bg-[#20281D] p-3 text-[12px] text-[#D0ED83]">
                  <strong>Substituições: </strong>
                  {selectedLog.substitutionsJson
                    .map((s) => `${s.fromName} → ${s.toName}`)
                    .join(", ")}
                </p>
              )}

            {selectedLog.notes && (
              <p className="text-[12px] text-[#A7ADA7]">
                <strong className="text-[#F3F5F0]">Obs.: </strong>
                {selectedLog.notes}
              </p>
            )}

            {Array.isArray(selectedLog.changeLogJson) &&
              selectedLog.changeLogJson.length > 1 && (
                <p className="text-[11px] text-[#A7ADA7]">
                  Editado {selectedLog.changeLogJson.length - 1} vez(es).
                </p>
              )}

            {(canCorrectSelected ||
              (selectedLog.status !== "SKIPPED" && selectedLog.mealPlanMealId)) && (
              <div
                className={`grid gap-2.5 pt-1 ${
                  canCorrectSelected &&
                  selectedLog.status !== "SKIPPED" &&
                  selectedLog.mealPlanMealId
                    ? "grid-cols-2"
                    : "grid-cols-1"
                }`}
              >
                {canCorrectSelected && (
                  <button
                    type="button"
                    onClick={() => setEditingMode(true)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-[14px] border border-[#363B36] bg-[#1A1D1A] font-semibold text-[#F3F5F0]"
                  >
                    <Pencil className="h-4 w-4 text-[#D0ED83]" aria-hidden="true" />
                    Corrigir
                  </button>
                )}
                {selectedLog.status !== "SKIPPED" && selectedLog.mealPlanMealId && (
                  <button
                    type="button"
                    onClick={() => void handleRepeat(selectedLog)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-[14px] bg-[#D0ED83] font-bold text-[#0E1110]"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Repetir
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {selectedLog && editingMode && canCorrectSelected && (
          <div className="space-y-3 text-[13px]">
            {(selectedLog.itemsJson ?? []).map((it, idx) => (
              <div
                key={`${idx}-${it.name}`}
                className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5"
              >
                <span className="truncate text-[#F3F5F0]">{it.name}</span>
                <label className="flex shrink-0 items-center gap-1.5">
                  <input
                    inputMode="decimal"
                    value={editItems[`${idx}`] ?? String(it.consumedGrams ?? it.grams)}
                    onChange={(e) =>
                      setEditItems((prev) => ({ ...prev, [`${idx}`]: e.target.value }))
                    }
                    className="h-10 w-20 rounded-[10px] border border-[#363B36] bg-[#0E1110] px-2 text-center font-bold tabular-nums text-[#F3F5F0]"
                  />
                  <span className="text-[#A7ADA7]">{it.unit ?? "g"}</span>
                </label>
              </div>
            ))}
            <input
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="Motivo da correção (opcional)"
              className="min-h-[44px] w-full rounded-[12px] border border-[#363B36] bg-[#0E1110] px-3.5 text-[#F3F5F0]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEditingMode(false)}
                className="min-h-[46px] rounded-[14px] border border-[#363B36] bg-[#1A1D1A] font-semibold text-[#F3F5F0]"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveCorrection()}
                className="min-h-[46px] rounded-[14px] bg-[#D0ED83] font-bold text-[#0E1110]"
              >
                {saving ? "Salvando..." : "Salvar correção"}
              </button>
            </div>
          </div>
        )}
      </NutritionBottomSheet>
    </div>
  );
}
