"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Apple,
  CalendarDays,
  CheckCircle2,
  ShoppingCart,
  Utensils,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Badge, Button, Card } from "@/components/ui/primitives";
import {
  calculateFlexibleGroupPortions,
  type FlexibleGroupSpec,
  type MealConfigSpec,
} from "@/modules/nutrition/calculator";

interface MealDTO {
  id: string;
  slotType: string;
  title: string;
  scheduledTime: string | null;
  modality: "FIXED" | "MULTIPLE_OPTIONS" | "FLEXIBLE_GROUPS";
  notes: string | null;
  config: MealConfigSpec;
}

interface NutritionOverviewPayload {
  todayDate: string;
  nutritionist: { id: string; name: string; clinicName: string | null; crn: string | null } | null;
  activePlan: {
    id: string;
    name: string;
    goal: string | null;
    version: number;
    validUntil: string | null;
    generalGuidelines: string | null;
    meals: MealDTO[];
  } | null;
  dayLogs: Array<{
    id: string;
    mealPlanMealId: string | null;
    mealTitleSnapshot: string;
    loggedTime: string | null;
  }>;
  upcomingAppointments: Array<{
    id: string;
    title: string;
    scheduledDate: string;
    scheduledTime: string;
  }>;
}

function FlexibleMealCard({
  meal,
  planId,
  alreadyLogged,
  onLogged,
}: {
  meal: MealDTO;
  planId: string;
  alreadyLogged: boolean;
  onLogged: () => Promise<void>;
}) {
  const group: FlexibleGroupSpec | undefined = meal.config.groups?.[0];
  const [pcts, setPcts] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    if (group && group.options.length > 0) {
      const cap = group.allowCombination
        ? Math.max(1, Math.min(group.maxChoices || 1, group.options.length))
        : 1;
      const chosen = group.options.slice(0, cap);
      const even = Math.floor(100 / chosen.length);
      group.options.forEach((opt, idx) => {
        if (idx < cap) {
          init[opt.foodItemId] =
            idx === 0 ? 100 - even * (chosen.length - 1) : even;
        } else {
          init[opt.foodItemId] = 0;
        }
      });
    }
    return init;
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!group) return null;

  const selections = group.options
    .filter((opt) => (pcts[opt.foodItemId] ?? 0) > 0)
    .map((opt) => ({
      foodItemId: opt.foodItemId,
      proportionPct: pcts[opt.foodItemId] ?? 0,
    }));

  const calc = calculateFlexibleGroupPortions(group, selections);
  const totalPct = group.options.reduce((s, opt) => s + (pcts[opt.foodItemId] ?? 0), 0);

  async function logMeal() {
    if (!calc.ok) {
      setErr(calc.errorMessage ?? "Combinação inválida.");
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/student/nutrition/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mealPlanId: planId,
          mealPlanMealId: meal.id,
          mealTitleSnapshot: meal.title,
          selectedOption: group?.label ?? "Flexível",
          items: calc.items.map((p) => ({
            foodItemId: p.foodItemId,
            name: p.name,
            grams: p.roundedGrams,
          })),
        }),
      });
      if (!res.ok) {
        setErr("Erro ao registrar refeição.");
        return;
      }
      await onLogged();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card padding="md" className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-[#F5F5F5]">{meal.title}</p>
          <p className="text-xs text-[#A1A1AA]">
            {meal.scheduledTime ? `${meal.scheduledTime} • ` : ""}
            Monte sua combinação (soma:{" "}
            <strong className={totalPct === 100 ? "text-[#CDFA48]" : "text-amber-300"}>
              {totalPct}%
            </strong>
            )
          </p>
        </div>
        <Badge tone={alreadyLogged ? "accent" : "neutral"}>
          {alreadyLogged ? "Registrada" : "Flexível"}
        </Badge>
      </div>

      {meal.notes && <p className="text-xs text-[#A1A1AA]">{meal.notes}</p>}

      <div className="space-y-3 rounded-[12px] bg-[#242424] p-3">
        <p className="text-xs font-medium text-[#CDFA48]">{group.label}</p>
        {group.options.map((opt) => {
          const pct = pcts[opt.foodItemId] ?? 0;
          const portion = calc.items.find((p) => p.foodItemId === opt.foodItemId);
          return (
            <div key={opt.foodItemId} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#F5F5F5]">{opt.name}</span>
                <span className="text-[#CDFA48]">
                  {pct}% →{" "}
                  {portion
                    ? `${portion.roundedGrams} g`
                    : `${Math.round((opt.equivalentPortionGrams * pct) / 100)} g`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={pct}
                onChange={(e) =>
                  setPcts((prev) => ({
                    ...prev,
                    [opt.foodItemId]: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#CDFA48]"
              />
              <p className="text-[10px] text-[#A1A1AA]">
                Base 100%: {opt.equivalentPortionGrams} g
              </p>
            </div>
          );
        })}
      </div>

      {!calc.ok && calc.errorMessage && (
        <p className="text-xs text-amber-300">{calc.errorMessage}</p>
      )}
      {err && <p className="text-xs text-red-300">{err}</p>}

      <Button fullWidth size="md" loading={saving} disabled={!calc.ok} onClick={logMeal}>
        <CheckCircle2 className="h-4 w-4" />
        {alreadyLogged ? "Registrar novamente" : "Registrar refeição"}
      </Button>
    </Card>
  );
}

export default function StudentNutritionPage() {
  const [data, setData] = useState<NutritionOverviewPayload | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [logError, setLogError] = useState<string | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/student/nutrition", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (res.ok) {
        setData((await res.json()) as NutritionOverviewPayload);
        setNeedsAuth(false);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function logSimpleMeal(meal: MealDTO, planId: string) {
    setLogError(null);
    let items: Array<{ name: string; grams: number }> = [];
    let selectedOption: string | null = null;
    if (meal.modality === "MULTIPLE_OPTIONS" && meal.config.options?.length) {
      const chosenId = selectedOptions[meal.id] ?? meal.config.options[0].id;
      const opt =
        meal.config.options.find((o) => o.id === chosenId) ?? meal.config.options[0];
      selectedOption = opt.name;
      items = opt.items.map((it) => ({ name: it.name, grams: it.grams }));
    } else {
      items = (meal.config.fixedItems ?? []).map((it) => ({
        name: it.name,
        grams: it.grams,
      }));
    }

    const res = await fetch("/api/student/nutrition/logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mealPlanId: planId,
        mealPlanMealId: meal.id,
        mealTitleSnapshot: meal.title,
        selectedOption,
        items,
      }),
    });
    if (!res.ok) {
      setLogError("Não foi possível registrar a refeição. Tente novamente.");
      return;
    }
    await load();
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-[#F5F5F5]">Alimentação</h1>
            <p className="text-xs text-[#A1A1AA]">
              {data?.nutritionist
                ? `Nutri: ${data.nutritionist.name}`
                : "Plano alimentar e equivalências"}
            </p>
          </div>
          <Link href="/app/alimentacao/compras">
            <Button variant="secondary" size="md">
              <ShoppingCart className="h-4 w-4 text-[#CDFA48]" />
              Compras
            </Button>
          </Link>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={load} />
      ) : loading ? (
        <div className="space-y-3">
          <div className="h-28 animate-pulse rounded-[18px] bg-[#171717]" />
          <div className="h-44 animate-pulse rounded-[18px] bg-[#171717]" />
        </div>
      ) : !data?.activePlan ? (
        <Card padding="lg" className="space-y-3 text-center">
          <Apple className="mx-auto h-10 w-10 text-[#CDFA48]" />
          <h2 className="text-base font-semibold">Nenhum plano alimentar ativo</h2>
          <p className="text-sm text-[#A1A1AA]">
            Vincule seu nutricionista usando um código de convite em{" "}
            <Link href="/app/perfil" className="text-[#CDFA48] hover:underline">
              Meu Perfil → Profissionais Vinculados
            </Link>{" "}
            para visualizar suas refeições aqui.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card padding="md" className="space-y-1 border-[#CDFA48]/25 bg-[#171717]">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#F5F5F5]">{data.activePlan.name}</p>
              <Badge tone="accent">v{data.activePlan.version}</Badge>
            </div>
            {data.activePlan.goal && (
              <p className="text-xs text-[#A1A1AA]">{data.activePlan.goal}</p>
            )}
            <p className="text-xs text-[#CDFA48]">
              {data.dayLogs.length} registro(s) realizados hoje
            </p>
          </Card>

          {logError && (
            <Card padding="sm" className="border-red-400/30 bg-red-400/10 text-xs text-red-300">
              {logError}
            </Card>
          )}

          {data.upcomingAppointments.length > 0 && (
            <Card padding="md" className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CalendarDays className="h-5 w-5 text-[#CDFA48]" />
                <div>
                  <p className="text-sm font-medium">{data.upcomingAppointments[0].title}</p>
                  <p className="text-xs text-[#A1A1AA]">
                    {data.upcomingAppointments[0].scheduledDate} às{" "}
                    {data.upcomingAppointments[0].scheduledTime}
                  </p>
                </div>
              </div>
              <Badge tone="accent">Consulta</Badge>
            </Card>
          )}

          {data.activePlan.meals.map((meal) => {
            const logged = data.dayLogs.some((l) => l.mealPlanMealId === meal.id);
            if (meal.modality === "FLEXIBLE_GROUPS") {
              return (
                <FlexibleMealCard
                  key={meal.id}
                  meal={meal}
                  planId={data.activePlan!.id}
                  alreadyLogged={logged}
                  onLogged={load}
                />
              );
            }

            return (
              <Card key={meal.id} padding="md" className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Utensils className="h-4 w-4 text-[#CDFA48]" />
                    <div>
                      <p className="font-semibold text-[#F5F5F5]">{meal.title}</p>
                      <p className="text-xs text-[#A1A1AA]">
                        {meal.scheduledTime ?? meal.modality}
                      </p>
                    </div>
                  </div>
                  <Badge tone={logged ? "accent" : "neutral"}>
                    {logged ? "Registrada" : meal.modality}
                  </Badge>
                </div>

                {meal.modality === "MULTIPLE_OPTIONS" && meal.config.options ? (
                  <div className="space-y-2">
                    {meal.config.options.map((opt) => {
                      const active =
                        (selectedOptions[meal.id] ?? meal.config.options![0].id) === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setSelectedOptions((p) => ({ ...p, [meal.id]: opt.id }))
                          }
                          className={`w-full rounded-[12px] border p-3 text-left text-xs ${
                            active
                              ? "border-[#CDFA48] bg-[#CDFA48]/10 text-[#F5F5F5]"
                              : "border-white/10 bg-[#242424] text-[#A1A1AA]"
                          }`}
                        >
                          <p className="font-semibold">{opt.name}</p>
                          <p className="mt-0.5">
                            {opt.items.map((it) => `${it.name} (${it.grams}g)`).join(" • ")}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-1 rounded-[12px] bg-[#242424] p-3 text-xs text-[#F5F5F5]">
                    {(meal.config.fixedItems ?? []).map((it, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>{it.name}</span>
                        <span className="font-semibold text-[#CDFA48]">{it.grams} g</span>
                      </div>
                    ))}
                  </div>
                )}

                <Button
                  fullWidth
                  variant={logged ? "secondary" : "primary"}
                  onClick={() => logSimpleMeal(meal, data.activePlan!.id)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {logged ? "Registrar novamente" : "Marcar como realizada"}
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </StudentShell>
  );
}
