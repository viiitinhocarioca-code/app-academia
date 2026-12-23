"use client";

import React, { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { NutritionBottomSheet } from "./NutritionBottomSheet";
import { formatPrepState, NutritionFoodBadge } from "./NutritionFoodBadge";
import {
  allowsStudentGramAdjustment,
  calculateFlexibleGroupPortions,
  calculateMealBuilderPlate,
  computeNutritionTotals,
  type FlexibleGroupSpec,
  type FlexibleSelectionItem,
  type MealLogItemSpec,
  type NutritionTotals,
} from "@/modules/nutrition/calculator";
import { formatFoodQuantity } from "@/modules/nutrition/media-catalog";

interface MealBuilderFlowProps {
  meal: {
    id: string;
    slotType: string;
    title: string;
    scheduledTime: string | null;
    notes: string | null;
    groups: FlexibleGroupSpec[];
  };
  showCalories: boolean;
  showMacros: boolean;
  busy: boolean;
  initialSelections?: Record<string, FlexibleSelectionItem[]>;
  onDraftChange?: (selections: Record<string, FlexibleSelectionItem[]>) => void;
  onBack: () => void;
  onSaveFavorite: (payload: {
    name: string;
    selectionByGroup: Record<string, FlexibleSelectionItem[]>;
    items: MealLogItemSpec[];
    totals: NutritionTotals;
  }) => Promise<void>;
  onRegister: (payload: {
    status: "COMPLETED" | "PARTIAL";
    items: MealLogItemSpec[];
    notes: string | null;
  }) => Promise<void>;
}

/**
 * Telas 04–07 e 09–12 — Layout 01 · Clássico (Meal Builder preservado).
 * - Preserva integralmente os grupos dinâmicos, equivalências, divisões autorizadas e cálculos determinísticos.
 * - Atualiza visualmente para o padrão Clássico (#0E1110 / #1A1D1A / #363B36 / #D0ED83) com fotos reais WebP.
 */
export function MealBuilderFlow({
  meal,
  showCalories,
  showMacros,
  busy,
  initialSelections,
  onDraftChange,
  onBack,
  onSaveFavorite,
  onRegister,
}: MealBuilderFlowProps) {
  const groups = meal.groups;
  const [stepIdx, setStepIdx] = useState(0);
  const [selectionsByGroup, setSelectionsByGroup] = useState<
    Record<string, FlexibleSelectionItem[]>
  >(() => initialSelections ?? {});
  const [consumedOverrides, setConsumedOverrides] = useState<Record<string, string>>({});
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [saveAsFavorite, setSaveAsFavorite] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const allowGramAdjustment = allowsStudentGramAdjustment(meal.slotType, meal.title);

  const isSummary = stepIdx >= groups.length;
  const currentGroup = !isSummary ? groups[stepIdx] : null;

  function updateGroupSelections(
    groupId: string,
    next: FlexibleSelectionItem[],
  ) {
    setStepError(null);
    const updated = { ...selectionsByGroup, [groupId]: next };
    setSelectionsByGroup(updated);
    onDraftChange?.(updated);
  }

  function handleToggleOption(group: FlexibleGroupSpec, foodItemId: string) {
    const current = selectionsByGroup[group.id] ?? [];
    const exists = current.some((s) => s.foodItemId === foodItemId);

    if (!group.allowCombination || (group.maxChoices || 1) <= 1) {
      if (exists && !group.required) {
        updateGroupSelections(group.id, []);
      } else {
        updateGroupSelections(group.id, [{ foodItemId, proportionPct: 100 }]);
      }
      return;
    }

    if (exists) {
      const remaining = current.filter((s) => s.foodItemId !== foodItemId);
      if (remaining.length === 0) {
        updateGroupSelections(group.id, []);
      } else if (remaining.length === 1) {
        updateGroupSelections(group.id, [
          { foodItemId: remaining[0].foodItemId, proportionPct: 100 },
        ]);
      } else {
        const even = Math.floor(100 / remaining.length);
        updateGroupSelections(
          group.id,
          remaining.map((r, i) => ({
            foodItemId: r.foodItemId,
            proportionPct: i === 0 ? 100 - even * (remaining.length - 1) : even,
          })),
        );
      }
      return;
    }

    const maxAllowed = Math.max(1, group.maxChoices || 1);
    if (current.length >= maxAllowed) {
      setStepError(
        `Este grupo permite no máximo ${maxAllowed} opções. Desmarque uma para trocar.`,
      );
      return;
    }

    const nextIds = [...current.map((c) => c.foodItemId), foodItemId];
    const invalidEq = nextIds.find((id) => {
      const opt = group.options.find((o) => o.foodItemId === id);
      return (
        !opt ||
        !Number.isFinite(opt.equivalentPortionGrams) ||
        opt.equivalentPortionGrams <= 0
      );
    });
    if (invalidEq) {
      setStepError(
        "Um dos alimentos ainda não possui equivalência validada para combinação automática.",
      );
      return;
    }

    const defaultSplit =
      nextIds.length === 2 && group.allowedSplits && group.allowedSplits.length > 0
        ? group.allowedSplits[0]
        : null;

    if (defaultSplit && defaultSplit.length === 2) {
      updateGroupSelections(group.id, [
        { foodItemId: nextIds[0], proportionPct: defaultSplit[0] },
        { foodItemId: nextIds[1], proportionPct: defaultSplit[1] },
      ]);
      return;
    }

    const even = Math.floor(100 / nextIds.length);
    updateGroupSelections(
      group.id,
      nextIds.map((id, i) => ({
        foodItemId: id,
        proportionPct: i === 0 ? 100 - even * (nextIds.length - 1) : even,
      })),
    );
  }

  function handleSelectSplit(group: FlexibleGroupSpec, pair: number[]) {
    const current = selectionsByGroup[group.id] ?? [];
    if (current.length !== 2 || pair.length !== 2) return;
    updateGroupSelections(group.id, [
      { foodItemId: current[0].foodItemId, proportionPct: pair[0] },
      { foodItemId: current[1].foodItemId, proportionPct: pair[1] },
    ]);
  }

  const plate = useMemo(
    () => calculateMealBuilderPlate(groups, selectionsByGroup),
    [groups, selectionsByGroup],
  );

  const itemsWithConsumed: MealLogItemSpec[] = useMemo(() => {
    return plate.items.map((it) => {
      const key = `${it.groupId ?? ""}:${it.foodItemId ?? it.name}`;
      const opt = groups
        .find((g) => g.id === it.groupId)
        ?.options.find((o) => o.foodItemId === it.foodItemId);
      const raw = allowGramAdjustment ? consumedOverrides[key] : undefined;
      const parsed = raw !== undefined ? Number(raw.replace(",", ".")) : NaN;
      const consumedGrams =
        allowGramAdjustment && Number.isFinite(parsed) && parsed >= 0
          ? parsed
          : (it.prescribedGrams ?? it.grams);
      return {
        ...it,
        foodSlug: opt?.foodSlug ?? it.foodSlug ?? null,
        imageKey: opt?.imageKey ?? it.imageKey ?? null,
        imageUrl: opt?.imageUrl ?? it.imageUrl ?? null,
        grams: consumedGrams,
        consumedGrams,
      };
    });
  }, [plate.items, consumedOverrides, groups, allowGramAdjustment]);

  const prescribedTotals = useMemo(
    () => computeNutritionTotals(itemsWithConsumed, "prescribed"),
    [itemsWithConsumed],
  );
  const consumedTotals = useMemo(
    () => computeNutritionTotals(itemsWithConsumed, "consumed"),
    [itemsWithConsumed],
  );

  const isPartial =
    allowGramAdjustment &&
    itemsWithConsumed.length > 0 &&
    itemsWithConsumed.some(
      (i) => (i.consumedGrams ?? 0) < (i.prescribedGrams ?? 0) * 0.9,
    );

  function handleContinue() {
    if (!currentGroup) return;
    const sels = selectionsByGroup[currentGroup.id] ?? [];
    const calc = calculateFlexibleGroupPortions(currentGroup, sels);
    if (!calc.ok) {
      setStepError(calc.errorMessage ?? "Selecione as opções obrigatórias.");
      return;
    }
    setStepError(null);
    setStepIdx((i) => Math.min(groups.length, i + 1));
  }

  async function handleConfirmRegister() {
    if (busy || !plate.ok) return;
    if (saveAsFavorite && itemsWithConsumed.length > 0) {
      await onSaveFavorite({
        name: `${meal.title} (${itemsWithConsumed
          .slice(0, 2)
          .map((i) => i.name.split(" ")[0])
          .join(" e ")})`.slice(0, 100),
        selectionByGroup: selectionsByGroup,
        items: itemsWithConsumed,
        totals: prescribedTotals,
      });
    }
    await onRegister({
      status: isPartial ? "PARTIAL" : "COMPLETED",
      items: itemsWithConsumed,
      notes: notes.trim() || null,
    });
  }

  if (groups.length === 0) {
    return (
      <div className="rounded-[16px] border border-[#363B36] bg-[#1A1D1A] p-6 text-center text-[13px] text-[#A7ADA7]">
        Esta refeição aguarda grupos alimentares configurados pelo nutricionista.
      </div>
    );
  }

  const currentCalc = currentGroup
    ? calculateFlexibleGroupPortions(currentGroup, selectionsByGroup[currentGroup.id] ?? [])
    : null;
  const currentSels = currentGroup ? selectionsByGroup[currentGroup.id] ?? [] : [];
  const availableSplits: number[][] =
    currentGroup && currentSels.length === 2
      ? currentGroup.allowedSplits && currentGroup.allowedSplits.length > 0
        ? currentGroup.allowedSplits
        : [
            [50, 50],
            [25, 75],
            [75, 25],
          ]
      : [];

  return (
    <div className="space-y-5 pb-8">
      {/* Header */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (stepIdx > 0) {
              setStepError(null);
              setStepIdx((i) => i - 1);
            } else {
              onBack();
            }
          }}
          aria-label="Voltar"
          className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#D0ED83] hover:bg-[#1A1D1A]"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[22px] font-bold leading-tight text-[#F3F5F0]">
            {isSummary
              ? `Meu ${meal.title.toLowerCase()}`
              : `Monte seu ${meal.title.toLowerCase()}`}
          </h2>
          {isSummary && (
            <p className="mt-0.5 text-[13px] text-[#A7ADA7]">
              Revise suas escolhas e registre o consumo.
            </p>
          )}
        </div>
      </div>

      {/* Stepper numerado (dinâmico conforme quantidade real de grupos) */}
      {!isSummary && (
        <div className="flex items-start justify-between gap-1 overflow-x-auto pb-1">
          {groups.map((grp, idx) => {
            const active = idx === stepIdx;
            const done = (selectionsByGroup[grp.id] ?? []).length > 0 && idx < stepIdx;
            return (
              <React.Fragment key={grp.id}>
                <button
                  type="button"
                  onClick={() => {
                    setStepError(null);
                    setStepIdx(idx);
                  }}
                  className="flex min-w-[66px] shrink-0 flex-col items-center gap-1.5"
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full border text-[14px] font-bold tabular-nums transition-colors ${
                      active
                        ? "border-[#D0ED83] bg-[#D0ED83] text-[#0E1110]"
                        : done
                          ? "border-[#D0ED83]/70 bg-[#20281D] text-[#D0ED83]"
                          : "border-[#363B36] bg-[#1A1D1A] text-[#A7ADA7]"
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span
                    className={`max-w-[78px] truncate text-[12px] font-semibold ${
                      active ? "text-[#D0ED83]" : "text-[#A7ADA7]"
                    }`}
                  >
                    {grp.label}
                  </span>
                </button>
                {idx < groups.length - 1 && (
                  <div
                    aria-hidden="true"
                    className={`mt-[17px] h-px min-w-[12px] flex-1 ${
                      idx < stepIdx ? "bg-[#D0ED83]/60" : "bg-[#363B36]"
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Etapa do grupo alimentar */}
      {!isSummary && currentGroup ? (
        <div className="space-y-4">
          <div>
            <h3 className="text-[20px] font-bold text-[#F3F5F0]">
              {currentGroup.label}
            </h3>
            <p className="text-[13px] text-[#A7ADA7]">
              {currentGroup.allowCombination && (currentGroup.maxChoices || 1) > 1
                ? "Escolha os alimentos liberados no plano."
                : "Escolha 1 alimento liberado no plano."}
              {!currentGroup.required ? " (Opcional)" : ""}
            </p>
          </div>

          <div className="space-y-2.5">
            {currentGroup.options.map((opt) => {
              const sel = currentSels.find((s) => s.foodItemId === opt.foodItemId);
              const isSelected = Boolean(sel);
              const calcItem = currentCalc?.items.find(
                (i) => i.foodItemId === opt.foodItemId,
              );
              const prepLabel = formatPrepState(opt.preparationState);

              return (
                <button
                  key={opt.foodItemId}
                  type="button"
                  onClick={() => handleToggleOption(currentGroup, opt.foodItemId)}
                  aria-pressed={isSelected}
                  className={`flex min-h-[72px] w-full items-center gap-3 rounded-[14px] border px-3.5 py-2.5 text-left transition-colors ${
                    isSelected
                      ? "border-[#D0ED83] bg-[#1A1D1A]"
                      : "border-[#363B36] bg-[#1A1D1A] hover:border-[#4F564F]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border transition-colors ${
                      isSelected
                        ? "border-[#D0ED83] bg-[#D0ED83] text-[#0E1110]"
                        : "border-[#687068] bg-transparent"
                    }`}
                  >
                    {isSelected && <Check className="h-4 w-4 stroke-[3]" />}
                  </span>

                  <NutritionFoodBadge
                    name={opt.name}
                    imageUrl={opt.imageUrl}
                    imageKey={opt.imageKey}
                    foodSlug={opt.foodSlug}
                    kind="food"
                    size="md"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[15px] font-semibold leading-snug text-[#F3F5F0]">
                      {opt.name}
                    </p>
                    {isSelected && prepLabel && (
                      <p className="text-[11px] text-[#A7ADA7]">{prepLabel}</p>
                    )}
                  </div>

                  {isSelected && calcItem && (
                    <span className="shrink-0 rounded-[10px] border border-[#363B36] bg-[#0E1110] px-3 py-1.5 text-[13px] font-bold tabular-nums text-[#D0ED83]">
                      {formatFoodQuantity(calcItem.roundedGrams, opt.unitLabel)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Divisão das porções */}
          {currentSels.length === 2 && availableSplits.length > 0 && (
            <div className="space-y-2.5 pt-1">
              <p className="text-[17px] font-bold text-[#F3F5F0]">
                Divisão das porções
              </p>

              <div className="grid grid-cols-2 overflow-hidden rounded-[12px] bg-[#2B3328] text-center text-[15px] font-bold">
                <span className="bg-[#D0ED83] py-2.5 tabular-nums text-[#0E1110]">
                  {currentSels[0].proportionPct}%
                </span>
                <span className="py-2.5 tabular-nums text-[#F3F5F0]">
                  {currentSels[1].proportionPct}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center text-[12px] text-[#A7ADA7]">
                <span className="truncate">
                  {currentGroup.options.find((o) => o.foodItemId === currentSels[0].foodItemId)?.name}
                </span>
                <span className="truncate">
                  {currentGroup.options.find((o) => o.foodItemId === currentSels[1].foodItemId)?.name}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {availableSplits.map((pair) => {
                  const active =
                    Math.round(currentSels[0].proportionPct) === pair[0] &&
                    Math.round(currentSels[1].proportionPct) === pair[1];
                  return (
                    <button
                      key={`${pair[0]}-${pair[1]}`}
                      type="button"
                      onClick={() => handleSelectSplit(currentGroup, pair)}
                      className={`min-h-[40px] flex-1 rounded-[10px] border px-3 text-[12px] font-semibold tabular-nums transition-colors ${
                        active
                          ? "border-[#D0ED83] bg-[#20281D] text-[#D0ED83]"
                          : "border-[#363B36] bg-[#1A1D1A] text-[#A7ADA7]"
                      }`}
                    >
                      {pair[0]}% / {pair[1]}%
                    </button>
                  );
                })}
              </div>

              <p className="text-[12px] text-[#A7ADA7]">
                Porções calculadas conforme a prescrição.
              </p>
            </div>
          )}

          {stepError && (
            <p
              role="alert"
              className="rounded-[12px] bg-red-500/12 px-3.5 py-2.5 text-[12px] text-red-200"
            >
              {stepError}
            </p>
          )}

          <button
            type="button"
            onClick={handleContinue}
            className="flex min-h-[54px] w-full items-center justify-center rounded-[14px] bg-[#D0ED83] text-[15px] font-bold text-[#0E1110]"
          >
            {stepIdx < groups.length - 1 ? "Continuar" : "Revisar prato"}
          </button>
        </div>
      ) : (
        /* Tela de revisão ("Meu almoço" / "Meu jantar") */
        <div className="space-y-3.5">
          {groups.map((grp, idx) => {
            const grpItems = itemsWithConsumed.filter((i) => i.groupId === grp.id);
            return (
              <div
                key={grp.id}
                className="rounded-[16px] border border-[#363B36] bg-[#1A1D1A] p-4"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5">
                  <span className="text-[15px] font-bold text-[#F3F5F0]">
                    {grp.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStepIdx(idx)}
                    className="inline-flex min-h-[36px] items-center gap-0.5 text-[13px] font-semibold text-[#D0ED83]"
                  >
                    Alterar
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {grpItems.length === 0 ? (
                  <p className="text-[13px] text-[#A7ADA7]">Nenhum item selecionado.</p>
                ) : (
                  <div className="space-y-2.5">
                    {grpItems.map((it) => {
                      const key = `${it.groupId ?? ""}:${it.foodItemId ?? it.name}`;
                      return (
                        <div key={key} className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <NutritionFoodBadge
                              name={it.name}
                              imageUrl={it.imageUrl}
                              imageKey={it.imageKey}
                              foodSlug={it.foodSlug}
                              kind="food"
                              size="thumb"
                            />
                            <span className="truncate text-[14px] font-semibold text-[#F3F5F0]">
                              {it.name}
                            </span>
                          </div>
                          <span className="shrink-0 text-[15px] font-bold tabular-nums text-[#D0ED83]">
                            {formatFoodQuantity(
                              it.consumedGrams ?? it.grams,
                              it.unit,
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Porção prescrita vs Quantidade consumida (edição apenas para Almoço/Jantar) */}
          {allowGramAdjustment ? (
            <div className="flex items-center justify-between gap-4 rounded-[16px] border border-[#363B36] bg-[#1A1D1A] p-4">
              <div>
                <p className="text-[12px] text-[#A7ADA7]">Porção prescrita</p>
                <p className="mt-0.5 text-[22px] font-bold tabular-nums text-[#F3F5F0]">
                  {Math.round(prescribedTotals.grams)} g
                </p>
              </div>
              <div className="text-right">
                <p className="text-[12px] text-[#A7ADA7]">Quantidade consumida</p>
                <div className="mt-0.5 flex items-baseline justify-end gap-3">
                  <p className="text-[22px] font-bold tabular-nums text-[#F3F5F0]">
                    {Math.round(consumedTotals.grams)} g
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditSheetOpen(true)}
                    className="text-[13px] font-semibold text-[#D0ED83]"
                  >
                    Editar
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 rounded-[16px] border border-[#363B36] bg-[#1A1D1A] p-4">
              <p className="text-[13px] text-[#A7ADA7]">Porção estipulada pelo nutricionista</p>
              <p className="text-[20px] font-bold tabular-nums text-[#F3F5F0]">
                {Math.round(prescribedTotals.grams)} g
              </p>
            </div>
          )}

          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 px-0.5 text-[14px] font-semibold text-[#F3F5F0]">
            <span>Salvar nos favoritos</span>
            <input
              type="checkbox"
              checked={saveAsFavorite}
              onChange={(e) => setSaveAsFavorite(e.target.checked)}
              className="h-5 w-5 accent-[#D0ED83]"
            />
          </label>

          <button
            type="button"
            disabled={busy || !plate.ok}
            onClick={() => void handleConfirmRegister()}
            className="flex min-h-[54px] w-full items-center justify-center rounded-[14px] bg-[#D0ED83] text-[15px] font-bold text-[#0E1110] disabled:opacity-50"
          >
            {busy
              ? "Registrando..."
              : isPartial
                ? "Registrar parcial"
                : "Registrar refeição"}
          </button>
        </div>
      )}

      {/* Bottom Sheet: editar quantidades reais consumidas e ver macros/fibras (somente Almoço/Jantar) */}
      {allowGramAdjustment && (
      <NutritionBottomSheet
        open={editSheetOpen}
        onClose={() => setEditSheetOpen(false)}
        title="Editar consumo real"
        subtitle="A prescrição original nunca é alterada"
      >
        <div className="space-y-3 text-[13px]">
          {itemsWithConsumed.map((it) => {
            const key = `${it.groupId ?? ""}:${it.foodItemId ?? it.name}`;
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#F3F5F0]">{it.name}</p>
                  <p className="text-[11px] text-[#A7ADA7]">
                    Prescrito: {formatFoodQuantity(it.prescribedGrams ?? it.grams, it.unit)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <input
                    inputMode="decimal"
                    value={
                      consumedOverrides[key] ??
                      String(it.prescribedGrams ?? it.grams)
                    }
                    onChange={(e) =>
                      setConsumedOverrides((prev) => ({
                        ...prev,
                        [key]: e.target.value,
                      }))
                    }
                    className="h-10 w-20 rounded-[10px] border border-[#363B36] bg-[#0E1110] px-2 text-center font-bold tabular-nums text-[#F3F5F0]"
                  />
                  <span className="text-[#A7ADA7]">{it.unit ?? "g"}</span>
                </div>
              </div>
            );
          })}

          {(showCalories || showMacros) && consumedTotals.hasCompleteComposition && (
            <div className="grid grid-cols-5 gap-1 rounded-[12px] bg-[#1A1D1A] p-3 text-center text-[11px]">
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
                <p className="text-[#A7ADA7]">Gord.</p>
                <p className="font-bold tabular-nums text-[#F3F5F0]">
                  {consumedTotals.fatGrams.toFixed(0)}g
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
            onClick={() => setEditSheetOpen(false)}
            className="min-h-[48px] w-full rounded-[14px] bg-[#D0ED83] font-bold text-[#0E1110]"
          >
            Confirmar quantidades
          </button>
        </div>
      </NutritionBottomSheet>
      )}
    </div>
  );
}
