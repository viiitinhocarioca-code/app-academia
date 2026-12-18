"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ClipboardList,
  Edit3,
  FileCheck2,
  Image as ImageIcon,
  Plus,
  Ruler,
  Save,
  Send,
} from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import type {
  AnamnesisDTO,
  BodyMeasurementsDTO,
  MeasurementSourceType,
  PhysicalAssessmentDTO,
  ProgressPhotoDTO,
} from "@/modules/assessments/contracts";
import { computeBmi } from "@/modules/assessments/contracts";

const MEASUREMENT_FIELDS: Array<{
  key: keyof BodyMeasurementsDTO;
  label: string;
}> = [
  { key: "neckCm", label: "Pescoço (cm)" },
  { key: "shouldersCm", label: "Ombros (cm)" },
  { key: "chestCm", label: "Peitoral (cm)" },
  { key: "waistCm", label: "Cintura (cm)" },
  { key: "abdomenCm", label: "Abdômen (cm)" },
  { key: "hipCm", label: "Quadril (cm)" },
  { key: "rightArmCm", label: "Braço D (cm)" },
  { key: "leftArmCm", label: "Braço E (cm)" },
  { key: "rightForearmCm", label: "Antebraço D (cm)" },
  { key: "leftForearmCm", label: "Antebraço E (cm)" },
  { key: "rightThighCm", label: "Coxa D (cm)" },
  { key: "leftThighCm", label: "Coxa E (cm)" },
  { key: "rightCalfCm", label: "Panturrilha D (cm)" },
  { key: "leftCalfCm", label: "Panturrilha E (cm)" },
];

