"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  CheckCircle2,
  Eye,
  GripVertical,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { TrainerAuthPrompt } from "@/components/trainer/TrainerAuthGate";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import {
  ExerciseMediaViewer,
  type DistributableMediaItem,
} from "@/components/workout/ExerciseMediaViewer";

interface LibraryExercise {
  id: string;
  namePt: string;
  nameEn: string;
  instructions: string | null;
  primaryMuscle: { namePt: string };
  equipment: { namePt: string };
  media: DistributableMediaItem[];
}

export interface BuilderExercise {
  uid: string;
  exerciseId: string;
  namePt: string;
  musclePt: string;
  equipmentPt: string;
  sets: number;
  repsRange: string;
  targetLoadKg: string;
  restSeconds: number;
  notes: string;
  alternativeExerciseIds?: string[];
  media: DistributableMediaItem[];
  instructions: string | null;
}

export interface BuilderDay {
  uid: string;
  label: string;
  name: string;
  notes: string;
  cardioConfig?: {
    enabled: boolean;
    mode: "RUNNING" | "WALKING" | "TREADMILL";
    targetKm?: number | null;
    targetDurationMin?: number | null;
    notes?: string | null;
  } | null;
  exercises: BuilderExercise[];
}

interface StudentOpt {
  student: { id: string; user: { name: string } };
}

interface TemplateOpt {
  id: string;
  name: string;
  goal: string | null;
  structureJson: {
    days?: Array<{
      label: string;
      name: string;
      notes?: string | null;
      exercises: Array<{
        exerciseId: string;
        sets: number;
        repsRange: string;
        targetLoadKg?: number | null;
        restSeconds?: number;
        notes?: string | null;
      }>;
    }>;
  };
}

export interface InitialPlanData {
  id: string;
  studentId: string;
  name: string;
  goal: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  version: number;
  endsAt: string | null;
  days: BuilderDay[];
}

export interface InitialTemplateData {
  id: string;
  name: string;
  goal: string | null;
  days: BuilderDay[];
}

