"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { NutritionistShell } from "@/components/layout/NutritionistShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface PatientOption {
  studentId: string;
  name: string;
}

interface OptionItemDraft {
  name: string;
  grams: number;
  unitLabel: "g" | "ml" | "unidade" | "fatia";
}

interface MealOptionDraft {
  name: string;
  items: OptionItemDraft[];
}

interface MealDraft {
  slotType:
    | "BREAKFAST"
    | "MORNING_SNACK"
    | "LUNCH"
    | "AFTERNOON_SNACK"
    | "PRE_WORKOUT"
    | "POST_WORKOUT"
    | "DINNER"
    | "SUPPER"
    | "CUSTOM";
  title: string;
  scheduledTime: string;
  modality: "FIXED" | "MULTIPLE_OPTIONS" | "FLEXIBLE_GROUPS";
  notes: string;
  items: Array<{ name: string; grams: number; equivalentPortionGrams: number }>;
  options: MealOptionDraft[];
}

const DEFAULT_OPTIONS: MealOptionDraft[] = [
  {
    name: "Opção 1",
    items: [
      { name: "Pão integral", grams: 2, unitLabel: "fatia" },
      { name: "Ovos mexidos", grams: 2, unitLabel: "unidade" },
    ],
  },
  {
    name: "Opção 2",
    items: [
      { name: "Iogurte natural", grams: 170, unitLabel: "g" },
      { name: "Banana", grams: 1, unitLabel: "unidade" },
    ],
  },
];

const DEFAULT_MEALS: MealDraft[] = [
  {
    slotType: "LUNCH",
    title: "Almoço Flexível",
    scheduledTime: "12:30",
    modality: "FLEXIBLE_GROUPS",
    notes: "Combine as fontes de carboidrato conforme sua preferência somando 100%.",
    items: [
      { name: "Arroz branco cozido", grams: 120, equivalentPortionGrams: 120 },
      { name: "Batata inglesa cozida", grams: 200, equivalentPortionGrams: 200 },
    ],
    options: DEFAULT_OPTIONS,
  },
];

function NutriNewPlanContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStudentId = searchParams.get("studentId") ?? "";

  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [studentId, setStudentId] = useState(initialStudentId);
  const [name, setName] = useState("Plano Alimentar Personalizado");
  const [goal, setGoal] = useState("Reeducação alimentar e performance");
  const [validUntil, setValidUntil] = useState("");
  const [showCalories, setShowCalories] = useState(false);
  const [showMacros, setShowMacros] = useState(false);
  const [meals, setMeals] = useState<MealDraft[]>(DEFAULT_MEALS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/nutritionist/patients", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        const list = (json.patients ?? json.items ?? []) as PatientOption[];
        setPatients(list);
        if (!initialStudentId && list.length > 0) {
          setStudentId(list[0].studentId);
        }
      })
      .catch(() => {});
  }, [initialStudentId]);

  function addMeal() {
    setMeals((prev) => [
      ...prev,
      {
        slotType: "DINNER",
        title: `Refeição ${prev.length + 1}`,
        scheduledTime: "19:30",
        modality: "FIXED",
        notes: "",
        items: [{ name: "Peito de frango grelhado", grams: 150, equivalentPortionGrams: 150 }],
        options: [
          {
            name: "Opção 1",
            items: [{ name: "Iogurte natural", grams: 170, unitLabel: "g" }],
          },
        ],
      },
    ]);
  }

  function updateMeal(idx: number, patch: Partial<MealDraft>) {
    setMeals((prev) => prev.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  }

  function buildMealConfig(m: MealDraft): Record<string, unknown> {
    if (m.modality === "FLEXIBLE_GROUPS") {
      return {
        groups: [
          {
            id: "carb-group",
            label: "Carboidratos (some 100%)",
            required: true,
            allowCombination: true,
            maxChoices: Math.max(2, m.items.length),
            roundingStepGrams: 5,
            options: m.items.map((it, i) => ({
              foodItemId: `custom-${i}-${it.name.toLowerCase().replace(/\s+/g, "-")}`,
              name: it.name,
              equivalentPortionGrams: Number(it.equivalentPortionGrams) || 100,
            })),
          },
        ],
      };
    }
    if (m.modality === "MULTIPLE_OPTIONS") {
      return {
        options: m.options.map((opt, optIdx) => ({
          id: `opt-${optIdx + 1}`,
          name: opt.name.trim() || `Opção ${optIdx + 1}`,
          items: opt.items
            .filter((it) => it.name.trim().length > 0)
            .map((it, i) => ({
              foodItemId: `custom-${optIdx}-${i}-${it.name.toLowerCase().replace(/\s+/g, "-")}`,
              name: it.name.trim(),
              grams: Number(it.grams) || 1,
              unitLabel: it.unitLabel,
            })),
        })),
      };
    }
    return {
      fixedItems: m.items.map((it, i) => ({
        foodItemId: `custom-${i}-${it.name.toLowerCase().replace(/\s+/g, "-")}`,
        name: it.name,
        grams: Number(it.grams) || 100,
      })),
    };
  }

  async function submitPlan(status: "DRAFT" | "PUBLISHED") {
    if (!studentId) {
      setError("Selecione um paciente.");
      return;
    }
    setSaving(true);
    setError(null);
    setWarnings([]);
    try {
      const res = await fetch("/api/nutritionist/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          name,
          goal,
          validUntil: validUntil || null,
          showCaloriesToStudent: showCalories,
          showMacrosToStudent: showMacros,
          status,
          meals: meals.map((m, idx) => ({
            slotType: m.slotType,
            title: m.title,
            scheduledTime: m.scheduledTime || null,
            orderIndex: idx,
            modality: m.modality,
            notes: m.notes || null,
            config: buildMealConfig(m),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao criar plano alimentar.");
        return;
      }
      if (Array.isArray(json.safetyWarnings) && json.safetyWarnings.length > 0) {
        setWarnings(
          json.safetyWarnings.map((w: { message?: string }) => w.message ?? String(w)),
        );
        return;
      }
      router.push(`/nutri/pacientes/${studentId}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <NutritionistShell
      title="Construtor de Plano Alimentar"
      subtitle="Combine refeições fixas, múltiplas opções e grupos flexíveis com equivalência exata"
    >
      <div className="space-y-6">
        <Card padding="lg" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-xs text-[#A1A1AA]">
              <span>Paciente</span>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
              >
                <option value="">Selecione...</option>
                {patients.map((p) => (
                  <option key={p.studentId} value={p.studentId}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Nome do plano"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Objetivo"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
            <Input
              label="Validade (opcional)"
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-4 text-sm text-[#A1A1AA]">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={showCalories}
                onChange={(e) => setShowCalories(e.target.checked)}
                className="accent-[#CDFA48]"
              />
              Mostrar calorias ao paciente
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={showMacros}
                onChange={(e) => setShowMacros(e.target.checked)}
                className="accent-[#CDFA48]"
              />
              Mostrar macronutrientes ao paciente
            </label>
          </div>
        </Card>

        <div className="space-y-4">
          {meals.map((meal, idx) => (
            <Card key={idx} padding="lg" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone="accent">Refeição {idx + 1}</Badge>
                  <span className="text-xs text-[#A1A1AA]">{meal.modality}</span>
                </div>
                {meals.length > 1 && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setMeals((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4" />
                    Remover
                  </Button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <Input
                  label="Título"
                  value={meal.title}
                  onChange={(e) => updateMeal(idx, { title: e.target.value })}
                />
                <label className="block space-y-1.5 text-xs text-[#A1A1AA]">
                  <span>Horário</span>
                  <input
                    type="time"
                    value={meal.scheduledTime}
                    onChange={(e) => updateMeal(idx, { scheduledTime: e.target.value })}
                    className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-[#A1A1AA]">
                  <span>Modalidade</span>
                  <select
                    value={meal.modality}
                    onChange={(e) =>
                      updateMeal(idx, {
                        modality: e.target.value as MealDraft["modality"],
                      })
                    }
                    className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                  >
                    <option value="FIXED">Refeição Fixa</option>
                    <option value="MULTIPLE_OPTIONS">Múltiplas Opções</option>
                    <option value="FLEXIBLE_GROUPS">Grupos Flexíveis (%)</option>
                  </select>
                </label>
                <label className="block space-y-1.5 text-xs text-[#A1A1AA]">
                  <span>Período</span>
                  <select
                    value={meal.slotType}
                    onChange={(e) =>
                      updateMeal(idx, {
                        slotType: e.target.value as MealDraft["slotType"],
                      })
                    }
                    className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                  >
                    <option value="BREAKFAST">Café da manhã</option>
                    <option value="MORNING_SNACK">Lanche manhã</option>
                    <option value="LUNCH">Almoço</option>
                    <option value="AFTERNOON_SNACK">Lanche tarde</option>
                    <option value="PRE_WORKOUT">Pré-treino</option>
                    <option value="POST_WORKOUT">Pós-treino</option>
                    <option value="DINNER">Jantar</option>
                    <option value="SUPPER">Ceia</option>
                  </select>
                </label>
              </div>

              {meal.modality === "MULTIPLE_OPTIONS" ? (
                <div className="space-y-3">
                  <p className="text-xs font-medium text-[#A1A1AA]">
                    Opções completas da refeição (cada opção pode conter vários alimentos e unidades)
                  </p>
                  {meal.options.map((opt, optIdx) => (
                    <div
                      key={optIdx}
                      className="space-y-3 rounded-[14px] border border-white/10 bg-[#1B1D1B] p-3"
                    >
                      <div className="flex flex-wrap items-end justify-between gap-2">
                        <div className="min-w-[180px] flex-1">
                          <Input
                            label={`Nome da opção ${optIdx + 1}`}
                            value={opt.name}
                            onChange={(e) => {
                              const nextOpts = meal.options.map((o, j) =>
                                j === optIdx ? { ...o, name: e.target.value } : o,
                              );
                              updateMeal(idx, { options: nextOpts });
                            }}
                          />
                        </div>
                        {meal.options.length > 1 && (
                          <Button
                            variant="secondary"
                            size="md"
                            onClick={() =>
                              updateMeal(idx, {
                                options: meal.options.filter((_, j) => j !== optIdx),
                              })
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                            Remover opção
                          </Button>
                        )}
                      </div>

                      <div className="space-y-2">
                        {opt.items.map((it, itIdx) => (
                          <div key={itIdx} className="grid gap-2 sm:grid-cols-12">
                            <div className="sm:col-span-5">
                              <Input
                                label="Alimento"
                                value={it.name}
                                onChange={(e) => {
                                  const nextOpts = meal.options.map((o, j) =>
                                    j === optIdx
                                      ? {
                                          ...o,
                                          items: o.items.map((row, k) =>
                                            k === itIdx ? { ...row, name: e.target.value } : row,
                                          ),
                                        }
                                      : o,
                                  );
                                  updateMeal(idx, { options: nextOpts });
                                }}
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <Input
                                label="Qtd."
                                type="number"
                                value={String(it.grams)}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  const nextOpts = meal.options.map((o, j) =>
                                    j === optIdx
                                      ? {
                                          ...o,
                                          items: o.items.map((row, k) =>
                                            k === itIdx ? { ...row, grams: val } : row,
                                          ),
                                        }
                                      : o,
                                  );
                                  updateMeal(idx, { options: nextOpts });
                                }}
                              />
                            </div>
                            <label className="block space-y-1.5 text-xs text-[#A1A1AA] sm:col-span-2">
                              <span>Unidade</span>
                              <select
                                value={it.unitLabel}
                                onChange={(e) => {
                                  const unit = e.target.value as OptionItemDraft["unitLabel"];
                                  const nextOpts = meal.options.map((o, j) =>
                                    j === optIdx
                                      ? {
                                          ...o,
                                          items: o.items.map((row, k) =>
                                            k === itIdx ? { ...row, unitLabel: unit } : row,
                                          ),
                                        }
                                      : o,
                                  );
                                  updateMeal(idx, { options: nextOpts });
                                }}
                                className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                              >
                                <option value="g">g</option>
                                <option value="ml">ml</option>
                                <option value="unidade">unidade</option>
                                <option value="fatia">fatia</option>
                              </select>
                            </label>
                            <div className="flex items-end sm:col-span-3">
                              <Button
                                variant="secondary"
                                size="md"
                                disabled={opt.items.length <= 1}
                                onClick={() => {
                                  const nextOpts = meal.options.map((o, j) =>
                                    j === optIdx
                                      ? {
                                          ...o,
                                          items: o.items.filter((_, k) => k !== itIdx),
                                        }
                                      : o,
                                  );
                                  updateMeal(idx, { options: nextOpts });
                                }}
                              >
                                Remover item
                              </Button>
                            </div>
                          </div>
                        ))}

                        <Button
                          variant="secondary"
                          size="md"
                          onClick={() => {
                            const nextOpts = meal.options.map((o, j) =>
                              j === optIdx
                                ? {
                                    ...o,
                                    items: [
                                      ...o.items,
                                      { name: "Novo alimento", grams: 100, unitLabel: "g" as const },
                                    ],
                                  }
                                : o,
                            );
                            updateMeal(idx, { options: nextOpts });
                          }}
                        >
                          <Plus className="h-4 w-4" />
                          Adicionar alimento à opção
                        </Button>
                      </div>
                    </div>
                  ))}

                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() =>
                      updateMeal(idx, {
                        options: [
                          ...meal.options,
                          {
                            name: `Opção ${meal.options.length + 1}`,
                            items: [{ name: "Novo alimento", grams: 100, unitLabel: "g" }],
                          },
                        ],
                      })
                    }
                  >
                    <Plus className="h-4 w-4" />
                    Adicionar opção completa
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {meal.items.map((it, itIdx) => (
                    <div key={itIdx} className="grid gap-2 sm:grid-cols-3">
                      <Input
                        label="Alimento"
                        value={it.name}
                        onChange={(e) => {
                          const copy = [...meal.items];
                          copy[itIdx] = { ...copy[itIdx], name: e.target.value };
                          updateMeal(idx, { items: copy });
                        }}
                      />
                      <Input
                        label={
                          meal.modality === "FLEXIBLE_GROUPS"
                            ? "Porção 100% equivalente (g)"
                            : "Quantidade (g)"
                        }
                        type="number"
                        value={String(
                          meal.modality === "FLEXIBLE_GROUPS"
                            ? it.equivalentPortionGrams
                            : it.grams,
                        )}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          const copy = [...meal.items];
                          copy[itIdx] = {
                            ...copy[itIdx],
                            grams: val,
                            equivalentPortionGrams: val,
                          };
                          updateMeal(idx, { items: copy });
                        }}
                      />
                      <div className="flex items-end">
                        <Button
                          variant="secondary"
                          size="md"
                          onClick={() => {
                            updateMeal(idx, {
                              items: meal.items.filter((_, j) => j !== itIdx),
                            });
                          }}
                        >
                          Remover item
                        </Button>
                      </div>
                    </div>
                  ))}
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() =>
                      updateMeal(idx, {
                        items: [
                          ...meal.items,
                          { name: "Novo alimento", grams: 100, equivalentPortionGrams: 100 },
                        ],
                      })
                    }
                  >
                    <Plus className="h-4 w-4" />
                    Adicionar alimento
                  </Button>
                </div>
              )}

              <Input
                label="Orientações da refeição"
                value={meal.notes}
                onChange={(e) => updateMeal(idx, { notes: e.target.value })}
              />
            </Card>
          ))}

          <Button variant="secondary" onClick={addMeal}>
            <Plus className="h-4 w-4" />
            Adicionar refeição
          </Button>
        </div>

        {warnings.length > 0 && (
          <Card padding="md" className="border-amber-400/30 bg-amber-400/10 text-sm text-amber-200">
            {warnings.join(" • ")}
          </Card>
        )}
        {error && (
          <Card padding="md" className="border-red-400/30 bg-red-400/10 text-sm text-red-300">
            {error}
          </Card>
        )}

        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" size="lg" loading={saving} onClick={() => submitPlan("DRAFT")}>
            Salvar rascunho
          </Button>
          <Button size="lg" loading={saving} onClick={() => submitPlan("PUBLISHED")}>
            Publicar para o paciente
          </Button>
        </div>
      </div>
    </NutritionistShell>
  );
}

export default function NutriNewPlanPage() {
  return (
    <Suspense
      fallback={
        <NutritionistShell title="Construtor de Plano Alimentar">
          <div className="h-48 animate-pulse rounded-[18px] bg-[#171717]" />
        </NutritionistShell>
      }
    >
      <NutriNewPlanContent />
    </Suspense>
  );
}
