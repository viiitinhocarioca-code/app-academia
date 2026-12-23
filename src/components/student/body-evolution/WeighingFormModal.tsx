"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import {
  BODY_METRICS_CATALOG,
  type BodyMeasurementInput,
} from "@/modules/body-evolution/contracts";

interface WeighingFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  endpoint?: string;
  defaultHeightCm?: number | null;
  title?: string;
  isProfessional?: boolean;
}

const COMPLETE_FIELDS = BODY_METRICS_CATALOG.filter(
  (m) =>
    m.code !== "weight_kg" &&
    m.code !== "height_cm" &&
    m.code !== "bmi",
);

export function WeighingFormModal({
  open,
  onClose,
  onSaved,
  endpoint = "/api/student/body-evolution",
  defaultHeightCm = null,
  title = "Registrar pesagem",
  isProfessional = false,
}: WeighingFormModalProps) {
  const [mode, setMode] = useState<"simple" | "complete">(
    isProfessional ? "complete" : "simple",
  );
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState(defaultHeightCm ? String(defaultHeightCm) : "");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  });
  const [notes, setNotes] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedWeight = Number(weight.replace(",", "."));
    if (!Number.isFinite(parsedWeight) || parsedWeight < 15 || parsedWeight > 450) {
      setError("Informe um peso válido entre 15 kg e 450 kg.");
      return;
    }

    const parsedHeight = height.trim() ? Number(height.replace(",", ".")) : null;
    if (parsedHeight !== null && (!Number.isFinite(parsedHeight) || parsedHeight < 50 || parsedHeight > 260)) {
      setError("Altura inválida (use cm, ex.: 175).");
      return;
    }

    const measuredAt = new Date(`${date}T${time || "08:00"}:00`);
    const measurements: BodyMeasurementInput[] = [];

    if (mode === "complete") {
      for (const field of COMPLETE_FIELDS) {
        const raw = (values[field.code] ?? "").trim();
        if (!raw) continue;
        const num = Number(raw.replace(",", "."));
        if (!Number.isFinite(num)) {
          setError(`Valor inválido para ${field.namePt}.`);
          return;
        }
        measurements.push({
          metricCode: field.code,
          value: num,
          unit: units[field.code] || field.unit,
          origin: field.isEstimatedByDefault ? "ESTIMATED" : "MANUAL",
          manufacturerScaleTag: manufacturer.trim() || null,
        });
      }
    }

    setSaving(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weightKg: parsedWeight,
          heightCm: parsedHeight,
          measuredAt: Number.isNaN(measuredAt.getTime())
            ? new Date().toISOString()
            : measuredAt.toISOString(),
          sourceType: isProfessional
            ? "PROFESSIONAL_ASSESSMENT"
            : mode === "complete"
              ? "MANUAL_COMPLETE"
              : "MANUAL_SIMPLE",
          measurementOrigin: isProfessional ? "MEASURED" : "MANUAL",
          deviceManufacturer: manufacturer.trim() || null,
          notes: notes.trim() || null,
          measurements,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Não foi possível salvar o registro.");
        return;
      }
      setWeight("");
      setNotes("");
      setValues({});
      await onSaved();
      onClose();
    } catch {
      setError("Erro de conexão ao salvar registro.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="max-h-[92dvh] w-full max-w-[500px] overflow-y-auto rounded-t-[24px] border border-[#2D302D] bg-[#141615] p-4 sm:rounded-[24px] sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#F5F5F5]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2D302D] bg-[#1F2220] text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isProfessional && (
          <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-[14px] border border-[#2D302D] bg-[#1B1E1C] p-1">
            <button
              type="button"
              onClick={() => setMode("simple")}
              className={`min-h-[38px] rounded-[10px] text-xs font-semibold transition-colors ${
                mode === "simple"
                  ? "bg-[#CBEA77] text-[#0D0F0F]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F5]"
              }`}
            >
              Pesagem simples
            </button>
            <button
              type="button"
              onClick={() => setMode("complete")}
              className={`min-h-[38px] rounded-[10px] text-xs font-semibold transition-colors ${
                mode === "complete"
                  ? "bg-[#CBEA77] text-[#0D0F0F]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F5]"
              }`}
            >
              Avaliação completa
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div className="rounded-[12px] border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1 text-xs">
              <span className="text-[#A1A1AA]">Peso (kg) *</span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="ex.: 82,4"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                required
                className="min-h-[44px] w-full rounded-[12px] border border-[#2D302D] bg-[#1E211F] px-3 text-sm text-[#F5F5F5] focus:border-[#CBEA77] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#A1A1AA]">Altura (cm)</span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="ex.: 178"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[#2D302D] bg-[#1E211F] px-3 text-sm text-[#F5F5F5] focus:border-[#CBEA77] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1 text-xs">
              <span className="text-[#A1A1AA]">Data</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[#2D302D] bg-[#1E211F] px-3 text-xs text-[#F5F5F5]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#A1A1AA]">Horário</span>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[#2D302D] bg-[#1E211F] px-3 text-xs text-[#F5F5F5]"
              />
            </label>
          </div>

          {mode === "complete" && (
            <div className="space-y-2.5 rounded-[14px] border border-[#2D302D] bg-[#181A19] p-3">
              <p className="text-[11px] leading-relaxed text-[#A1A1AA]">
                Indicadores opcionais. Valores de bioimpedância são estimativas — deixe em branco os que não possuir (não serão convertidos em zero).
              </p>
              <label className="block space-y-1 text-xs">
                <span className="text-[#A1A1AA]">Equipamento / fabricante (opcional)</span>
                <input
                  type="text"
                  placeholder="Ex.: InBody 270, Withings Body Comp..."
                  value={manufacturer}
                  onChange={(e) => setManufacturer(e.target.value)}
                  className="min-h-[40px] w-full rounded-[10px] border border-[#2D302D] bg-[#222422] px-3 text-xs text-[#F5F5F5]"
                />
              </label>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {COMPLETE_FIELDS.map((field) => (
                  <label key={field.code} className="space-y-1 text-[11px]">
                    <span className="flex items-center justify-between gap-1 text-[#A1A1AA]">
                      <span className="truncate">{field.namePt}</span>
                      {field.isProprietaryIndex && (
                        <span className="shrink-0 text-[9px] text-amber-300">
                          índice próprio
                        </span>
                      )}
                    </span>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="—"
                        value={values[field.code] ?? ""}
                        onChange={(e) =>
                          setValues((prev) => ({
                            ...prev,
                            [field.code]: e.target.value,
                          }))
                        }
                        className="min-h-[38px] min-w-0 flex-1 rounded-[10px] border border-[#2D302D] bg-[#222422] px-2.5 text-xs text-[#F5F5F5]"
                      />
                      {field.altUnit ? (
                        <select
                          aria-label={`Unidade de ${field.namePt}`}
                          value={units[field.code] || field.unit}
                          onChange={(e) =>
                            setUnits((prev) => ({
                              ...prev,
                              [field.code]: e.target.value,
                            }))
                          }
                          className="min-h-[38px] rounded-[10px] border border-[#2D302D] bg-[#222422] px-2 text-[11px] text-[#F5F5F5]"
                        >
                          <option value={field.unit}>{field.unit}</option>
                          <option value={field.altUnit}>{field.altUnit}</option>
                        </select>
                      ) : (
                        <span className="flex min-h-[38px] items-center rounded-[10px] border border-[#2D302D] bg-[#1E211F] px-2 text-[10px] text-[#A1A1AA]">
                          {field.unit}
                        </span>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          <label className="block space-y-1 text-xs">
            <span className="text-[#A1A1AA]">Observação opcional</span>
            <textarea
              rows={2}
              placeholder="Jejum, horário, contexto da medição..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-[12px] border border-[#2D302D] bg-[#1E211F] px-3 py-2 text-xs text-[#F5F5F5]"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] w-full rounded-full bg-[#CBEA77] text-sm font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189] disabled:opacity-50"
          >
            {saving ? "Salvando..." : "Salvar registro"}
          </button>
        </form>
      </div>
    </div>
  );
}