export function StudentAssessmentManager({ studentId }: { studentId: string }) {
  const [tab, setTab] = useState<"assessments" | "anamnesis" | "photos">(
    "assessments",
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [anamnesis, setAnamnesis] = useState<AnamnesisDTO | null>(null);
  const [assessments, setAssessments] = useState<PhysicalAssessmentDTO[]>([]);
  const [photos, setPhotos] = useState<ProgressPhotoDTO[]>([]);

  // Anamnese fields
  const [sportExperience, setSportExperience] = useState("");
  const [weeklyFreq, setWeeklyFreq] = useState("");
  const [primaryGoals, setPrimaryGoals] = useState("");
  const [reportedLimitations, setReportedLimitations] = useState("");
  const [injuryHistory, setInjuryHistory] = useState("");
  const [surgeriesHistory, setSurgeriesHistory] = useState("");
  const [healthConditions, setHealthConditions] = useState("");
  const [voluntaryMedications, setVoluntaryMedications] = useState("");
  const [preferences, setPreferences] = useState("");
  const [anamnesisNotes, setAnamnesisNotes] = useState("");

  // Avaliação Física Form
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | null>(
    null,
  );
  const [showForm, setShowForm] = useState(false);
  const [assessmentDate, setAssessmentDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [nextAssessmentDate, setNextAssessmentDate] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [goal, setGoal] = useState("");
  const [methodology, setMethodology] = useState("Fita métrica + Pollock 3/7");
  const [notes, setNotes] = useState("");
  const [measurements, setMeasurements] = useState<Record<string, string>>({});
  const [bodyFatPercent, setBodyFatPercent] = useState("");
  const [muscleMassKg, setMuscleMassKg] = useState("");
  const [bodyWaterPercent, setBodyWaterPercent] = useState("");
  const [compSource, setCompSource] =
    useState<MeasurementSourceType>("MEASURED");
  const [formulaUsed, setFormulaUsed] = useState("");
  const [bioBmr, setBioBmr] = useState("");
  const [bioVisceral, setBioVisceral] = useState("");
  const [tricepsMm, setTricepsMm] = useState("");
  const [subscapularMm, setSubscapularMm] = useState("");
  const [abdominalMm, setAbdominalMm] = useState("");
  const [thighMm, setThighMm] = useState("");

  const syncAnamnesisForm = useCallback((a: AnamnesisDTO | null) => {
    setSportExperience(a?.sportExperience ?? "");
    setWeeklyFreq(
      a?.weeklyTrainingFreq !== null && a?.weeklyTrainingFreq !== undefined
        ? String(a.weeklyTrainingFreq)
        : "",
    );
    setPrimaryGoals(a?.primaryGoals ?? "");
    setReportedLimitations(a?.reportedLimitations ?? "");
    setInjuryHistory(a?.injuryHistory ?? "");
    setSurgeriesHistory(a?.surgeriesHistory ?? "");
    setHealthConditions(a?.healthConditions ?? "");
    setVoluntaryMedications(a?.voluntaryMedications ?? "");
    setPreferences(a?.preferences ?? "");
    setAnamnesisNotes(a?.notes ?? "");
  }, []);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch(`/api/trainer/students/${studentId}/assessments`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        anamnesis: AnamnesisDTO | null;
        assessments: PhysicalAssessmentDTO[];
        photos: ProgressPhotoDTO[];
      };
      setAnamnesis(json.anamnesis);
      syncAnamnesisForm(json.anamnesis);
      setAssessments(json.assessments ?? []);
      setPhotos(json.photos ?? []);
    } finally {
      setLoading(false);
    }
  }, [studentId, syncAnamnesisForm]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadData]);

  function openNewAssessmentForm() {
    setEditingAssessmentId(null);
    setAssessmentDate(new Date().toISOString().slice(0, 10));
    setNextAssessmentDate("");
    setWeightKg("");
    setHeightCm("");
    setGoal("");
    setMethodology("Antropometria + Bioimpedância");
    setNotes("");
    setMeasurements({});
    setBodyFatPercent("");
    setMuscleMassKg("");
    setBodyWaterPercent("");
    setCompSource("MEASURED");
    setFormulaUsed("");
    setBioBmr("");
    setBioVisceral("");
    setTricepsMm("");
    setSubscapularMm("");
    setAbdominalMm("");
    setThighMm("");
    setShowForm(true);
  }

  function openEditAssessmentForm(item: PhysicalAssessmentDTO) {
    setEditingAssessmentId(item.id);
    setAssessmentDate(item.assessmentDate);
    setNextAssessmentDate(item.nextAssessmentDate ?? "");
    setWeightKg(item.weightKg !== null ? String(item.weightKg) : "");
    setHeightCm(item.heightCm !== null ? String(item.heightCm) : "");
    setGoal(item.goal ?? "");
    setMethodology(item.methodology ?? "");
    setNotes(item.notes ?? "");

    const mMap: Record<string, string> = {};
    for (const field of MEASUREMENT_FIELDS) {
      const val = item.measurements[field.key];
      if (val !== null && val !== undefined) {
        mMap[field.key] = String(val);
      }
    }
    setMeasurements(mMap);
    setBodyFatPercent(
      item.composition.bodyFatPercent !== null &&
        item.composition.bodyFatPercent !== undefined
        ? String(item.composition.bodyFatPercent)
        : "",
    );
    setMuscleMassKg(
      item.composition.muscleMassKg !== null &&
        item.composition.muscleMassKg !== undefined
        ? String(item.composition.muscleMassKg)
        : "",
    );
    setBodyWaterPercent(
      item.composition.bodyWaterPercent !== null &&
        item.composition.bodyWaterPercent !== undefined
        ? String(item.composition.bodyWaterPercent)
        : "",
    );
    setCompSource(item.composition.source ?? "MEASURED");
    setFormulaUsed(item.composition.formulaUsed ?? "");
    setBioBmr(
      item.composition.bioimpedanceJson?.basalMetabolicRateKcal
        ? String(item.composition.bioimpedanceJson.basalMetabolicRateKcal)
        : "",
    );
    setBioVisceral(
      item.composition.bioimpedanceJson?.visceralFatLevel
        ? String(item.composition.bioimpedanceJson.visceralFatLevel)
        : "",
    );
    setTricepsMm(
      item.composition.skinfoldsMmJson?.triceps
        ? String(item.composition.skinfoldsMmJson.triceps)
        : "",
    );
    setSubscapularMm(
      item.composition.skinfoldsMmJson?.subscapular
        ? String(item.composition.skinfoldsMmJson.subscapular)
        : "",
    );
    setAbdominalMm(
      item.composition.skinfoldsMmJson?.abdominal
        ? String(item.composition.skinfoldsMmJson.abdominal)
        : "",
    );
    setThighMm(
      item.composition.skinfoldsMmJson?.thigh
        ? String(item.composition.skinfoldsMmJson.thigh)
        : "",
    );
    setShowForm(true);
  }

  async function handleSaveAnamnesis(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/trainer/students/${studentId}/assessments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "ANAMNESIS",
          sportExperience: sportExperience || null,
          weeklyTrainingFreq: weeklyFreq.trim() ? Number(weeklyFreq) : null,
          primaryGoals: primaryGoals || null,
          reportedLimitations: reportedLimitations || null,
          injuryHistory: injuryHistory || null,
          surgeriesHistory: surgeriesHistory || null,
          healthConditions: healthConditions || null,
          voluntaryMedications: voluntaryMedications || null,
          preferences: preferences || null,
          notes: anamnesisNotes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao salvar anamnese.");
        return;
      }
      setAnamnesis(data.anamnesis);
      setFeedback("Anamnese salva no prontuário do aluno.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAssessment(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);

    const parsedMeasurements: Record<string, number | null> = {};
    for (const field of MEASUREMENT_FIELDS) {
      const raw = measurements[field.key];
      parsedMeasurements[field.key] =
        raw && raw.trim() ? Number(raw.replace(",", ".")) : null;
    }

    const toOptNum = (v: string) =>
      v && v.trim() ? Number(v.replace(",", ".")) : null;

    const payload = {
      kind: "ASSESSMENT",
      assessmentDate,
      nextAssessmentDate: nextAssessmentDate.trim() || null,
      status: "DRAFT",
      weightKg: toOptNum(weightKg),
      heightCm: toOptNum(heightCm),
      goal: goal.trim() || null,
      methodology: methodology.trim() || null,
      notes: notes.trim() || null,
      measurementUnit: "cm",
      measurements: parsedMeasurements,
      composition: {
        bodyFatPercent: toOptNum(bodyFatPercent),
        muscleMassKg: toOptNum(muscleMassKg),
        bodyWaterPercent: toOptNum(bodyWaterPercent),
        source: compSource,
        formulaUsed: formulaUsed.trim() || null,
        bioimpedanceJson:
          bioBmr || bioVisceral
            ? {
                basalMetabolicRateKcal: toOptNum(bioBmr),
                visceralFatLevel: toOptNum(bioVisceral),
              }
            : null,
        skinfoldsMmJson:
          tricepsMm || subscapularMm || abdominalMm || thighMm
            ? {
                triceps: toOptNum(tricepsMm),
                subscapular: toOptNum(subscapularMm),
                abdominal: toOptNum(abdominalMm),
                thigh: toOptNum(thighMm),
              }
            : null,
      },
    };

    try {
      const url = editingAssessmentId
        ? `/api/trainer/students/${studentId}/assessments/${editingAssessmentId}`
        : `/api/trainer/students/${studentId}/assessments`;
      const method = editingAssessmentId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Erro ao salvar avaliação física.");
        return;
      }
      setShowForm(false);
      await loadData();
      setFeedback(
        editingAssessmentId
          ? "Avaliação atualizada preservando histórico de versões."
          : "Rascunho de avaliação salvo.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handlePublishAssessment(id: string) {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/trainer/students/${studentId}/assessments/${id}`,
        { method: "POST" },
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Erro ao publicar avaliação.");
        return;
      }
      await loadData();
      setFeedback("Avaliação física publicada e notificada ao aluno!");
    } finally {
      setSaving(false);
    }
  }

  const liveBmi = computeBmi(
    weightKg ? Number(weightKg.replace(",", ".")) : null,
    heightCm ? Number(heightCm.replace(",", ".")) : null,
  );

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
            <Ruler className="h-4 w-4 text-[#CDFA48]" />
            Avaliação Física, Anamnese & Fotos Privadas
          </h2>
          <p className="text-xs text-[#A1A1AA]">
            Registro longitudinal sem diagnósticos clínicos automáticos
          </p>
        </div>

        <div className="flex gap-1.5">
          {(
            [
              { id: "assessments", label: "Avaliações" },
              { id: "anamnesis", label: "Anamnese" },
              { id: "photos", label: `Fotos (${photos.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold ${
                tab === item.id
                  ? "bg-[#CDFA48] text-[#090909]"
                  : "bg-[#242424] text-[#A1A1AA] hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-3 py-2 text-xs text-[#e8ff9c]">
          {feedback}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-[#A1A1AA]">Carregando prontuário físico...</p>
      ) : tab === "assessments" ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button type="button" onClick={openNewAssessmentForm}>
              <Plus className="h-4 w-4" />
              Nova avaliação física
            </Button>
          </div>

          {showForm && (
            <form
              onSubmit={handleSaveAssessment}
              className="space-y-4 rounded-2xl border border-[#CDFA48]/30 bg-[#141414] p-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#F5F5F5]">
                  {editingAssessmentId
                    ? "Editar avaliação física"
                    : "Nova avaliação física"}
                </h3>
                {liveBmi !== null && (
                  <Badge tone="accent">IMC calculado: {liveBmi} kg/m²</Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Input
                  label="Data"
                  type="date"
                  value={assessmentDate}
                  onChange={(e) => setAssessmentDate(e.target.value)}
                  required
                />
                <Input
                  label="Próxima avaliação"
                  type="date"
                  value={nextAssessmentDate}
                  onChange={(e) => setNextAssessmentDate(e.target.value)}
                />
                <Input
                  label="Peso (kg)"
                  type="number"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                />
                <Input
                  label="Altura (cm)"
                  type="number"
                  step="0.5"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Objetivo"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="Ex: Recomp. corporal"
                />
                <Input
                  label="Metodologia / Protocolo"
                  value={methodology}
                  onChange={(e) => setMethodology(e.target.value)}
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Medidas Corporais (cm)
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
                  {MEASUREMENT_FIELDS.map((field) => (
                    <Input
                      key={field.key}
                      label={field.label}
                      type="number"
                      step="0.1"
                      value={measurements[field.key] ?? ""}
                      onChange={(e) =>
                        setMeasurements((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-3 border-t border-white/10 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Composição Corporal & Dobras Cutâneas (mm)
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Input
                    label="% Gordura"
                    type="number"
                    step="0.1"
                    value={bodyFatPercent}
                    onChange={(e) => setBodyFatPercent(e.target.value)}
                  />
                  <Input
                    label="Massa muscular (kg)"
                    type="number"
                    step="0.1"
                    value={muscleMassKg}
                    onChange={(e) => setMuscleMassKg(e.target.value)}
                  />
                  <Input
                    label="Água corporal (%)"
                    type="number"
                    step="0.1"
                    value={bodyWaterPercent}
                    onChange={(e) => setBodyWaterPercent(e.target.value)}
                  />
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-[#F5F5F5]">
                      Origem do dado
                    </label>
                    <select
                      value={compSource}
                      onChange={(e) =>
                        setCompSource(e.target.value as MeasurementSourceType)
                      }
                      className="min-h-[48px] w-full rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
                    >
                      <option value="MEASURED">Medido presencialmente</option>
                      <option value="ESTIMATED">Estimado por equação</option>
                      <option value="SELF_REPORTED">Informado pelo aluno</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <Input
                    label="Dobra tríceps (mm)"
                    type="number"
                    step="0.1"
                    value={tricepsMm}
                    onChange={(e) => setTricepsMm(e.target.value)}
                  />
                  <Input
                    label="Subescapular (mm)"
                    type="number"
                    step="0.1"
                    value={subscapularMm}
                    onChange={(e) => setSubscapularMm(e.target.value)}
                  />
                  <Input
                    label="Abdominal (mm)"
                    type="number"
                    step="0.1"
                    value={abdominalMm}
                    onChange={(e) => setAbdominalMm(e.target.value)}
                  />
                  <Input
                    label="Coxa (mm)"
                    type="number"
                    step="0.1"
                    value={thighMm}
                    onChange={(e) => setThighMm(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input
                    label="Fórmula utilizada (opcional)"
                    value={formulaUsed}
                    onChange={(e) => setFormulaUsed(e.target.value)}
                    placeholder="Ex: Jackson & Pollock 3 dobras"
                  />
                  <Input
                    label="Bioimpedância TMB (kcal)"
                    type="number"
                    value={bioBmr}
                    onChange={(e) => setBioBmr(e.target.value)}
                  />
                  <Input
                    label="Gordura visceral (nível)"
                    type="number"
                    value={bioVisceral}
                    onChange={(e) => setBioVisceral(e.target.value)}
                  />
                </div>
              </div>

              <Input
                label="Observações gerais"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowForm(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" loading={saving}>
                  <Save className="h-4 w-4" />
                  Salvar avaliação
                </Button>
              </div>
            </form>
          )}

          {assessments.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#A1A1AA]">
              Nenhuma avaliação física cadastrada para este aluno ainda.
            </p>
          ) : (
            <div className="space-y-2.5">
              {assessments.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/8 bg-[#202020] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#F5F5F5]">
                          Avaliação {item.assessmentDate} (v{item.version})
                        </span>
                        <Badge
                          tone={
                            item.status === "PUBLISHED" ? "success" : "warning"
                          }
                        >
                          {item.status === "PUBLISHED" ? "Publicada" : "Rascunho"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#A1A1AA]">
                        {item.weightKg ? `Peso: ${item.weightKg} kg · ` : ""}
                        {item.bmi ? `IMC: ${item.bmi} · ` : ""}
                        {item.composition.bodyFatPercent
                          ? `%G: ${item.composition.bodyFatPercent}% (${item.composition.source})`
                          : ""}
                        {item.revisionHistory.length > 0
                          ? ` · ${item.revisionHistory.length} revisão(ões) preservada(s)`
                          : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => openEditAssessmentForm(item)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Editar
                      </Button>
                      {item.status !== "PUBLISHED" && (
                        <Button
                          type="button"
                          loading={saving}
                          onClick={() => void handlePublishAssessment(item.id)}
                        >
                          <Send className="h-3.5 w-3.5" />
                          Publicar
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === "anamnesis" ? (
        <form onSubmit={handleSaveAnamnesis} className="space-y-3">
          <div className="rounded-xl bg-[#141414] px-3 py-2 text-xs text-[#A1A1AA]">
            <ClipboardList className="mr-1.5 inline h-3.5 w-3.5 text-[#CDFA48]" />
            Registros informados pelo aluno/profissional para orientação do treinamento — sem diagnósticos ou prescrições clínicas automáticas.
            {anamnesis ? ` Atualizada em ${new Date(anamnesis.updatedAt).toLocaleDateString("pt-BR")}.` : ""}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Experiência esportiva"
              value={sportExperience}
              onChange={(e) => setSportExperience(e.target.value)}
            />
            <Input
              label="Frequência semanal pretendida"
              type="number"
              min={0}
              max={21}
              value={weeklyFreq}
              onChange={(e) => setWeeklyFreq(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Objetivos principais"
              value={primaryGoals}
              onChange={(e) => setPrimaryGoals(e.target.value)}
            />
            <Input
              label="Limitações relatadas"
              value={reportedLimitations}
              onChange={(e) => setReportedLimitations(e.target.value)}
            />
            <Input
              label="Histórico de lesões"
              value={injuryHistory}
              onChange={(e) => setInjuryHistory(e.target.value)}
            />
            <Input
              label="Cirurgias informadas"
              value={surgeriesHistory}
              onChange={(e) => setSurgeriesHistory(e.target.value)}
            />
            <Input
              label="Condições de saúde informadas"
              value={healthConditions}
              onChange={(e) => setHealthConditions(e.target.value)}
            />
            <Input
              label="Medicamentos informados voluntariamente"
              value={voluntaryMedications}
              onChange={(e) => setVoluntaryMedications(e.target.value)}
            />
            <Input
              label="Preferências de treino"
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
            />
            <Input
              label="Observações adicionais"
              value={anamnesisNotes}
              onChange={(e) => setAnamnesisNotes(e.target.value)}
            />
          </div>

          <Button type="submit" loading={saving}>
            <FileCheck2 className="h-4 w-4" />
            Salvar anamnese
          </Button>
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-[#A1A1AA]">
            Exibindo apenas fotografias explicitamente compartilhadas pelo aluno (`shareWithTrainer: true`), protegidas por link temporário autenticado.
          </p>
          {photos.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center text-xs text-[#A1A1AA]">
              <ImageIcon className="mb-2 h-6 w-6" />
              Nenhuma fotografia compartilhada por este aluno.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  className="overflow-hidden rounded-xl border border-white/10 bg-[#181818]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.signedUrl}
                    alt={`Foto ${photo.pose} em ${photo.takenDate}`}
                    className="h-44 w-full object-cover"
                  />
                  <div className="p-2 text-xs">
                    <p className="font-semibold text-[#F5F5F5]">
                      {photo.pose} • {photo.takenDate}
                    </p>
                    {photo.notes && (
                      <p className="mt-0.5 truncate text-[#A1A1AA]">{photo.notes}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