export function WorkoutBuilder({
  initialPlan,
  initialTemplate,
  preselectedStudentId,
}: {
  initialPlan?: InitialPlanData;
  initialTemplate?: InitialTemplateData;
  preselectedStudentId?: string;
}) {
  const router = useRouter();
  const isTemplateMode = Boolean(initialTemplate);
  const [needsAuth, setNeedsAuth] = useState(false);

  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [templates, setTemplates] = useState<TemplateOpt[]>([]);
  const [library, setLibrary] = useState<LibraryExercise[]>([]);
  const [searchQ, setSearchQ] = useState("");
  const [mediaOnly, setMediaOnly] = useState(false);
  const [searching, setSearching] = useState(false);

  const [studentId, setStudentId] = useState(
    initialPlan?.studentId ?? preselectedStudentId ?? "",
  );
  const [planName, setPlanName] = useState(
    initialPlan?.name ?? initialTemplate?.name ?? "Protocolo Hipertrofia ABC",
  );
  const [goal, setGoal] = useState(
    initialPlan?.goal ?? initialTemplate?.goal ?? "Hipertrofia",
  );
  const [endsAt, setEndsAt] = useState(
    initialPlan?.endsAt ? initialPlan.endsAt.slice(0, 10) : "",
  );
  const [days, setDays] = useState<BuilderDay[]>(
    initialPlan?.days ??
      initialTemplate?.days ?? [
        {
          uid: "day-a",
          label: "Treino A",
          name: "Peito, Ombro e Tríceps",
          notes: "",
          exercises: [],
        },
      ],
  );
  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const [previewExercise, setPreviewExercise] =
    useState<LibraryExercise | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const uidSeq = useRef(1);
  const nextUid = (prefix: string) => `${prefix}-${uidSeq.current++}`;

  const loadMetadata = useCallback(async () => {
    const [sRes, tRes] = await Promise.all([
      fetch("/api/trainer/students", { cache: "no-store" }),
      fetch("/api/trainer/templates", { cache: "no-store" }),
    ]);
    if (sRes.status === 401 || tRes.status === 401) {
      setNeedsAuth(true);
      return;
    }
    setNeedsAuth(false);
    if (sRes.ok) {
      const sj = await sRes.json();
      const list = (sj.students ?? []) as StudentOpt[];
      setStudents(list);
      if (!studentId && list[0]) {
        setStudentId(list[0].student.id);
      }
    }
    if (tRes.ok) {
      const tj = await tRes.json();
      setTemplates(tj.templates ?? []);
    }
  }, [studentId]);

  const searchLibrary = useCallback(async () => {
    setSearching(true);
    try {
      const sp = new URLSearchParams({ pageSize: "15" });
      if (searchQ.trim()) sp.set("q", searchQ.trim());
      if (mediaOnly) sp.set("mediaOnly", "true");
      const res = await fetch(`/api/exercises?${sp.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setLibrary(json.items ?? []);
      }
    } finally {
      setSearching(false);
    }
  }, [searchQ, mediaOnly]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/trainer/students", { cache: "no-store" }),
      fetch("/api/trainer/templates", { cache: "no-store" }),
    ]).then(async ([sRes, tRes]) => {
      if (cancelled) return;
      if (sRes.status === 401 || tRes.status === 401) {
        setNeedsAuth(true);
        return;
      }
      setNeedsAuth(false);
      if (sRes.ok) {
        const sj = await sRes.json();
        const list = (sj.students ?? []) as StudentOpt[];
        if (!cancelled) {
          setStudents(list);
          if (!studentId && list[0]) {
            setStudentId(list[0].student.id);
          }
        }
      }
      if (tRes.ok) {
        const tj = await tRes.json();
        if (!cancelled) setTemplates(tj.templates ?? []);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      searchLibrary();
    }, 180);
    return () => clearTimeout(timer);
  }, [searchLibrary]);

  const activeDay = days[activeDayIndex] ?? days[0];

  function addDivision() {
    const letters = ["A", "B", "C", "D", "E", "F"];
    const nextLetter = letters[days.length] ?? String(days.length + 1);
    setDays((prev) => [
      ...prev,
      {
        uid: nextUid("day"),
        label: `Treino ${nextLetter}`,
        name: "Divisão personalizada",
        notes: "",
        exercises: [],
      },
    ]);
    setActiveDayIndex(days.length);
  }

  function duplicateActiveDivision() {
    const letters = ["A", "B", "C", "D", "E", "F"];
    const nextLetter = letters[days.length] ?? String(days.length + 1);
    const cloned: BuilderDay = {
      uid: nextUid("day-copy"),
      label: `Treino ${nextLetter}`,
      name: `${activeDay.name} (Cópia)`,
      notes: activeDay.notes,
      exercises: activeDay.exercises.map((ex) => ({
        ...ex,
        uid: nextUid("ex-copy"),
      })),
    };
    setDays((prev) => [...prev, cloned]);
    setActiveDayIndex(days.length);
  }

  function removeDivision(idx: number) {
    if (days.length <= 1) return;
    setDays((prev) => prev.filter((_, i) => i !== idx));
    setActiveDayIndex(Math.max(0, idx - 1));
  }

  function updateActiveDay(patch: Partial<BuilderDay>) {
    setDays((prev) =>
      prev.map((d, i) => (i === activeDayIndex ? { ...d, ...patch } : d)),
    );
  }

  function addExerciseToActiveDay(ex: LibraryExercise) {
    setFeedback(null);
    setErrorMsg(null);
    const nextItem: BuilderExercise = {
      uid: nextUid("ex"),
      exerciseId: ex.id,
      namePt: ex.namePt,
      musclePt: ex.primaryMuscle.namePt,
      equipmentPt: ex.equipment.namePt,
      sets: 3,
      repsRange: "10-12",
      targetLoadKg: "",
      restSeconds: 75,
      notes: "",
      media: ex.media,
      instructions: ex.instructions,
    };
    updateActiveDay({ exercises: [...activeDay.exercises, nextItem] });
  }

  function updateExercise(uid: string, patch: Partial<BuilderExercise>) {
    updateActiveDay({
      exercises: activeDay.exercises.map((item) =>
        item.uid === uid ? { ...item, ...patch } : item,
      ),
    });
  }

  function removeExercise(uid: string) {
    updateActiveDay({
      exercises: activeDay.exercises.filter((item) => item.uid !== uid),
    });
  }

  function moveExercise(fromIdx: number, toIdx: number) {
    if (
      toIdx < 0 ||
      toIdx >= activeDay.exercises.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    const list = [...activeDay.exercises];
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    updateActiveDay({ exercises: list });
  }

  async function applyTemplateSelection(templateId: string) {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl || !tpl.structureJson?.days) return;
    setPlanName(tpl.name);
    if (tpl.goal) setGoal(tpl.goal);

    const mappedDays: BuilderDay[] = tpl.structureJson.days.map((d, idx) => ({
      uid: nextUid(`tpl-day-${idx}`),
      label: d.label,
      name: d.name,
      notes: d.notes ?? "",
      exercises: d.exercises.map((ex, eIdx) => {
        const found = library.find((l) => l.id === ex.exerciseId);
        return {
          uid: nextUid(`tpl-ex-${idx}-${eIdx}`),
          exerciseId: ex.exerciseId,
          namePt: found?.namePt ?? "Exercício do modelo",
          musclePt: found?.primaryMuscle.namePt ?? "Geral",
          equipmentPt: found?.equipment.namePt ?? "Equipamento",
          sets: ex.sets,
          repsRange: ex.repsRange,
          targetLoadKg:
            ex.targetLoadKg !== null && ex.targetLoadKg !== undefined
              ? String(ex.targetLoadKg)
              : "",
          restSeconds: ex.restSeconds ?? 75,
          notes: ex.notes ?? "",
          media: found?.media ?? [],
          instructions: found?.instructions ?? null,
        };
      }),
    }));
    setDays(mappedDays);
    setActiveDayIndex(0);
    setFeedback(`Modelo "${tpl.name}" carregado para personalização.`);
  }

  function buildPayloadDays() {
    return days.map((d) => ({
      label: d.label,
      name: d.name,
      notes: d.notes || null,
      cardioConfig: d.cardioConfig?.enabled ? d.cardioConfig : null,
      exercises: d.exercises.map((ex) => ({
        exerciseId: ex.exerciseId,
        sets: Math.max(1, Number(ex.sets) || 3),
        repsRange: ex.repsRange.trim() || "10",
        targetLoadKg: ex.targetLoadKg ? Number(ex.targetLoadKg) : null,
        restSeconds: Math.max(10, Number(ex.restSeconds) || 60),
        notes: ex.notes || null,
        alternativeExerciseIds: ex.alternativeExerciseIds ?? [],
      })),
    }));
  }

  async function persistPlan(mode: "DRAFT" | "PUBLISHED") {
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      if (!studentId) {
        setErrorMsg("Selecione um aluno antes de salvar a ficha.");
        return;
      }

      const payloadDays = buildPayloadDays();
      const endsAtIso = endsAt ? new Date(`${endsAt}T23:59:59Z`).toISOString() : null;

      if (initialPlan) {
        const res = await fetch(`/api/trainer/plans/${initialPlan.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: planName,
            goal: goal || null,
            endsAt: endsAtIso,
            days: payloadDays,
            publishNow: mode === "PUBLISHED",
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Erro ao atualizar ficha.");
          return;
        }
        setFeedback(
          mode === "PUBLISHED"
            ? `Ficha publicada (v${data.plan.version})! Histórico anterior preservado.`
            : "Rascunho atualizado.",
        );
        router.refresh();
        return;
      }

      const res = await fetch("/api/trainer/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          name: planName,
          goal: goal || null,
          status: mode,
          endsAt: endsAtIso,
          days: payloadDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Erro ao criar ficha.");
        return;
      }

      setFeedback(
        mode === "PUBLISHED"
          ? "Ficha publicada e disponibilizada imediatamente para o aluno!"
          : "Ficha salva como rascunho!",
      );
      router.push(`/personal/alunos/${studentId}`);
    } finally {
      setSaving(false);
    }
  }

  async function saveAsTemplate() {
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const endpoint = initialTemplate
        ? `/api/trainer/templates/${initialTemplate.id}`
        : "/api/trainer/templates";
      const method = initialTemplate ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: planName,
          goal: goal || null,
          days: buildPayloadDays(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Erro ao salvar modelo.");
        return;
      }
      setFeedback(
        initialTemplate
          ? "Modelo atualizado! Fichas já publicadas permanecem intactas."
          : "Modelo reutilizável salvo com sucesso!",
      );
      await loadMetadata();
    } finally {
      setSaving(false);
    }
  }

  if (needsAuth) {
    return <TrainerAuthPrompt onAuthenticated={loadMetadata} />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      {/* Coluna Principal: Configuração + Divisões + Drag & Drop */}
      <div className="space-y-4">
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Dados da ficha
            </h2>
            {initialPlan && (
              <Badge tone={initialPlan.status === "PUBLISHED" ? "accent" : "warning"}>
                {initialPlan.status === "PUBLISHED"
                  ? `Publicada · v${initialPlan.version}`
                  : "Rascunho"}
              </Badge>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {!isTemplateMode && (
              <div>
                <label
                  htmlFor="wb-student"
                  className="block text-sm font-medium text-[#F5F5F5]"
                >
                  Aluno
                </label>
                <select
                  id="wb-student"
                  value={studentId}
                  disabled={Boolean(initialPlan)}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-[12px] border border-white/10 bg-[#090909] px-3 text-sm text-[#F5F5F5]"
                >
                  {students.length === 0 ? (
                    <option value="">Nenhum aluno vinculado</option>
                  ) : (
                    students.map((s) => (
                      <option key={s.student.id} value={s.student.id}>
                        {s.student.user.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            {!isTemplateMode && (
              <div>
                <label
                  htmlFor="wb-template"
                  className="block text-sm font-medium text-[#F5F5F5]"
                >
                  Carregar de modelo (opcional)
                </label>
                <select
                  id="wb-template"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) applyTemplateSelection(e.target.value);
                  }}
                  className="mt-1.5 min-h-[48px] w-full rounded-[12px] border border-white/10 bg-[#090909] px-3 text-sm text-[#F5F5F5]"
                >
                  <option value="">Selecionar modelo...</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <Input
              label={isTemplateMode ? "Nome do modelo" : "Nome da ficha"}
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              required
            />
            <Input
              label="Objetivo"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Hipertrofia, Força..."
            />
            {!isTemplateMode && (
              <Input
                label="Validade (opcional)"
                type="date"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            )}
          </div>
        </Card>

        {/* Divisões (A, B, C, D ou personalizadas) */}
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {days.map((d, idx) => (
                <button
                  key={d.uid}
                  type="button"
                  onClick={() => setActiveDayIndex(idx)}
                  className={`min-h-[42px] rounded-full px-4 text-xs font-semibold transition-colors ${
                    idx === activeDayIndex
                      ? "bg-[#CDFA48] text-[#090909]"
                      : "border border-white/10 bg-[#242424] text-[#F5F5F5]"
                  }`}
                >
                  {d.label} ({d.exercises.length})
                </button>
              ))}
              <button
                type="button"
                onClick={addDivision}
                className="inline-flex min-h-[42px] items-center gap-1 rounded-full border border-dashed border-white/20 px-3.5 text-xs font-medium text-[#A1A1AA] hover:border-[#CDFA48] hover:text-[#CDFA48]"
              >
                <Plus className="h-3.5 w-3.5" />
                Nova divisão
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={duplicateActiveDivision}
                className="text-xs text-[#CDFA48] hover:underline"
              >
                Duplicar divisão
              </button>
              {days.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeDivision(activeDayIndex)}
                  className="text-xs text-red-400 hover:underline"
                >
                  Remover divisão
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Rótulo da divisão"
              value={activeDay.label}
              onChange={(e) => updateActiveDay({ label: e.target.value })}
            />
            <Input
              label="Foco / Título"
              value={activeDay.name}
              onChange={(e) => updateActiveDay({ name: e.target.value })}
            />
          </div>

          {/* Treinamento Híbrido opcional no dia */}
          <div className="rounded-[14px] border border-white/10 bg-[#141414] p-3 space-y-2">
            <label className="flex items-center justify-between text-xs font-medium text-[#F5F5F5]">
              <span>Treino Híbrido (combinar corrida / caminhada / esteira neste dia)</span>
              <input
                type="checkbox"
                checked={Boolean(activeDay.cardioConfig?.enabled)}
                onChange={(e) =>
                  updateActiveDay({
                    cardioConfig: e.target.checked
                      ? {
                          enabled: true,
                          mode: activeDay.cardioConfig?.mode ?? "RUNNING",
                          targetKm: activeDay.cardioConfig?.targetKm ?? 3,
                          targetDurationMin:
                            activeDay.cardioConfig?.targetDurationMin ?? 20,
                        }
                      : null,
                  })
                }
                className="h-4 w-4 accent-[#CDFA48]"
              />
            </label>
            {activeDay.cardioConfig?.enabled && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                <select
                  value={activeDay.cardioConfig.mode}
                  onChange={(e) =>
                    updateActiveDay({
                      cardioConfig: {
                        ...activeDay.cardioConfig!,
                        mode: e.target.value as "RUNNING" | "WALKING" | "TREADMILL",
                      },
                    })
                  }
                  className="min-h-[38px] rounded-[10px] border border-white/10 bg-[#171717] px-2 text-xs text-white"
                >
                  <option value="RUNNING">Corrida (Rua)</option>
                  <option value="TREADMILL">Esteira</option>
                  <option value="WALKING">Caminhada</option>
                </select>
                <input
                  type="number"
                  step="0.5"
                  placeholder="km"
                  value={activeDay.cardioConfig.targetKm ?? ""}
                  onChange={(e) =>
                    updateActiveDay({
                      cardioConfig: {
                        ...activeDay.cardioConfig!,
                        targetKm: e.target.value ? Number(e.target.value) : null,
                      },
                    })
                  }
                  className="min-h-[38px] rounded-[10px] border border-white/10 bg-[#171717] px-2 text-xs text-white"
                />
                <input
                  type="number"
                  placeholder="min"
                  value={activeDay.cardioConfig.targetDurationMin ?? ""}
                  onChange={(e) =>
                    updateActiveDay({
                      cardioConfig: {
                        ...activeDay.cardioConfig!,
                        targetDurationMin: e.target.value
                          ? Number(e.target.value)
                          : null,
                      },
                    })
                  }
                  className="min-h-[38px] rounded-[10px] border border-white/10 bg-[#171717] px-2 text-xs text-white"
                />
              </div>
            )}
          </div>

          {/* Lista com Drag and Drop */}
          <div className="space-y-3">
            {activeDay.exercises.length === 0 ? (
              <div className="rounded-[14px] border border-dashed border-white/15 bg-[#090909] p-6 text-center text-xs text-[#A1A1AA]">
                Adicione exercícios na biblioteca ao lado para compor {activeDay.label}.
              </div>
            ) : (
              activeDay.exercises.map((item, idx) => (
                <div
                  key={item.uid}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null) moveExercise(dragIndex, idx);
                    setDragIndex(null);
                  }}
                  className={`rounded-[16px] border p-3.5 transition-colors ${
                    dragIndex === idx
                      ? "border-[#CDFA48] bg-[#242424]"
                      : "border-white/[0.08] bg-[#242424]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <GripVertical
                        className="h-4 w-4 cursor-grab text-[#A1A1AA]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#F5F5F5]">
                          {idx + 1}. {item.namePt}
                        </p>
                        <p className="text-[11px] text-[#A1A1AA]">
                          {item.musclePt} · {item.equipmentPt}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewExercise({
                            id: item.exerciseId,
                            namePt: item.namePt,
                            nameEn: "",
                            instructions: item.instructions,
                            primaryMuscle: { namePt: item.musclePt },
                            equipment: { namePt: item.equipmentPt },
                            media: item.media,
                          })
                        }
                        aria-label={`Visualizar ${item.namePt}`}
                        className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#171717] text-[#CDFA48]"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveExercise(idx, idx - 1)}
                        aria-label="Mover para cima"
                        className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#171717] text-[#F5F5F5] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activeDay.exercises.length - 1}
                        onClick={() => moveExercise(idx, idx + 1)}
                        aria-label="Mover para baixo"
                        className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#171717] text-[#F5F5F5] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeExercise(item.uid)}
                        aria-label="Remover exercício"
                        className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#171717] text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <label className="text-[11px] text-[#A1A1AA]">
                      Séries
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={item.sets}
                        onChange={(e) =>
                          updateExercise(item.uid, {
                            sets: Number(e.target.value) || 1,
                          })
                        }
                        className="mt-1 min-h-[40px] w-full rounded-[10px] border border-white/10 bg-[#171717] px-2.5 text-sm text-[#F5F5F5]"
                      />
                    </label>
                    <label className="text-[11px] text-[#A1A1AA]">
                      Reps (fixo/faixa)
                      <input
                        type="text"
                        value={item.repsRange}
                        onChange={(e) =>
                          updateExercise(item.uid, { repsRange: e.target.value })
                        }
                        placeholder="8-12 ou 10"
                        className="mt-1 min-h-[40px] w-full rounded-[10px] border border-white/10 bg-[#171717] px-2.5 text-sm text-[#F5F5F5]"
                      />
                    </label>
                    <label className="text-[11px] text-[#A1A1AA]">
                      Carga (kg opc.)
                      <input
                        type="number"
                        step="0.5"
                        value={item.targetLoadKg}
                        onChange={(e) =>
                          updateExercise(item.uid, {
                            targetLoadKg: e.target.value,
                          })
                        }
                        placeholder="Opcional"
                        className="mt-1 min-h-[40px] w-full rounded-[10px] border border-white/10 bg-[#171717] px-2.5 text-sm text-[#F5F5F5]"
                      />
                    </label>
                    <label className="text-[11px] text-[#A1A1AA]">
                      Descanso (s)
                      <input
                        type="number"
                        step="15"
                        value={item.restSeconds}
                        onChange={(e) =>
                          updateExercise(item.uid, {
                            restSeconds: Number(e.target.value) || 60,
                          })
                        }
                        className="mt-1 min-h-[40px] w-full rounded-[10px] border border-white/10 bg-[#171717] px-2.5 text-sm text-[#F5F5F5]"
                      />
                    </label>
                  </div>

                  <input
                    type="text"
                    value={item.notes}
                    onChange={(e) =>
                      updateExercise(item.uid, { notes: e.target.value })
                    }
                    placeholder="Observações técnicas (cadência, pausa, pegada...)"
                    className="mt-2 min-h-[38px] w-full rounded-[10px] border border-white/[0.06] bg-[#171717] px-3 text-xs text-[#F5F5F5] placeholder:text-[#71717A]"
                  />

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#A1A1AA]">
                    <span>Alternativa autorizada:</span>
                    <select
                      value=""
                      onChange={(e) => {
                        const altId = e.target.value;
                        if (!altId) return;
                        const current = item.alternativeExerciseIds ?? [];
                        if (!current.includes(altId) && current.length < 5) {
                          updateExercise(item.uid, {
                            alternativeExerciseIds: [...current, altId],
                          });
                        }
                      }}
                      className="min-h-[32px] max-w-[220px] rounded-lg border border-white/10 bg-[#171717] px-2 text-[11px] text-[#F5F5F5]"
                    >
                      <option value="">+ Vincular alternativa...</option>
                      {library
                        .filter((l) => l.id !== item.exerciseId)
                        .slice(0, 40)
                        .map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.namePt}
                          </option>
                        ))}
                    </select>
                    {(item.alternativeExerciseIds ?? []).map((altId) => {
                      const altName =
                        library.find((l) => l.id === altId)?.namePt ?? altId.slice(0, 8);
                      return (
                        <button
                          key={altId}
                          type="button"
                          onClick={() =>
                            updateExercise(item.uid, {
                              alternativeExerciseIds: (
                                item.alternativeExerciseIds ?? []
                              ).filter((id) => id !== altId),
                            })
                          }
                          className="rounded-md bg-[#171717] px-2 py-0.5 text-[10px] text-[#CDFA48]"
                        >
                          {altName} ×
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {errorMsg && (
            <p className="rounded-[12px] bg-red-400/10 px-3.5 py-2.5 text-xs text-red-300">
              {errorMsg}
            </p>
          )}
          {feedback && (
            <p className="flex items-center gap-2 rounded-[12px] bg-[#CDFA48]/15 px-3.5 py-2.5 text-xs font-medium text-[#CDFA48]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {feedback}
            </p>
          )}

          {isTemplateMode ? (
            <div className="pt-2">
              <Button
                type="button"
                variant="primary"
                size="lg"
                fullWidth
                loading={saving}
                onClick={saveAsTemplate}
              >
                <Save className="h-4 w-4" />
                Salvar alterações no modelo
              </Button>
            </div>
          ) : (
            <div className="grid gap-2.5 pt-2 sm:grid-cols-3">
              <Button
                type="button"
                variant="secondary"
                loading={saving}
                onClick={() => persistPlan("DRAFT")}
              >
                <Save className="h-4 w-4" />
                Salvar rascunho
              </Button>
              <Button
                type="button"
                variant="outline"
                loading={saving}
                onClick={saveAsTemplate}
              >
                <BookMarked className="h-4 w-4" />
                Salvar modelo
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={saving}
                onClick={() => persistPlan("PUBLISHED")}
              >
                <Send className="h-4 w-4" />
                Publicar ficha
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Coluna Lateral: Busca na Biblioteca + Prévia da Animação/Mídia */}
      <div className="space-y-4">
        {previewExercise && (
          <Card padding="md" className="border-[#CDFA48]/35">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F5F5F5]">
                Prévia: {previewExercise.namePt}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewExercise(null)}
                className="text-xs text-[#A1A1AA] hover:text-[#F5F5F5]"
              >
                Fechar
              </button>
            </div>
            <ExerciseMediaViewer
              exerciseName={previewExercise.namePt}
              muscleGroup={previewExercise.primaryMuscle.namePt}
              equipment={previewExercise.equipment.namePt}
              media={previewExercise.media}
              compact
            />
          </Card>
        )}

        <Card padding="lg">
          <h2 className="text-base font-semibold text-[#F5F5F5]">
            Biblioteca de exercícios
          </h2>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
            <input
              type="search"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Buscar (supino, serrote, squat...)"
              className="min-h-[44px] w-full rounded-[12px] border border-white/10 bg-[#090909] pl-9 pr-3 text-sm text-[#F5F5F5] placeholder:text-[#71717A] focus:border-[#CDFA48] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setMediaOnly((prev) => !prev)}
            className={`mt-2.5 inline-flex min-h-[34px] items-center rounded-full px-3 text-[11px] font-semibold transition-colors ${
              mediaOnly
                ? "bg-[#CDFA48] text-[#090909]"
                : "border border-[#CDFA48]/30 bg-[#090909] text-[#CDFA48]"
            }`}
          >
            Apenas com demonstração 3D
          </button>

          <div className="mt-4 max-h-[560px] space-y-2 overflow-y-auto pr-1">
            {searching ? (
              <p className="text-xs text-[#A1A1AA]">Pesquisando...</p>
            ) : library.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">Nenhum exercício encontrado.</p>
            ) : (
              library.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between gap-2 rounded-[12px] bg-[#242424] px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewExercise(ex)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-medium text-[#F5F5F5]">
                        {ex.namePt}
                      </p>
                      {ex.media.length > 0 && (
                        <span className="shrink-0 rounded-full bg-[#CDFA48]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#CDFA48]">
                          3D
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-[#A1A1AA]">
                      {ex.primaryMuscle.namePt} · {ex.equipment.namePt}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => addExerciseToActiveDay(ex)}
                    aria-label={`Adicionar ${ex.namePt}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#CDFA48] text-[#090909] hover:bg-[#d8ff66]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
