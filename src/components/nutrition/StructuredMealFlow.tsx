"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  Pencil,
} from "lucide-react";
import { NutritionBottomSheet } from "./NutritionBottomSheet";
import { formatPrepState, NutritionFoodBadge } from "./NutritionFoodBadge";
import {
  allowsStudentGramAdjustment,
  computeNutritionTotals,
  type AuthorizedSubstitutionSpec,
  type FixedFoodItemSpec,
  type MealConfigSpec,
  type MealLogItemSpec,
  type MealOptionSpec,
  type NutritionTotals,
} from "@/modules/nutrition/calculator";
import { formatFoodQuantity } from "@/modules/nutrition/media-catalog";

interface StructuredMealFlowProps {
  meal: {
    id: string;
    slotType: string;
    title: string;
    scheduledTime: string | null;
    modality: "FIXED" | "MULTIPLE_OPTIONS";
    notes: string | null;
    config: MealConfigSpec;
  };
  showCalories: boolean;
  showMacros: boolean;
  busy: boolean;
  initialOptionId?: string | null;
  onBack: () => void;
  onSaveFavorite: (payload: {
    name: string;
    selectedOptionId: string | null;
    selectedOptionName: string | null;
    items: MealLogItemSpec[];
    totals: NutritionTotals;
  }) => Promise<void>;
  onRegister: (payload: {
    selectedOption: string | null;
    status: "COMPLETED" | "PARTIAL";
    items: MealLogItemSpec[];
    substitutions: Array<{
      fromName: string;
      toName: string;
      fromFoodItemId?: string;
      toFoodItemId?: string;
      grams?: number;
    }>;
    notes: string | null;
  }) => Promise<void>;
}

/**
 * Telas 02, 03 e 08 — Layout 01 · Clássico (Opções completas).
 * - Exibe TODAS as opções simultaneamente como cards de rádio exclusivos para comparação.
 * - Cada card exibe miniatura 72×58 px, "Opção N", subtítulo opcional, radio verde-lima e TODOS os alimentos + quantidades.
 * - Funciona dinamicamente para 1, 3, 8+ opções e nomes longos sem cortar texto.
 * - Preserva substituições autorizadas, ajuste de consumo real e favoritos em Bottom Sheets compactos.
 */
