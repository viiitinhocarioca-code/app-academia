"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckSquare, ShoppingCart, Square } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Button, Card } from "@/components/ui/primitives";
import type { ShoppingListItemDTO } from "@/modules/nutrition/calculator";

interface ShoppingListDTO {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  itemsJson: ShoppingListItemDTO[];
}

interface ShoppingMealItemInput {
  name: string;
  grams: number;
  category?: "PRODUCE" | "PROTEINS" | "CEREALS" | "DAIRY" | "GROCERY" | "OTHER";
  purchaseConversionFactor?: number | null;
}

export default function StudentShoppingListPage() {
  const [lists, setLists] = useState<ShoppingListDTO[]>([]);
  const [activeMeals, setActiveMeals] = useState<ShoppingMealItemInput[]>([]);
  const [todayDate, setTodayDate] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/student/nutrition", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setLists(json.shoppingLists ?? []);
      setTodayDate(json.todayDate ?? "");
      const extracted: ShoppingMealItemInput[] = [];
      for (const m of json.activePlan?.meals ?? []) {
        for (const it of m.config?.fixedItems ?? []) {
          extracted.push({
            name: it.name,
            grams: Number(it.grams) || 100,
            category: it.shoppingCategory,
            purchaseConversionFactor: it.purchaseConversionFactor ?? null,
          });
        }
        // Em refeições com múltiplas opções, considera apenas a Opção A (padrão) para evitar somar opções mutuamente exclusivas
        const firstOpt = m.config?.options?.[0];
        if (firstOpt) {
          for (const it of firstOpt.items ?? []) {
            extracted.push({
              name: it.name,
              grams: Number(it.grams) || 100,
              category: it.shoppingCategory,
              purchaseConversionFactor: it.purchaseConversionFactor ?? null,
            });
          }
        }
        // Em grupos flexíveis, respeita maxChoices usando equivalência da 1ª opção (ou divisão apenas entre maxChoices)
        for (const g of m.config?.groups ?? []) {
          const cap = g.allowCombination
            ? Math.max(1, Math.min(g.maxChoices || 1, (g.options ?? []).length))
            : 1;
          const chosen = (g.options ?? []).slice(0, cap);
          for (const opt of chosen) {
            extracted.push({
              name: opt.name,
              grams: Math.round((Number(opt.equivalentPortionGrams) || 100) / cap),
              category: opt.shoppingCategory,
              purchaseConversionFactor: opt.purchaseConversionFactor ?? null,
            });
          }
        }
      }
      setActiveMeals(extracted);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function generateWeeklyList() {
    if (activeMeals.length === 0) return;
    setGenerating(true);
    try {
      const start = todayDate || new Date().toISOString().slice(0, 10);
      const endObj = new Date(`${start}T12:00:00.000Z`);
      endObj.setUTCDate(endObj.getUTCDate() + 6);
      const end = endObj.toISOString().slice(0, 10);
      await fetch("/api/student/nutrition/shopping-list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Lista Semanal (7 dias)",
          startDate: start,
          endDate: end,
          selectedMealItems: activeMeals,
        }),
      });
      await load();
    } finally {
      setGenerating(false);
    }
  }

  async function toggleItem(list: ShoppingListDTO, itemId: string) {
    const previousLists = lists;
    const nextItems = (list.itemsJson ?? []).map((it) =>
      it.id === itemId ? { ...it, checked: !it.checked } : it,
    );
    setLists((prev) =>
      prev.map((l) => (l.id === list.id ? { ...l, itemsJson: nextItems } : l)),
    );
    const res = await fetch("/api/student/nutrition/shopping-list", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listId: list.id, items: nextItems }),
    });
    if (!res.ok) {
      setLists(previousLists);
    }
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link href="/app/alimentacao" className="rounded-lg p-1.5 hover:bg-[#242424]">
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <h1 className="text-lg font-bold text-[#F5F5F5]">Lista de Compras</h1>
          </div>
          <Button
            size="md"
            loading={generating}
            disabled={activeMeals.length === 0}
            onClick={generateWeeklyList}
          >
            <ShoppingCart className="h-4 w-4" />
            Gerar 7 dias
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="h-40 animate-pulse rounded-[18px] bg-[#171717]" />
      ) : lists.length === 0 ? (
        <Card padding="lg" className="space-y-2 text-center">
          <ShoppingCart className="mx-auto h-9 w-9 text-[#A1A1AA]" />
          <p className="text-sm text-[#A1A1AA]">
            {activeMeals.length > 0
              ? 'Toque em "Gerar 7 dias" para calcular sua lista automaticamente.'
              : "Ative um plano alimentar para gerar sua lista de compras."}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {lists.map((list) => (
            <Card key={list.id} padding="md" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#F5F5F5]">{list.title}</p>
                  <p className="text-xs text-[#A1A1AA]">
                    {list.startDate} até {list.endDate}
                  </p>
                </div>
                <Badge tone="accent">
                  {(list.itemsJson ?? []).filter((i) => i.checked).length}/
                  {(list.itemsJson ?? []).length}
                </Badge>
              </div>
              <div className="space-y-2">
                {(list.itemsJson ?? []).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleItem(list, item.id)}
                    className="flex min-h-[44px] w-full items-center justify-between rounded-[10px] bg-[#242424] px-3 py-2 text-left text-sm"
                  >
                    <span className="flex items-center gap-2.5">
                      {item.checked ? (
                        <CheckSquare className="h-4 w-4 text-[#CDFA48]" />
                      ) : (
                        <Square className="h-4 w-4 text-[#A1A1AA]" />
                      )}
                      <span
                        className={
                          item.checked ? "text-[#A1A1AA] line-through" : "text-[#F5F5F5]"
                        }
                      >
                        {item.name}
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-[#CDFA48]">
                      {item.displayLabel ?? `${item.purchaseGrams ?? item.consumedGrams} g`}
                    </span>
                  </button>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </StudentShell>
  );
}
