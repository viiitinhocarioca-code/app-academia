"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ShoppingCart,
  Trash2,
  Utensils,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { MealBuilderFlow } from "@/components/nutrition/MealBuilderFlow";
import { NutritionBottomSheet } from "@/components/nutrition/NutritionBottomSheet";
import { NutritionFoodBadge } from "@/components/nutrition/NutritionFoodBadge";
import { NutritionHistoryPanel } from "@/components/nutrition/NutritionHistoryPanel";
import { StructuredMealFlow } from "@/components/nutrition/StructuredMealFlow";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import {
  allowsStudentGramAdjustment,
  type FlexibleSelectionItem,
  type MealConfigSpec,
  type MealLogItemSpec,
  type NutritionTotals,
} from "@/modules/nutrition/calculator";
import { formatFoodQuantity } from "@/modules/nutrition/media-catalog";

interface MealDTO {
  id: string;
  slotType: string;
  title: string;
  scheduledTime: string | null;
  modality: "FIXED" | "MULTIPLE_OPTIONS" | "FLEXIBLE_GROUPS";
  notes: string | null;
  config: MealConfigSpec;
}

interface DayLogDTO {
  id: string;
  mealPlanMealId: string | null;
  mealTitleSnapshot: string;
  loggedTime: string | null;
  selectedOption: string | null;
  status: "PENDING" | "BUILDING" | "PARTIAL" | "COMPLETED" | "SKIPPED";
  isPartial?: boolean;
  notes?: string | null;
  prescribedTotalsJson?: NutritionTotals | null;
  consumedTotalsJson: NutritionTotals | null;
  itemsJson: MealLogItemSpec[];
  substitutionsJson?: Array<{ fromName: string; toName: string }>;
}

interface FavoriteMealDTO {
  id: string;
  mealPlanId: string | null;
  mealPlanMealId: string | null;
  planVersion: number | null;
  slotType: string;
  name: string;
  modality: "FIXED" | "MULTIPLE_OPTIONS" | "FLEXIBLE_GROUPS";
  selectedOptionId: string | null;
  selectedOptionName: string | null;
  selectionJson: {
    items?: MealLogItemSpec[];
    selectionByGroup?: Record<string, FlexibleSelectionItem[]>;
  };
  totalsSnapshotJson: NutritionTotals | null;
}

interface NutritionOverviewPayload {
  todayDate: string;
  selectedDate: string;
  nutritionist: {
    id: string;
    name: string;
    clinicName: string | null;
    crn: string | null;
  } | null;
  activePlan: {
    id: string;
    name: string;
    goal: string | null;
    version: number;
    validFrom: string | null;
    validUntil: string | null;
    generalGuidelines: string | null;
    showCaloriesToStudent: boolean;
    showMacrosToStudent: boolean;
    targets: {
      energyKcal: number | null;
      proteinGrams: number | null;
      carbsGrams: number | null;
      fatGrams: number | null;
      fiberGrams: number | null;
    } | null;
    meals: MealDTO[];
  } | null;
  consumedTotals: NutritionTotals;
  dayLogs: DayLogDTO[];
  favorites: FavoriteMealDTO[];
  upcomingAppointments: Array<{
    id: string;
    title: string;
    scheduledDate: string;
    scheduledTime: string;
  }>;
}

type MealUiStatus = "PENDING" | "BUILDING" | "PARTIAL" | "COMPLETED" | "SKIPPED";

const MEAL_STATUS_TEXT: Record<MealUiStatus, { label: string; cls: string }> = {
  PENDING: { label: "Pendente", cls: "text-[#A7ADA7]" },
  BUILDING: { label: "Em montagem", cls: "text-sky-300" },
  PARTIAL: { label: "Parcial", cls: "text-amber-300" },
  COMPLETED: { label: "Registrada", cls: "text-[#D0ED83]" },
  SKIPPED: { label: "Não realizada", cls: "text-red-300" },
};

const SLOT_LABELS_PT: Record<string, string> = {
  BREAKFAST: "Café da manhã",
  MORNING_SNACK: "Lanche da manhã",
  LUNCH: "Almoço",
  AFTERNOON_SNACK: "Lanche da tarde",
  PRE_WORKOUT: "Pré-treino",
  POST_WORKOUT: "Pós-treino",
  DINNER: "Jantar",
  SUPPER: "Ceia",
  CUSTOM: "Refeição",
};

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

const DRAFTS_KEY = "apexfit_meal_drafts_v1";

function shiftIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate(),
  ).padStart(2, "0")}`;
}

function formatDateLabel(dateStr: string, todayStr: string): string {
  const [, m, d] = dateStr.split("-").map(Number);
  const dayMonth = `${d} ${MONTHS_SHORT_PT[(m || 1) - 1] ?? ""}`;
  if (dateStr === todayStr) return `Hoje, ${dayMonth}`;
  if (dateStr === shiftIsoDate(todayStr, -1)) return `Ontem, ${dayMonth}`;
  if (dateStr === shiftIsoDate(todayStr, 1)) return `Amanhã, ${dayMonth}`;
  return dayMonth;
}

function formatPtInt(value: number): string {
  return Math.round(value).toLocaleString("pt-BR");
}

function createClientMutationId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeReturnTo(raw: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith("/app/rotina")) return raw;
  return null;
}

function getMealThumbnailProps(
  meal: MealDTO,
  dayLog?: DayLogDTO,
): {
  name: string;
  imageUrl?: string | null;
  imageKey?: string | null;
  foodSlug?: string | null;
  slotType?: string | null;
  kind: "food" | "option" | "meal";
} {
  if (meal.modality === "FLEXIBLE_GROUPS") {
    return {
      name: meal.title,
      slotType: meal.slotType,
      kind: "meal",
    };
  }
  if (meal.modality === "MULTIPLE_OPTIONS") {
    const loggedOpt = dayLog?.selectedOption
      ? meal.config.options?.find((o) => o.name === dayLog.selectedOption)
      : undefined;
    const opt = loggedOpt ?? meal.config.options?.[0];
    const firstItem = opt?.items?.[0];
    return {
      name: opt?.name ?? meal.title,
      imageUrl: opt?.imageUrl ?? firstItem?.imageUrl,
      imageKey: opt?.imageKey ?? firstItem?.imageKey,
      foodSlug: opt?.imageUrl || opt?.imageKey ? null : firstItem?.foodSlug,
      slotType: meal.slotType,
      kind: opt?.imageKey || opt?.imageUrl ? "option" : "food",
    };
  }
  const firstFixed = meal.config.fixedItems?.[0];
  return {
    name: firstFixed?.name ?? meal.title,
    imageUrl: firstFixed?.imageUrl,
    imageKey: firstFixed?.imageKey,
    foodSlug: firstFixed?.foodSlug,
    slotType: meal.slotType,
    kind: "food",
  };
}

function getFavoriteThumbnailProps(
  fav: FavoriteMealDTO,
  meals: MealDTO[],
): {
  name: string;
  imageUrl?: string | null;
  imageKey?: string | null;
  foodSlug?: string | null;
  slotType?: string | null;
  kind: "food" | "option" | "meal";
} {
  if (fav.modality === "FLEXIBLE_GROUPS") {
    return {
      name: fav.name,
      slotType: fav.slotType,
      kind: "meal",
    };
  }
  const targetMeal = meals.find((m) => m.id === fav.mealPlanMealId);
  if (targetMeal?.modality === "MULTIPLE_OPTIONS") {
    const opt =
      targetMeal.config.options?.find(
        (o) =>
          (fav.selectedOptionId && o.id === fav.selectedOptionId) ||
          (fav.selectedOptionName && o.name === fav.selectedOptionName),
      ) ?? targetMeal.config.options?.[0];
    const firstOptItem = opt?.items?.[0];
    if (opt) {
      return {
        name: fav.name,
        imageUrl: opt.imageUrl ?? firstOptItem?.imageUrl,
        imageKey: opt.imageKey ?? firstOptItem?.imageKey,
        foodSlug: opt.imageKey || opt.imageUrl ? null : firstOptItem?.foodSlug,
        slotType: fav.slotType,
        kind: opt.imageKey || opt.imageUrl ? "option" : "food",
      };
    }
  }
  const firstItem = fav.selectionJson.items?.[0];
  return {
    name: fav.name,
    imageUrl: firstItem?.imageUrl,
    imageKey: firstItem?.imageKey,
    foodSlug: firstItem?.foodSlug,
    slotType: fav.slotType,
    kind: firstItem ? "food" : "meal",
  };
}

function getFavoriteSubtitle(fav: FavoriteMealDTO): string {
  const slot = SLOT_LABELS_PT[fav.slotType] ?? "Refeição";
  const groupCount = fav.selectionJson.selectionByGroup
    ? Object.values(fav.selectionJson.selectionByGroup).filter((arr) => arr.length > 0).length
    : 0;
  if (groupCount > 0) {
    return `${slot} · ${groupCount} ${groupCount === 1 ? "grupo" : "grupos"}`;
  }
  const itemCount = fav.selectionJson.items?.length ?? 0;
  if (itemCount > 0) {
    return `${slot} · ${itemCount} ${itemCount === 1 ? "alimento" : "alimentos"}`;
  }
  return slot;
}

interface PendingRepeatReview {
  sourceLabel: string;
  targetMeal: MealDTO;
  selectedOptionName?: string | null;
  items: MealLogItemSpec[];
  favoriteId?: string | null;
  repeatedFromLogId?: string | null;
}

function NutritionPageContent() {
  const searchParams = useSearchParams();
  const initialDateParam = searchParams.get("date");
  const deepLinkMealId = searchParams.get("mealId");
  const returnTo = sanitizeReturnTo(searchParams.get("returnTo"));

  const [tab, setTab] = useState<"meals" | "favorites" | "history">("meals");
  const [selectedDate, setSelectedDate] = useState<string>(initialDateParam ?? "");
  const [data, setData] = useState<NutritionOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeMealId, setActiveMealId] = useState<string | null>(null);
  const [guidelinesOpen, setGuidelinesOpen] = useState(false);

  // Bottom Sheet de snapshot para refeição já registrada + correção inline
  const [snapshot, setSnapshot] = useState<{ meal: MealDTO; log: DayLogDTO } | null>(null);
  const [snapshotEditing, setSnapshotEditing] = useState(false);
  const [editItems, setEditItems] = useState<MealLogItemSpec[]>([]);
  const [editReason, setEditReason] = useState("");

  // Revisão antes de confirmar repetição de favorito/histórico (nunca registra silenciosamente)
  const [repeatReview, setRepeatReview] = useState<PendingRepeatReview | null>(null);

  const [drafts, setDrafts] = useState<Record<string, Record<string, FlexibleSelectionItem[]>>>(
    {},
  );
  const deepLinkHandledRef = useRef(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(DRAFTS_KEY);
        if (raw) {
          setDrafts(
            JSON.parse(raw) as Record<string, Record<string, FlexibleSelectionItem[]>>,
          );
        }
      } catch {
        // noop
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const load = useCallback(
    async (dateOverride?: string) => {
      setError(null);
      try {
        const target = dateOverride ?? selectedDate;
        const q = target ? `?date=${encodeURIComponent(target)}` : "";
        const res = await fetch(`/api/student/nutrition${q}`, { cache: "no-store" });
        if (res.status === 401 || res.status === 403) {
          setAuthRequired(true);
          setLoading(false);
          return;
        }
        if (!res.ok) throw new Error("Falha ao carregar plano alimentar.");
        const json = (await res.json()) as NutritionOverviewPayload;
        setAuthRequired(false);
        setData(json);
        if (!target) {
          setSelectedDate(json.selectedDate);
        }

        if (deepLinkMealId && !deepLinkHandledRef.current && json.activePlan) {
          deepLinkHandledRef.current = true;
          const match = json.activePlan.meals.find((m) => m.id === deepLinkMealId);
          if (match) {
            setActiveMealId(match.id);
          }
        }
      } catch {
        setError("Não foi possível carregar sua alimentação agora.");
      } finally {
        setLoading(false);
      }
    },
    [selectedDate, deepLinkMealId],
  );

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load(initialDateParam ?? undefined);
    }, 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function changeDate(deltaDays: number) {
    const base = selectedDate || data?.todayDate || new Date().toISOString().slice(0, 10);
    const next = shiftIsoDate(base, deltaDays);
    setSelectedDate(next);
    setActiveMealId(null);
    setSnapshot(null);
    void load(next);
  }

  function saveDraft(mealId: string, sel: Record<string, FlexibleSelectionItem[]>) {
    const key = `${mealId}:${selectedDate || data?.todayDate || ""}`;
    setDrafts((prev) => {
      const next = { ...prev, [key]: sel };
      try {
        localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
      } catch {
        // noop
      }
      return next;
    });
  }

  function clearDraft(mealId: string) {
    const key = `${mealId}:${selectedDate || data?.todayDate || ""}`;
    setDrafts((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      try {
        localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
      } catch {
        // noop
      }
      return next;
    });
  }

  async function registerMeal(params: {
    meal: MealDTO;
    selectedOption?: string | null;
    status: "COMPLETED" | "PARTIAL" | "SKIPPED";
    items: MealLogItemSpec[];
    substitutions?: Array<{
      fromName: string;
      toName: string;
      fromFoodItemId?: string;
      toFoodItemId?: string;
      grams?: number;
    }>;
    notes?: string | null;
    repeatedFromLogId?: string | null;
    favoriteId?: string | null;
  }) {
    if (!data?.activePlan || busy) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const dateStr = selectedDate || data.todayDate;
      const nowTime = new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date());
      const res = await fetch("/api/student/nutrition/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mealPlanId: data.activePlan.id,
          mealPlanMealId: params.meal.id,
          mealTitleSnapshot: params.meal.title,
          localDate: dateStr,
          loggedTime: nowTime,
          selectedOption: params.selectedOption ?? null,
          status: params.status,
          items: params.items,
          substitutions: params.substitutions ?? [],
          isPartial: params.status === "PARTIAL",
          notes: params.notes ?? null,
          repeatedFromLogId: params.repeatedFromLogId ?? null,
          favoriteId: params.favoriteId ?? null,
          replaceExistingForSlot: true,
          clientMutationId: createClientMutationId(`meal-${params.meal.id}-${dateStr}`),
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError(j.error ?? "Não foi possível registrar a refeição.");
        return;
      }
      clearDraft(params.meal.id);
      setActiveMealId(null);
      setRepeatReview(null);
      setFeedback(
        params.status === "SKIPPED"
          ? `${params.meal.title} marcada como não realizada.`
          : `${params.meal.title} registrada com sucesso!`,
      );
      await load(dateStr);
    } catch {
      setError("Sem conexão para registrar refeição. Seus dados continuam salvos aqui.");
    } finally {
      setBusy(false);
    }
  }

  async function saveSnapshotCorrection() {
    if (
      !snapshot ||
      busy ||
      !allowsStudentGramAdjustment(snapshot.meal.slotType, snapshot.meal.title)
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/student/nutrition/logs/${snapshot.log.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: snapshot.log.status === "SKIPPED" ? "COMPLETED" : snapshot.log.status,
          items: editItems,
          reason: editReason.trim() || "Correção de quantidade registrada",
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError(j.error ?? "Não foi possível corrigir o registro.");
        return;
      }
      const dateStr = selectedDate || data?.todayDate || "";
      setSnapshot(null);
      setSnapshotEditing(false);
      setEditReason("");
      setFeedback("Registro corrigido com sucesso.");
      await load(dateStr);
    } catch {
      setError("Sem conexão para salvar correção.");
    } finally {
      setBusy(false);
    }
  }

  async function saveFavorite(params: {
    meal: MealDTO;
    name: string;
    selectedOptionId?: string | null;
    selectedOptionName?: string | null;
    selectionJson: Record<string, unknown>;
    totals: NutritionTotals;
  }) {
    if (!data?.activePlan) return;
    setError(null);
    const res = await fetch("/api/student/nutrition/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mealPlanId: data.activePlan.id,
        mealPlanMealId: params.meal.id,
        slotType: params.meal.slotType,
        name: params.name,
        modality: params.meal.modality,
        selectedOptionId: params.selectedOptionId ?? null,
        selectedOptionName: params.selectedOptionName ?? null,
        selectionJson: params.selectionJson,
        totalsSnapshotJson: params.totals,
      }),
    });
    if (!res.ok) {
      setError("Não foi possível salvar nos favoritos.");
      return;
    }
    setFeedback("Refeição salva nos favoritos!");
    await load(selectedDate || data.todayDate);
  }

  async function handleRepeatFavorite(fav: FavoriteMealDTO) {
    if (!data?.activePlan || busy) return;
    setError(null);
    setFeedback(null);
    const res = await fetch("/api/student/nutrition/validate-repeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        favoriteId: fav.id,
        targetMealPlanMealId: fav.mealPlanMealId ?? undefined,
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
          "Este favorito não é mais compatível com o plano alimentar vigente.",
      );
      return;
    }
    const targetMeal = data.activePlan.meals.find((m) => m.id === json.targetMealId);
    if (!targetMeal) {
      setError("Refeição de destino não encontrada no plano atual.");
      return;
    }

    // Para Meal Builder com seleção salva por grupo, abre o montador preenchido para revisão
    if (
      targetMeal.modality === "FLEXIBLE_GROUPS" &&
      fav.selectionJson.selectionByGroup &&
      Object.keys(fav.selectionJson.selectionByGroup).length > 0
    ) {
      saveDraft(targetMeal.id, fav.selectionJson.selectionByGroup);
      setActiveMealId(targetMeal.id);
      setTab("meals");
      return;
    }

    // Caso contrário, abre Bottom Sheet de revisão (nunca registra silenciosamente)
    setRepeatReview({
      sourceLabel: fav.name,
      targetMeal,
      selectedOptionName: fav.selectedOptionName,
      items: json.items ?? fav.selectionJson.items ?? [],
      favoriteId: fav.id,
    });
  }

  async function handleDeleteFavorite(favoriteId: string) {
    const res = await fetch(`/api/student/nutrition/favorites/${favoriteId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await load(selectedDate || data?.todayDate);
    }
  }

  const activeMeal = useMemo(() => {
    if (!activeMealId || !data?.activePlan) return null;
    return data.activePlan.meals.find((m) => m.id === activeMealId) ?? null;
  }, [activeMealId, data]);

  const effectiveDate = selectedDate || data?.todayDate || "";

  const mealLogMap = useMemo(() => {
    const map = new Map<string, DayLogDTO>();
    if (!data?.dayLogs) return map;
    for (const log of data.dayLogs) {
      if (log.mealPlanMealId && !map.has(log.mealPlanMealId)) {
        map.set(log.mealPlanMealId, log);
      }
    }
    return map;
  }, [data]);

  const mealStatuses = useMemo(() => {
    const map = new Map<string, MealUiStatus>();
    if (!data?.activePlan) return map;
    for (const meal of data.activePlan.meals) {
      const log = mealLogMap.get(meal.id);
      if (log) {
        map.set(meal.id, log.status ?? (log.isPartial ? "PARTIAL" : "COMPLETED"));
        continue;
      }
      const draftKey = `${meal.id}:${effectiveDate}`;
      const hasDraft =
        drafts[draftKey] &&
        Object.values(drafts[draftKey]).some((arr) => arr.length > 0);
      map.set(meal.id, hasDraft ? "BUILDING" : "PENDING");
    }
    return map;
  }, [data, mealLogMap, drafts, effectiveDate]);

  // Destaca SOMENTE a próxima refeição relevante em andamento ou pendente
  const highlightedMealId = useMemo(() => {
    if (!data?.activePlan) return null;
    const building = data.activePlan.meals.find((m) => mealStatuses.get(m.id) === "BUILDING");
    if (building) return building.id;
    const pendingBuilder = data.activePlan.meals.find(
      (m) => m.modality === "FLEXIBLE_GROUPS" && mealStatuses.get(m.id) === "PENDING",
    );
    if (pendingBuilder) return pendingBuilder.id;
    const firstPending = data.activePlan.meals.find((m) => mealStatuses.get(m.id) === "PENDING");
    return firstPending?.id ?? null;
  }, [data, mealStatuses]);

  function openMealCard(meal: MealDTO) {
    const status = mealStatuses.get(meal.id) ?? "PENDING";
    const log = mealLogMap.get(meal.id);
    if (log && (status === "COMPLETED" || status === "PARTIAL" || status === "SKIPPED")) {
      setSnapshot({ meal, log });
      setSnapshotEditing(false);
      setEditItems(log.itemsJson.map((i) => ({ ...i })));
      setEditReason("");
      return;
    }
    setActiveMealId(meal.id);
  }

  const canCorrectSnapshotGrams = snapshot
    ? allowsStudentGramAdjustment(snapshot.meal.slotType, snapshot.meal.title)
    : false;

  if (authRequired) {
    return (
      <StudentShell surfaceClassName="bg-[#0E1110]">
        <StudentAuthPrompt onAuthenticated={() => void load()} />
      </StudentShell>
    );
  }

  const plan = data?.activePlan ?? null;
  const totals = data?.consumedTotals;
  const targets = plan?.targets;

  const activeDayLogs = (data?.dayLogs ?? []).filter(
    (l) => l.status !== "SKIPPED" && l.status !== "BUILDING",
  );
  const hasRealNutritionData =
    activeDayLogs.length > 0 &&
    Boolean(
      totals &&
        (totals.hasCompleteComposition ||
          totals.energyKcal > 0 ||
          totals.proteinGrams > 0 ||
          totals.carbsGrams > 0 ||
          totals.fatGrams > 0 ||
          totals.fiberGrams > 0),
    );
  const energyPct =
    hasRealNutritionData && targets?.energyKcal && targets.energyKcal > 0 && totals
      ? Math.min(100, Math.round((totals.energyKcal / targets.energyKcal) * 100))
      : 0;

  return (
    <StudentShell
      surfaceClassName="bg-[#0E1110]"
      containerClassName="max-w-[520px] md:max-w-[680px]"
      header={
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {returnTo ? (
              <Link
                href={returnTo}
                aria-label="Voltar para Minha Rotina"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#363B36] bg-[#1A1D1A] text-[#D0ED83]"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </Link>
            ) : (
              <Utensils className="h-6 w-6 shrink-0 text-[#D0ED83]" aria-hidden="true" />
            )}
            <h1 className="truncate text-[26px] font-extrabold leading-none tracking-tight text-[#F3F5F0]">
              Alimentação
            </h1>
          </div>

          <Link
            href="/app/alimentacao/compras"
            aria-label="Abrir lista de compras"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#363B36] bg-[#1A1D1A] text-[#D0ED83] transition-colors hover:bg-[#242824]"
          >
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Fluxo ativo da refeição selecionada */}
        {activeMeal && plan ? (
          activeMeal.modality === "FLEXIBLE_GROUPS" ? (
            <MealBuilderFlow
              meal={{
                id: activeMeal.id,
                slotType: activeMeal.slotType,
                title: activeMeal.title,
                scheduledTime: activeMeal.scheduledTime,
                notes: activeMeal.notes,
                groups: activeMeal.config.groups ?? [],
              }}
              showCalories={plan.showCaloriesToStudent}
              showMacros={plan.showMacrosToStudent}
              busy={busy}
              initialSelections={drafts[`${activeMeal.id}:${effectiveDate}`]}
              onDraftChange={(sel) => saveDraft(activeMeal.id, sel)}
              onBack={() => setActiveMealId(null)}
              onSaveFavorite={async (payload) => {
                await saveFavorite({
                  meal: activeMeal,
                  name: payload.name,
                  selectionJson: {
                    selectionByGroup: payload.selectionByGroup,
                    items: payload.items,
                  },
                  totals: payload.totals,
                });
              }}
              onRegister={async (payload) => {
                await registerMeal({
                  meal: activeMeal,
                  status: payload.status,
                  items: payload.items,
                  notes: payload.notes,
                });
              }}
            />
          ) : (
            <StructuredMealFlow
              meal={{
                id: activeMeal.id,
                slotType: activeMeal.slotType,
                title: activeMeal.title,
                scheduledTime: activeMeal.scheduledTime,
                modality: activeMeal.modality,
                notes: activeMeal.notes,
                config: activeMeal.config,
              }}
              showCalories={plan.showCaloriesToStudent}
              showMacros={plan.showMacrosToStudent}
              busy={busy}
              onBack={() => setActiveMealId(null)}
              onSaveFavorite={async (payload) => {
                await saveFavorite({
                  meal: activeMeal,
                  name: payload.name,
                  selectedOptionId: payload.selectedOptionId,
                  selectedOptionName: payload.selectedOptionName,
                  selectionJson: { items: payload.items },
                  totals: payload.totals,
                });
              }}
              onRegister={async (payload) => {
                await registerMeal({
                  meal: activeMeal,
                  selectedOption: payload.selectedOption,
                  status: payload.status,
                  items: payload.items,
                  substitutions: payload.substitutions,
                  notes: payload.notes,
                });
              }}
            />
          )
        ) : (
          <>
            {/* Navegador de data (< Hoje, 20 dez >) */}
            <div className="flex items-center justify-between gap-2 rounded-full border border-[#363B36] bg-[#1A1D1A] px-2 py-1">
              <button
                type="button"
                onClick={() => changeDate(-1)}
                aria-label="Dia anterior"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#F3F5F0] transition-colors hover:bg-white/[0.06]"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <p className="text-[15px] font-bold text-[#F3F5F0]">
                {effectiveDate && data
                  ? formatDateLabel(effectiveDate, data.todayDate)
                  : "Hoje"}
              </p>
              <button
                type="button"
                onClick={() => changeDate(1)}
                aria-label="Próximo dia"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#F3F5F0] transition-colors hover:bg-white/[0.06]"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[14px] border border-red-500/25 bg-red-500/12 p-3 text-[12px] text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {feedback && (
              <div className="flex items-center gap-2 rounded-[14px] border border-[#D0ED83]/30 bg-[#1B2216] px-3.5 py-2.5 text-[12px] text-[#D0ED83]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{feedback}</span>
              </div>
            )}

            {/* Consumo do dia (diferencia '—' de zero real) */}
            {plan && (plan.showCaloriesToStudent || plan.showMacrosToStudent) && (
              <section
                aria-label="Consumo do dia"
                className="rounded-[20px] border border-[#363B36] bg-[#1A1D1A] p-4"
              >
                <p className="text-[14px] font-medium text-[#A7ADA7]">Consumo do dia</p>

                {plan.showCaloriesToStudent && (
                  <>
                    <p className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
                      {hasRealNutritionData && totals ? (
                        <span className="text-[22px] font-extrabold text-[#F3F5F0]">
                          {formatPtInt(totals.energyKcal)}
                        </span>
                      ) : (
                        <span
                          aria-label="Sem consumo registrado"
                          className="inline-block h-[6px] w-10 -translate-y-1 rounded-[2px] bg-[#F3F5F0]"
                        />
                      )}
                      <span className="text-[17px] font-medium text-[#F3F5F0]">
                        {targets?.energyKcal
                          ? `/ ${formatPtInt(targets.energyKcal)} kcal`
                          : "kcal"}
                      </span>
                    </p>

                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#2B2F2B]">
                      <div
                        className="h-full rounded-full bg-[#D0ED83] transition-all"
                        style={{ width: `${energyPct}%` }}
                      />
                    </div>
                  </>
                )}

                {plan.showMacrosToStudent && (
                  <div className="mt-3.5 grid grid-cols-4 gap-2 text-center">
                    {[
                      {
                        label: "Prot.",
                        value: totals?.proteinGrams ?? 0,
                        target: targets?.proteinGrams,
                      },
                      {
                        label: "Carb.",
                        value: totals?.carbsGrams ?? 0,
                        target: targets?.carbsGrams,
                      },
                      {
                        label: "Gord.",
                        value: totals?.fatGrams ?? 0,
                        target: targets?.fatGrams,
                      },
                      {
                        label: "Fibra",
                        value: totals?.fiberGrams ?? 0,
                        target: targets?.fiberGrams,
                      },
                    ].map((macro) => {
                      const valStr = hasRealNutritionData
                        ? String(Math.round(macro.value))
                        : "—";
                      return (
                        <div key={macro.label} className="min-w-0">
                          <p className="text-[12px] text-[#A7ADA7]">{macro.label}</p>
                          <p className="mt-0.5 truncate text-[13px] font-bold tabular-nums text-[#F3F5F0]">
                            {macro.target ? `${valStr}/${Math.round(macro.target)} g` : `${valStr} g`}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Abas internas (Refeições | Favoritos | Histórico) */}
            <div className="grid grid-cols-3 border-b border-[#363B36]">
              {[
                { id: "meals", label: "Refeições" },
                { id: "favorites", label: "Favoritos" },
                { id: "history", label: "Histórico" },
              ].map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id as typeof tab)}
                    className={`relative flex min-h-[44px] items-center justify-center text-[15px] transition-colors ${
                      active ? "font-bold text-[#F3F5F0]" : "font-medium text-[#A7ADA7]"
                    }`}
                  >
                    {t.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 h-[3px] w-11 rounded-full bg-[#D0ED83]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {loading ? (
              <div className="space-y-3" aria-busy="true">
                <div className="h-[88px] animate-pulse rounded-[18px] bg-[#1A1D1A]" />
                <div className="h-[88px] animate-pulse rounded-[18px] bg-[#1A1D1A]" />
                <div className="h-[88px] animate-pulse rounded-[18px] bg-[#1A1D1A]" />
              </div>
            ) : tab === "meals" ? (
              !plan ? (
                <div className="rounded-[20px] border border-[#363B36] bg-[#1A1D1A] p-6 text-center">
                  <Utensils className="mx-auto mb-2 h-7 w-7 text-[#D0ED83]" aria-hidden="true" />
                  <p className="text-[15px] font-bold text-[#F3F5F0]">
                    Nenhum plano alimentar publicado
                  </p>
                  <p className="mt-1 text-[13px] text-[#A7ADA7]">
                    Aguarde a prescrição do seu nutricionista para montar suas refeições.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2 pt-1">
                    <h2 className="text-[20px] font-extrabold text-[#F3F5F0]">
                      Minhas refeições
                    </h2>
                    <span className="text-[13px] text-[#A7ADA7]">
                      {plan.meals.length}{" "}
                      {plan.meals.length === 1 ? "prescrita" : "prescritas"}
                    </span>
                  </div>

                  {plan.meals.map((meal) => {
                    const status = mealStatuses.get(meal.id) ?? "PENDING";
                    const stMeta = MEAL_STATUS_TEXT[status];
                    const dayLog = mealLogMap.get(meal.id);
                    const isHighlight = highlightedMealId === meal.id;
                    const thumb = getMealThumbnailProps(meal, dayLog);

                    const ctaLabel =
                      status === "BUILDING"
                        ? "Continuar montagem"
                        : meal.modality === "FLEXIBLE_GROUPS"
                          ? "Montar meu prato"
                          : meal.modality === "MULTIPLE_OPTIONS"
                            ? "Escolher opção"
                            : "Registrar refeição";

                    return (
                      <div
                        key={meal.id}
                        className={`rounded-[18px] border p-3 transition-colors ${
                          isHighlight
                            ? "border-[#D0ED83] bg-[#1A1D1A]"
                            : "border-[#363B36] bg-[#1A1D1A]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => openMealCard(meal)}
                          className="flex w-full items-start gap-3.5 text-left"
                        >
                          <NutritionFoodBadge
                            name={thumb.name}
                            imageUrl={thumb.imageUrl}
                            imageKey={thumb.imageKey}
                            foodSlug={thumb.foodSlug}
                            slotType={thumb.slotType}
                            kind={thumb.kind}
                            size="thumb"
                          />
                          <div className="min-w-0 flex-1 pt-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-[16px] font-bold text-[#F3F5F0]">
                                {meal.title}
                              </p>
                              <ChevronRight
                                className="h-5 w-5 shrink-0 text-[#A7ADA7]"
                                aria-hidden="true"
                              />
                            </div>
                            <p className="mt-0.5 text-[13px] tabular-nums text-[#A7ADA7]">
                              {meal.scheduledTime ? `${meal.scheduledTime} · ` : ""}
                              <span className={`font-medium ${stMeta.cls}`}>
                                {stMeta.label}
                              </span>
                            </p>
                          </div>
                        </button>

                        {isHighlight && (
                          <button
                            type="button"
                            onClick={() => setActiveMealId(meal.id)}
                            className="mt-3 flex min-h-[46px] w-full items-center justify-center rounded-[14px] bg-[#D0ED83] px-4 text-[15px] font-extrabold text-[#0E1110] transition-opacity hover:opacity-95"
                          >
                            {ctaLabel}
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {/* Rodapé da ficha + botão Orientações › */}
                  <div className="flex items-center justify-between gap-2 border-t border-[#363B36] pt-3.5 text-[13px]">
                    <span className="min-w-0 truncate text-[#A7ADA7]">
                      {plan.name} · v{plan.version}
                    </span>
                    <button
                      type="button"
                      onClick={() => setGuidelinesOpen(true)}
                      className="inline-flex shrink-0 items-center gap-0.5 font-bold text-[#D0ED83]"
                    >
                      Orientações
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )
            ) : tab === "favorites" ? (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2 pt-1">
                  <h2 className="text-[20px] font-extrabold text-[#F3F5F0]">
                    Seus favoritos
                  </h2>
                  <span className="text-[13px] text-[#A7ADA7]">
                    {data?.favorites.length ?? 0}{" "}
                    {(data?.favorites.length ?? 0) === 1 ? "salvo" : "salvos"}
                  </span>
                </div>

                {!data || data.favorites.length === 0 ? (
                  <div className="rounded-[18px] border border-[#363B36] bg-[#1A1D1A] p-6 text-center text-[13px] text-[#A7ADA7]">
                    <Bookmark className="mx-auto mb-2 h-6 w-6 text-[#A7ADA7]" aria-hidden="true" />
                    Você ainda não salvou nenhuma refeição favorita.
                  </div>
                ) : (
                  <>
                    {data.favorites.map((fav) => {
                      const thumb = getFavoriteThumbnailProps(fav, plan?.meals ?? []);
                      return (
                        <div
                          key={fav.id}
                          className="flex items-center gap-3.5 rounded-[18px] border border-[#363B36] bg-[#1A1D1A] p-3.5"
                        >
                          <NutritionFoodBadge
                            name={thumb.name}
                            imageUrl={thumb.imageUrl}
                            imageKey={thumb.imageKey}
                            foodSlug={thumb.foodSlug}
                            slotType={thumb.slotType}
                            kind={thumb.kind}
                            size="lg"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-[16px] font-bold text-[#F3F5F0]">
                                {fav.name}
                              </p>
                              <span className="shrink-0 text-[12px] font-semibold text-[#D0ED83]">
                                Salvo
                              </span>
                            </div>
                            <p className="truncate text-[13px] text-[#A7ADA7]">
                              {getFavoriteSubtitle(fav)}
                            </p>
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRepeatFavorite(fav)}
                                className="inline-flex min-h-[34px] items-center gap-0.5 text-[14px] font-bold text-[#D0ED83]"
                              >
                                Usar refeição
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteFavorite(fav.id)}
                                aria-label={`Remover ${fav.name} dos favoritos`}
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#A7ADA7] hover:text-red-300"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <p className="pt-1 text-[13px] text-[#A7ADA7]">
                      As porções seguem o plano nutricional vigente.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <NutritionHistoryPanel
                selectedDate={effectiveDate}
                todayDate={data?.todayDate || effectiveDate}
                onRepeatValidated={async (payload) => {
                  const targetMeal = plan?.meals.find((m) => m.id === payload.targetMealId);
                  if (!targetMeal) return;
                  setRepeatReview({
                    sourceLabel: targetMeal.title,
                    targetMeal,
                    items: payload.items,
                    repeatedFromLogId: payload.logId,
                  });
                }}
                onDataChanged={async () => {
                  await load(effectiveDate);
                }}
              />
            )}
          </>
        )}
      </div>

      {/* Bottom Sheet — Orientações gerais do plano */}
      <NutritionBottomSheet
        open={guidelinesOpen}
        onClose={() => setGuidelinesOpen(false)}
        title="Orientações do plano"
        subtitle={plan ? `${plan.name} · v${plan.version}` : undefined}
      >
        <div className="space-y-3 text-[14px] leading-relaxed text-[#F3F5F0]">
          {plan?.generalGuidelines ? (
            <p>{plan.generalGuidelines}</p>
          ) : (
            <p className="text-[#A7ADA7]">
              Nenhuma orientação geral cadastrada para este plano ainda.
            </p>
          )}
          {data?.nutritionist && (
            <div className="rounded-[14px] border border-[#363B36] bg-[#1A1D1A] p-3 text-[12px] text-[#A7ADA7]">
              <p className="font-bold text-[#F3F5F0]">{data.nutritionist.name}</p>
              <p>
                {[data.nutritionist.clinicName, data.nutritionist.crn]
                  .filter(Boolean)
                  .join(" · ") || "Nutricionista responsável"}
              </p>
            </div>
          )}
        </div>
      </NutritionBottomSheet>

      {/* Bottom Sheet — Snapshot da refeição já registrada + correção inline */}
      <NutritionBottomSheet
        open={Boolean(snapshot)}
        onClose={() => {
          setSnapshot(null);
          setSnapshotEditing(false);
        }}
        title={snapshot?.meal.title ?? "Refeição registrada"}
        subtitle={
          snapshot
            ? [
                snapshot.log.loggedTime ? `Às ${snapshot.log.loggedTime}` : snapshot.meal.scheduledTime,
                MEAL_STATUS_TEXT[snapshot.log.status]?.label,
                snapshot.log.selectedOption,
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
      >
        {snapshot && (
          <div className="space-y-4">
            {snapshotEditing && canCorrectSnapshotGrams ? (
              <>
                <p className="text-[12px] text-[#A7ADA7]">
                  Ajuste as quantidades efetivamente consumidas. A prescrição original permanece preservada.
                </p>
                <div className="space-y-2.5">
                  {editItems.map((it, idx) => (
                    <div
                      key={`${it.name}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-[14px] border border-[#363B36] bg-[#1A1D1A] p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold text-[#F3F5F0]">
                          {it.name}
                        </p>
                        <p className="text-[11px] text-[#A7ADA7]">
                          Prescrito: {formatFoodQuantity(it.prescribedGrams ?? it.grams, it.unitLabel)}
                        </p>
                      </div>
                      <label className="flex shrink-0 items-center gap-1.5 text-[12px] text-[#A7ADA7]">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={String(it.consumedGrams ?? it.grams)}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setEditItems((prev) =>
                              prev.map((row, j) =>
                                j === idx
                                  ? {
                                      ...row,
                                      grams: Number.isFinite(next) ? next : 0,
                                      consumedGrams: Number.isFinite(next) ? next : 0,
                                    }
                                  : row,
                              ),
                            );
                          }}
                          className="h-10 w-20 rounded-[10px] border border-[#363B36] bg-[#0E1110] px-2 text-right text-[14px] font-bold tabular-nums text-[#F3F5F0]"
                        />
                        <span>{it.unitLabel ?? "g"}</span>
                      </label>
                    </div>
                  ))}
                </div>
                <label className="block space-y-1 text-[12px] text-[#A7ADA7]">
                  <span>Motivo da correção (opcional)</span>
                  <input
                    type="text"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="Ex.: Ajustei o peso após pesar"
                    className="h-11 w-full rounded-[12px] border border-[#363B36] bg-[#0E1110] px-3 text-[14px] text-[#F3F5F0]"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSnapshotEditing(false)}
                    className="min-h-[46px] flex-1 rounded-[14px] border border-[#363B36] bg-[#1A1D1A] text-[14px] font-semibold text-[#F3F5F0]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void saveSnapshotCorrection()}
                    className="min-h-[46px] flex-1 rounded-[14px] bg-[#D0ED83] text-[14px] font-extrabold text-[#0E1110]"
                  >
                    {busy ? "Salvando..." : "Salvar correção"}
                  </button>
                </div>
              </>
            ) : (
              <>
                {snapshot.log.itemsJson.length === 0 ? (
                  <p className="text-[13px] text-[#A7ADA7]">
                    {snapshot.log.status === "SKIPPED"
                      ? "Esta refeição foi marcada como não realizada."
                      : "Nenhum item detalhado neste registro."}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {snapshot.log.itemsJson.map((it, idx) => (
                      <div
                        key={`${it.name}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-[14px] border border-[#363B36] bg-[#1A1D1A] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-[#F3F5F0]">
                            {it.name}
                          </p>
                          {it.prescribedGrams !== undefined &&
                            it.prescribedGrams !== (it.consumedGrams ?? it.grams) && (
                              <p className="text-[11px] text-[#A7ADA7]">
                                Prescrito: {formatFoodQuantity(it.prescribedGrams, it.unitLabel)}
                              </p>
                            )}
                        </div>
                        <span className="shrink-0 text-[13px] font-bold tabular-nums text-[#D0ED83]">
                          {formatFoodQuantity(it.consumedGrams ?? it.grams, it.unitLabel)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {snapshot.log.consumedTotalsJson &&
                  snapshot.log.consumedTotalsJson.hasCompleteComposition &&
                  (plan?.showCaloriesToStudent || plan?.showMacrosToStudent) && (
                    <div className="grid grid-cols-4 gap-2 rounded-[14px] border border-[#363B36] bg-[#1A1D1A] p-3 text-center text-[11px]">
                      <div>
                        <p className="text-[#A7ADA7]">Kcal</p>
                        <p className="font-bold tabular-nums text-[#D0ED83]">
                          {Math.round(snapshot.log.consumedTotalsJson.energyKcal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#A7ADA7]">Prot.</p>
                        <p className="font-bold tabular-nums text-[#F3F5F0]">
                          {Math.round(snapshot.log.consumedTotalsJson.proteinGrams)} g
                        </p>
                      </div>
                      <div>
                        <p className="text-[#A7ADA7]">Carb.</p>
                        <p className="font-bold tabular-nums text-[#F3F5F0]">
                          {Math.round(snapshot.log.consumedTotalsJson.carbsGrams)} g
                        </p>
                      </div>
                      <div>
                        <p className="text-[#A7ADA7]">Gord.</p>
                        <p className="font-bold tabular-nums text-[#F3F5F0]">
                          {Math.round(snapshot.log.consumedTotalsJson.fatGrams)} g
                        </p>
                      </div>
                    </div>
                  )}

                {snapshot.log.notes && (
                  <p className="rounded-[12px] bg-[#1A1D1A] px-3 py-2 text-[12px] text-[#A7ADA7]">
                    {snapshot.log.notes}
                  </p>
                )}

                <div className="space-y-2">
                  {canCorrectSnapshotGrams && snapshot.log.itemsJson.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSnapshotEditing(true)}
                      className="min-h-[46px] w-full rounded-[14px] bg-[#D0ED83] text-[14px] font-extrabold text-[#0E1110]"
                    >
                      Corrigir registro
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = snapshot.meal.id;
                      setSnapshot(null);
                      setActiveMealId(targetId);
                    }}
                    className="min-h-[44px] w-full rounded-[14px] border border-[#363B36] bg-[#1A1D1A] text-[14px] font-semibold text-[#F3F5F0]"
                  >
                    {snapshot.meal.modality === "FLEXIBLE_GROUPS"
                      ? "Remontar prato"
                      : "Escolher outra opção"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </NutritionBottomSheet>

      {/* Bottom Sheet — Confirmação ao usar favorito ou repetir histórico */}
      <NutritionBottomSheet
        open={Boolean(repeatReview)}
        onClose={() => setRepeatReview(null)}
        title={`Revisar ${repeatReview?.targetMeal.title ?? "refeição"}`}
        subtitle={
          repeatReview
            ? `Baseado em "${repeatReview.sourceLabel}" · validado com o plano vigente`
            : undefined
        }
      >
        {repeatReview && (
          <div className="space-y-4">
            <div className="space-y-2">
              {repeatReview.items.map((it, idx) => (
                <div
                  key={`${it.name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-[14px] border border-[#363B36] bg-[#1A1D1A] px-3.5 py-2.5"
                >
                  <span className="truncate text-[14px] font-medium text-[#F3F5F0]">
                    {it.name}
                  </span>
                  <span className="shrink-0 text-[13px] font-bold tabular-nums text-[#D0ED83]">
                    {formatFoodQuantity(it.consumedGrams ?? it.grams, it.unitLabel)}
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void registerMeal({
                  meal: repeatReview.targetMeal,
                  selectedOption: repeatReview.selectedOptionName,
                  status: "COMPLETED",
                  items: repeatReview.items,
                  favoriteId: repeatReview.favoriteId,
                  repeatedFromLogId: repeatReview.repeatedFromLogId,
                })
              }
              className="min-h-[46px] w-full rounded-[14px] bg-[#D0ED83] text-[15px] font-extrabold text-[#0E1110]"
            >
              {busy ? "Registrando..." : "Confirmar e registrar hoje"}
            </button>
          </div>
        )}
      </NutritionBottomSheet>
    </StudentShell>
  );
}

export default function StudentNutritionPage() {
  return (
    <Suspense
      fallback={
        <StudentShell surfaceClassName="bg-[#0E1110]">
          <div className="h-40 animate-pulse rounded-[18px] bg-[#1A1D1A]" />
        </StudentShell>
      }
    >
      <NutritionPageContent />
    </Suspense>
  );
}