export function StructuredMealFlow({
  meal,
  showCalories,
  showMacros,
  busy,
  initialOptionId,
  onBack,
  onSaveFavorite,
  onRegister,
}: StructuredMealFlowProps) {
  const options: MealOptionSpec[] = useMemo(() => {
    if (meal.modality === "FIXED") {
      return [
        {
          id: "fixed-default",
          name: meal.title,
          prepInstructions: meal.notes,
          items: meal.config.fixedItems ?? [],
        },
      ];
    }
    return meal.config.options ?? [];
  }, [meal]);

  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(() => {
    if (meal.modality === "FIXED") return "fixed-default";
    if (initialOptionId && options.some((o) => o.id === initialOptionId)) {
      return initialOptionId;
    }
    return options.length > 0 ? options[0].id : null;
  });

  const [subMap, setSubMap] = useState<Record<string, AuthorizedSubstitutionSpec>>({});
  const [consumedMap, setConsumedMap] = useState<Record<string, string>>({});
  const [saveAsFavorite, setSaveAsFavorite] = useState(false);
  const [notes, setNotes] = useState("");
  const [subSheetOpen, setSubSheetOpen] = useState(false);
  const [subSheetItem, setSubSheetItem] = useState<FixedFoodItemSpec | null>(null);
  const [consumeSheetOpen, setConsumeSheetOpen] = useState(false);
  const allowGramAdjustment = allowsStudentGramAdjustment(meal.slotType, meal.title);

  const selectedIndex = options.findIndex((o) => o.id === selectedOptionId);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  const builtItems: MealLogItemSpec[] = useMemo(() => {
    if (!selectedOption) return [];
    return selectedOption.items.map((orig) => {
      const sub = subMap[orig.foodItemId];
      const active = sub
        ? {
            foodItemId: sub.foodItemId,
            foodSlug: sub.foodSlug ?? null,
            imageKey: sub.imageKey ?? null,
            imageUrl: sub.imageUrl ?? null,
            name: sub.name,
            prescribedGrams: sub.equivalentGrams,
            unit: sub.unitLabel ?? "g",
            preparationState: sub.preparationState ?? null,
            substitutedFrom: orig.name,
            energyKcalPer100g: sub.energyKcalPer100g,
            carbsPer100g: sub.carbsPer100g,
            proteinPer100g: sub.proteinPer100g,
            fatPer100g: sub.fatPer100g,
            fiberPer100g: sub.fiberPer100g,
          }
        : {
            foodItemId: orig.foodItemId,
            foodSlug: orig.foodSlug ?? null,
            imageKey: orig.imageKey ?? null,
            imageUrl: orig.imageUrl ?? null,
            name: orig.name,
            prescribedGrams: orig.grams,
            unit: orig.unitLabel ?? "g",
            preparationState: orig.preparationState ?? null,
            substitutedFrom: null,
            energyKcalPer100g: orig.energyKcalPer100g,
            carbsPer100g: orig.carbsPer100g,
            proteinPer100g: orig.proteinPer100g,
            fatPer100g: orig.fatPer100g,
            fiberPer100g: orig.fiberPer100g,
          };

      const raw = allowGramAdjustment ? consumedMap[orig.foodItemId] : undefined;
      const parsed = raw !== undefined ? Number(raw.replace(",", ".")) : NaN;
      const consumedGrams =
        allowGramAdjustment && Number.isFinite(parsed) && parsed >= 0
          ? parsed
          : active.prescribedGrams;

      return {
        ...active,
        grams: consumedGrams,
        plannedGrams: active.prescribedGrams,
        consumedGrams,
      };
    });
  }, [selectedOption, subMap, consumedMap, allowGramAdjustment]);

  const prescribedTotals = useMemo(
    () => computeNutritionTotals(builtItems, "prescribed"),
    [builtItems],
  );
  const consumedTotals = useMemo(
    () => computeNutritionTotals(builtItems, "consumed"),
    [builtItems],
  );

  const isPartial =
    allowGramAdjustment &&
    builtItems.length > 0 &&
    builtItems.some((i) => (i.consumedGrams ?? 0) < (i.prescribedGrams ?? 0) * 0.9);

  const substitutableItems = selectedOption
    ? selectedOption.items.filter(
        (i) => Array.isArray(i.substitutions) && i.substitutions.length > 0,
      )
    : [];

  async function handleConfirm() {
    if (!selectedOption || builtItems.length === 0 || busy) return;
    if (saveAsFavorite) {
      await onSaveFavorite({
        name:
          meal.modality === "MULTIPLE_OPTIONS"
            ? `${meal.title} — ${selectedOption.name}`.slice(0, 100)
            : meal.title.slice(0, 100),
        selectedOptionId:
          meal.modality === "MULTIPLE_OPTIONS" ? selectedOption.id : null,
        selectedOptionName:
          meal.modality === "MULTIPLE_OPTIONS" ? selectedOption.name : null,
        items: builtItems,
        totals: prescribedTotals,
      });
    }
    const substitutions = Object.entries(subMap).map(([origId, sub]) => {
      const orig = selectedOption.items.find((i) => i.foodItemId === origId);
      return {
        fromName: orig?.name ?? "Item original",
        toName: sub.name,
        fromFoodItemId: origId,
        toFoodItemId: sub.foodItemId,
        grams: sub.equivalentGrams,
      };
    });
    await onRegister({
      selectedOption:
        meal.modality === "MULTIPLE_OPTIONS"
          ? `Opção ${selectedIndex + 1} · ${selectedOption.name}`
          : null,
      status: isPartial ? "PARTIAL" : "COMPLETED",
      items: builtItems,
      substitutions,
      notes: notes.trim() || null,
    });
  }

  return (
    <div className="space-y-4 pb-8">
      {/* Cabeçalho */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar para Alimentação"
          className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#D0ED83] hover:bg-[#1A1D1A]"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <h2 className="truncate text-[22px] font-bold leading-tight text-[#F3F5F0]">
            {meal.title}
          </h2>
          <p className="text-[12px] text-[#A7ADA7]">
            {meal.scheduledTime ? `${meal.scheduledTime} · ` : ""}Plano nutricional
          </p>
        </div>
      </div>

      <h3 className="text-[18px] font-bold text-[#F3F5F0]">
        {meal.modality === "MULTIPLE_OPTIONS" ? "Escolha sua opção" : "Alimentos prescritos"}
      </h3>

      {/* Lista de cards de rádio exclusivos (exibe todas as opções simultaneamente) */}
      {options.length === 0 ? (
        <div className="rounded-[16px] border border-[#363B36] bg-[#1A1D1A] p-6 text-center text-[13px] text-[#A7ADA7]">
          Esta refeição ainda não possui opções cadastradas pelo nutricionista.
        </div>
      ) : (
        <div
          role={meal.modality === "MULTIPLE_OPTIONS" ? "radiogroup" : undefined}
          aria-label={`Opções de ${meal.title}`}
          className="space-y-3"
        >
          {options.map((opt, idx) => {
            const isSelected = selectedOptionId === opt.id;
            const title =
              meal.modality === "MULTIPLE_OPTIONS" ? `Opção ${idx + 1}` : opt.name;
            const showSubtitle =
              meal.modality === "MULTIPLE_OPTIONS" &&
              opt.name &&
              !opt.name.toLowerCase().startsWith(`opção ${idx + 1}`);

            return (
              <div
                key={opt.id}
                role={meal.modality === "MULTIPLE_OPTIONS" ? "radio" : undefined}
                aria-checked={meal.modality === "MULTIPLE_OPTIONS" ? isSelected : undefined}
                tabIndex={meal.modality === "MULTIPLE_OPTIONS" ? 0 : undefined}
                onClick={() => {
                  if (meal.modality === "MULTIPLE_OPTIONS" && !isSelected) {
                    setSelectedOptionId(opt.id);
                    setSubMap({});
                    setConsumedMap({});
                  }
                }}
                onKeyDown={(e) => {
                  if (
                    meal.modality === "MULTIPLE_OPTIONS" &&
                    (e.key === "Enter" || e.key === " ")
                  ) {
                    e.preventDefault();
                    setSelectedOptionId(opt.id);
                    setSubMap({});
                    setConsumedMap({});
                  }
                }}
                className={`cursor-pointer rounded-[16px] border p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D0ED83] ${
                  isSelected
                    ? "border-[#D0ED83] bg-[#1A1D1A]"
                    : "border-[#363B36] bg-[#1A1D1A] hover:border-[#4F564F]"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <NutritionFoodBadge
                      name={opt.name}
                      imageUrl={opt.imageUrl}
                      imageKey={opt.imageKey}
                      foodSlug={opt.items[0]?.foodSlug}
                      kind="option"
                      size="thumb"
                    />
                    <div className="min-w-0">
                      <p className="text-[17px] font-bold leading-snug text-[#F3F5F0]">
                        {title}
                      </p>
                      {showSubtitle && (
                        <p className="truncate text-[12px] text-[#A7ADA7]">{opt.name}</p>
                      )}
                    </div>
                  </div>

                  {meal.modality === "MULTIPLE_OPTIONS" && (
                    <span
                      aria-hidden="true"
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                        isSelected ? "border-[#D0ED83]" : "border-[#687068]"
                      }`}
                    >
                      {isSelected && (
                        <span className="h-3 w-3 rounded-full bg-[#D0ED83]" />
                      )}
                    </span>
                  )}
                </div>

                {/* Todos os alimentos da opção visíveis para comparação */}
                <ul className="mt-3 divide-y divide-white/[0.08] border-t border-white/[0.08]">
                  {opt.items.map((orig) => {
                    const activeSub = isSelected ? subMap[orig.foodItemId] : undefined;
                    const displayName = activeSub ? activeSub.name : orig.name;
                    const qty = activeSub ? activeSub.equivalentGrams : orig.grams;
                    const unit = activeSub?.unitLabel ?? orig.unitLabel ?? "g";
                    const rawOverride =
                      isSelected && allowGramAdjustment ? consumedMap[orig.foodItemId] : undefined;
                    const parsedOverride =
                      rawOverride !== undefined ? Number(rawOverride.replace(",", ".")) : NaN;
                    const displayQty =
                      allowGramAdjustment && Number.isFinite(parsedOverride) && parsedOverride >= 0
                        ? parsedOverride
                        : qty;

                    return (
                      <li
                        key={orig.foodItemId}
                        className="flex items-start justify-between gap-3 py-2.5 text-[14px]"
                      >
                        <span className="min-w-0 break-words text-[#F3F5F0]">
                          {displayName}
                          {activeSub && (
                            <span className="ml-1.5 text-[11px] font-medium text-[#D0ED83]">
                              (substituto)
                            </span>
                          )}
                        </span>
                        <span
                          className={`shrink-0 text-right font-semibold tabular-nums ${
                            isSelected ? "text-[#D0ED83]" : "text-[#F3F5F0]"
                          }`}
                        >
                          {formatFoodQuantity(displayQty, unit)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {/* Ações secundárias compactas para a opção selecionada */}
      {selectedOption && (
        <div className="space-y-3 pt-1">
          {(substitutableItems.length > 0 || allowGramAdjustment) && (
            <div className="flex flex-wrap gap-2">
              {substitutableItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSubSheetOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[#363B36] bg-[#1A1D1A] px-3.5 text-[13px] font-medium text-[#F3F5F0]"
                >
                  <ArrowLeftRight className="h-4 w-4 text-[#D0ED83]" aria-hidden="true" />
                  Substituir item
                </button>
              )}

              {allowGramAdjustment && (
                <button
                  type="button"
                  onClick={() => setConsumeSheetOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[#363B36] bg-[#1A1D1A] px-3.5 text-[13px] font-medium text-[#F3F5F0]"
                >
                  <Pencil className="h-4 w-4 text-[#D0ED83]" aria-hidden="true" />
                  Ajustar consumo
                </button>
              )}
            </div>
          )}

          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 px-0.5 text-[14px] font-medium text-[#F3F5F0]">
            <span>Salvar nos favoritos</span>
            <input
              type="checkbox"
              checked={saveAsFavorite}
              onChange={(e) => setSaveAsFavorite(e.target.checked)}
              className="h-5 w-5 accent-[#D0ED83]"
            />
          </label>
        </div>
      )}

      {/* CTA principal dinâmico */}
      <button
        type="button"
        disabled={busy || !selectedOption || builtItems.length === 0}
        onClick={() => void handleConfirm()}
        className="flex min-h-[54px] w-full items-center justify-center rounded-[14px] bg-[#D0ED83] px-4 text-[15px] font-bold text-[#0E1110] transition-opacity disabled:opacity-50"
      >
        {busy
          ? "Registrando..."
          : !selectedOption
            ? "Selecione uma opção"
            : meal.modality === "MULTIPLE_OPTIONS"
              ? `Registrar opção ${selectedIndex + 1}`
              : isPartial
                ? "Registrar parcial"
                : "Registrar refeição"}
      </button>

      {/* Bottom Sheet: escolher qual item substituir */}
      <NutritionBottomSheet
        open={subSheetOpen}
        onClose={() => {
          setSubSheetOpen(false);
          setSubSheetItem(null);
        }}
        title={subSheetItem ? `Substituir ${subSheetItem.name}` : "Substituições autorizadas"}
        subtitle={
          subSheetItem
            ? `Porção original: ${formatFoodQuantity(subSheetItem.grams, subSheetItem.unitLabel)}`
            : "Selecione um alimento para trocar por uma equivalência autorizada"
        }
      >
        {!subSheetItem ? (
          <div className="space-y-2">
            {substitutableItems.map((it) => (
              <button
                key={it.foodItemId}
                type="button"
                onClick={() => setSubSheetItem(it)}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-[14px] border border-[#363B36] bg-[#1A1D1A] px-3.5 text-left"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-[#F3F5F0]">
                    {subMap[it.foodItemId]?.name ?? it.name}
                  </p>
                  <p className="text-[12px] text-[#A7ADA7]">
                    {it.substitutions?.length ?? 0} opções liberadas
                  </p>
                </div>
                <ArrowLeftRight className="h-4 w-4 shrink-0 text-[#D0ED83]" aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setSubMap((prev) => {
                  const next = { ...prev };
                  delete next[subSheetItem.foodItemId];
                  return next;
                });
                setSubSheetItem(null);
                setSubSheetOpen(false);
              }}
              className="flex min-h-[58px] w-full items-center justify-between gap-3 rounded-[14px] border border-[#363B36] bg-[#1A1D1A] px-3.5 text-left"
            >
              <div className="flex items-center gap-3">
                <NutritionFoodBadge
                  name={subSheetItem.name}
                  imageUrl={subSheetItem.imageUrl}
                  imageKey={subSheetItem.imageKey}
                  foodSlug={subSheetItem.foodSlug}
                  kind="food"
                  size="sm"
                />
                <div>
                  <p className="text-[14px] font-semibold text-[#F3F5F0]">
                    {subSheetItem.name} (original)
                  </p>
                  <p className="text-[12px] text-[#A7ADA7]">
                    {formatFoodQuantity(subSheetItem.grams, subSheetItem.unitLabel)}
                  </p>
                </div>
              </div>
              {!subMap[subSheetItem.foodItemId] && (
                <Check className="h-4 w-4 text-[#D0ED83]" aria-hidden="true" />
              )}
            </button>

            {(subSheetItem.substitutions ?? []).map((sub) => {
              const chosen = subMap[subSheetItem.foodItemId]?.foodItemId === sub.foodItemId;
              return (
                <button
                  key={sub.foodItemId}
                  type="button"
                  onClick={() => {
                    setSubMap((prev) => ({ ...prev, [subSheetItem.foodItemId]: sub }));
                    setConsumedMap((prev) => ({
                      ...prev,
                      [subSheetItem.foodItemId]: String(sub.equivalentGrams),
                    }));
                    setSubSheetItem(null);
                    setSubSheetOpen(false);
                  }}
                  className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-[14px] border px-3.5 text-left ${
                    chosen
                      ? "border-[#D0ED83] bg-[#20281D]"
                      : "border-[#363B36] bg-[#1A1D1A]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <NutritionFoodBadge
                      name={sub.name}
                      imageUrl={sub.imageUrl}
                      imageKey={sub.imageKey}
                      foodSlug={sub.foodSlug}
                      kind="food"
                      size="sm"
                    />
                    <div>
                      <p className="text-[14px] font-semibold text-[#F3F5F0]">{sub.name}</p>
                      <p className="text-[12px] text-[#D0ED83]">
                        {formatFoodQuantity(sub.equivalentGrams, sub.unitLabel)}
                        {formatPrepState(sub.preparationState)
                          ? ` · ${formatPrepState(sub.preparationState)}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  {chosen && <Check className="h-4 w-4 text-[#D0ED83]" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        )}
      </NutritionBottomSheet>

      {/* Bottom Sheet: ajustar quantidade real consumida e observações (somente Almoço/Jantar) */}
      {allowGramAdjustment && (
      <NutritionBottomSheet
        open={consumeSheetOpen}
        onClose={() => setConsumeSheetOpen(false)}
        title="Ajustar consumo real"
        subtitle="A prescrição original nunca é alterada"
      >
        {selectedOption && (
          <div className="space-y-3 text-[13px]">
            {selectedOption.items.map((orig) => {
              const sub = subMap[orig.foodItemId];
              const name = sub ? sub.name : orig.name;
              const presc = sub ? sub.equivalentGrams : orig.grams;
              const unit = sub?.unitLabel ?? orig.unitLabel ?? "g";
              return (
                <div
                  key={orig.foodItemId}
                  className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#F3F5F0]">{name}</p>
                    <p className="text-[11px] text-[#A7ADA7]">
                      Prescrito: {formatFoodQuantity(presc, unit)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <input
                      inputMode="decimal"
                      value={consumedMap[orig.foodItemId] ?? String(presc)}
                      onChange={(e) =>
                        setConsumedMap((prev) => ({
                          ...prev,
                          [orig.foodItemId]: e.target.value,
                        }))
                      }
                      className="h-10 w-20 rounded-[10px] border border-[#363B36] bg-[#0E1110] px-2 text-center font-bold tabular-nums text-[#F3F5F0]"
                    />
                    <span className="text-[#A7ADA7]">{unit}</span>
                  </div>
                </div>
              );
            })}

            {(showCalories || showMacros) && consumedTotals.hasCompleteComposition && (
              <div className="grid grid-cols-4 gap-2 rounded-[12px] bg-[#1A1D1A] p-3 text-center text-[11px]">
                <div>
                  <p className="text-[#A7ADA7]">Kcal</p>
                  <p className="font-bold tabular-nums text-[#D0ED83]">
                    {Math.round(consumedTotals.energyKcal)}
                  </p>
                </div>
                <div>
                  <p className="text-[#A7ADA7]">Prot.</p>
                  <p className="font-bold tabular-nums text-[#F3F5F0]">
                    {consumedTotals.proteinGrams.toFixed(0)}g
                  </p>
                </div>
                <div>
                  <p className="text-[#A7ADA7]">Carb.</p>
                  <p className="font-bold tabular-nums text-[#F3F5F0]">
                    {consumedTotals.carbsGrams.toFixed(0)}g
                  </p>
                </div>
                <div>
                  <p className="text-[#A7ADA7]">Fibra</p>
                  <p className="font-bold tabular-nums text-[#F3F5F0]">
                    {consumedTotals.fiberGrams.toFixed(1)}g
                  </p>
                </div>
              </div>
            )}

            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observações (opcional)"
              className="min-h-[44px] w-full rounded-[12px] border border-[#363B36] bg-[#0E1110] px-3.5 text-[#F3F5F0]"
            />

            <button
              type="button"
              onClick={() => setConsumeSheetOpen(false)}
              className="min-h-[48px] w-full rounded-[14px] bg-[#D0ED83] font-bold text-[#0E1110]"
            >
              Aplicar valores ({Math.round(consumedTotals.grams)} g / prescrito{" "}
              {Math.round(prescribedTotals.grams)} g)
            </button>
          </div>
        )}
      </NutritionBottomSheet>
      )}
    </div>
  );
}
