"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Star } from "lucide-react";
import { NutritionistShell } from "@/components/layout/NutritionistShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface FoodRow {
  id: string;
  name: string;
  category: string;
  preparationState: string;
  sourceName: string;
  referenceGrams: number;
  energyKcal: number;
  carbsGrams: number;
  proteinGrams: number;
  fatGrams: number;
  isFavorite?: boolean;
  nutritionistId: string | null;
}

const CATEGORIES = [
  "",
  "CARB",
  "PROTEIN",
  "CEREAL",
  "LEGUME",
  "FRUIT",
  "VEGETABLE",
  "DAIRY",
  "FAT",
  "BEVERAGE",
  "PREPARATION",
];

export default function NutriFoodsPage() {
  const [items, setItems] = useState<FoodRow[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState("");
  const [foodCat, setFoodCat] = useState("CARB");
  const [prep, setPrep] = useState("COOKED");
  const [kcal, setKcal] = useState("130");
  const [carbs, setCarbs] = useState("28");
  const [prot, setProt] = useState("2.5");
  const [fat, setFat] = useState("0.3");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const sp = new URLSearchParams();
    if (query.trim()) sp.set("q", query.trim());
    if (category) sp.set("category", category);
    if (onlyFavorites) sp.set("favorites", "1");
    sp.set("pageSize", "36");
    try {
      const res = await fetch(`/api/nutritionist/foods?${sp.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setItems(json.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [query, category, onlyFavorites]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 150);
    return () => clearTimeout(t);
  }, [load]);

  async function toggleFav(foodId: string) {
    await fetch(`/api/nutritionist/foods/${foodId}/favorite`, { method: "POST" });
    await load();
  }

  async function handleCreateFood(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/nutritionist/foods", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        category: foodCat,
        preparationState: prep,
        sourceName: "Cadastro próprio",
        referenceGrams: 100,
        energyKcal: Number(kcal),
        carbsGrams: Number(carbs),
        proteinGrams: Number(prot),
        fatGrams: Number(fat),
      }),
    });
    if (res.ok) {
      setName("");
      setShowCreate(false);
      setMsg("Alimento personalizado cadastrado (isolado no seu consultório).");
      await load();
    }
  }

  return (
    <NutritionistShell
      title="Biblioteca de Alimentos"
      subtitle="Referência TACO 4ª ed. (NEPA/UNICAMP) + preparações personalizadas"
      action={
        <Button size="md" onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" />
          Cadastrar alimento
        </Button>
      }
    >
      <div className="space-y-5">
        {msg && (
          <div className="rounded-[12px] border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-4 py-2.5 text-sm text-[#CDFA48]">
            {msg}
          </div>
        )}

        {showCreate && (
          <Card padding="lg" className="space-y-4">
            <h2 className="text-base font-semibold">Novo alimento personalizado</h2>
            <form onSubmit={handleCreateFood} className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input label="Nome" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <label className="block space-y-1.5 text-xs text-[#A1A1AA]">
                <span>Categoria</span>
                <select
                  value={foodCat}
                  onChange={(e) => setFoodCat(e.target.value)}
                  className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                >
                  {CATEGORIES.filter(Boolean).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5 text-xs text-[#A1A1AA]">
                <span>Preparo</span>
                <select
                  value={prep}
                  onChange={(e) => setPrep(e.target.value)}
                  className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                >
                  <option value="RAW">Cru</option>
                  <option value="COOKED">Cozido</option>
                  <option value="GRILLED">Grelhado</option>
                  <option value="BAKED">Assado</option>
                  <option value="PREPARED">Preparado</option>
                </select>
              </label>
              <Input label="Kcal / 100g" type="number" step="0.1" value={kcal} onChange={(e) => setKcal(e.target.value)} />
              <Input label="Carboidrato (g)" type="number" step="0.1" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
              <Input label="Proteína (g)" type="number" step="0.1" value={prot} onChange={(e) => setProt(e.target.value)} />
              <Input label="Gordura (g)" type="number" step="0.1" value={fat} onChange={(e) => setFat(e.target.value)} />
              <div className="flex items-end">
                <Button type="submit" fullWidth>Salvar alimento</Button>
              </div>
            </form>
          </Card>
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#A1A1AA]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar alimento ou sinônimo (ex.: arroz, mandioca, aipim)..."
              className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#171717] pl-10 pr-3 text-sm text-[#F5F5F5] outline-none focus:border-[#CDFA48]/60"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-[46px] rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
          >
            <option value="">Todas categorias</option>
            {CATEGORIES.filter(Boolean).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <Button
            variant={onlyFavorites ? "primary" : "secondary"}
            onClick={() => setOnlyFavorites((v) => !v)}
          >
            <Star className="h-4 w-4" />
            Favoritos
          </Button>
        </div>

        {loading ? (
          <div className="h-48 animate-pulse rounded-[18px] bg-[#171717]" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((f) => (
              <Card key={f.id} padding="md" className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#F5F5F5]">{f.name}</p>
                    <p className="text-[11px] text-[#A1A1AA]">
                      {f.preparationState} • {f.sourceName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFav(f.id)}
                    aria-label="Favoritar alimento"
                    className="rounded-lg p-1.5 hover:bg-[#242424]"
                  >
                    <Star
                      className={`h-4 w-4 ${f.isFavorite ? "fill-[#CDFA48] text-[#CDFA48]" : "text-[#A1A1AA]"}`}
                    />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge>{f.category}</Badge>
                  {f.nutritionistId && <Badge tone="accent">Próprio</Badge>}
                </div>
                <div className="grid grid-cols-4 gap-1 rounded-[10px] bg-[#242424] p-2 text-center text-[11px]">
                  <div>
                    <p className="text-[#A1A1AA]">Kcal</p>
                    <p className="font-semibold">{f.energyKcal}</p>
                  </div>
                  <div>
                    <p className="text-[#A1A1AA]">C</p>
                    <p className="font-semibold">{f.carbsGrams}g</p>
                  </div>
                  <div>
                    <p className="text-[#A1A1AA]">P</p>
                    <p className="font-semibold">{f.proteinGrams}g</p>
                  </div>
                  <div>
                    <p className="text-[#A1A1AA]">G</p>
                    <p className="font-semibold">{f.fatGrams}g</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </NutritionistShell>
  );
}
