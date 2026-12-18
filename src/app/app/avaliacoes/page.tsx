"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ClipboardList, Ruler } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import {
  BodyEvolutionPanel,
  type BodyEvolutionPoint,
} from "@/components/student/BodyEvolutionPanel";
import { Badge, Card } from "@/components/ui/primitives";
import type {
  AnamnesisDTO,
  PhysicalAssessmentDTO,
  ProgressPhotoDTO,
} from "@/modules/assessments/contracts";

interface StudentAssessmentsPayload {
  anamnesis: AnamnesisDTO | null;
  assessments: PhysicalAssessmentDTO[];
  bodyEvolution: {
    totalPublishedAssessments: number;
    points: BodyEvolutionPoint[];
  };
  photos: ProgressPhotoDTO[];
}

export default function StudentAssessmentsPage() {
  const [data, setData] = useState<StudentAssessmentsPayload | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/student/assessments", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as StudentAssessmentsPayload;
      setNeedsAuth(false);
      setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadData]);

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/app/perfil"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#171717] text-[#F5F5F5]"
              aria-label="Voltar ao perfil"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-semibold text-[#F5F5F5]">
                Avaliações & Medidas
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                Avaliações físicas publicadas, anamnese e fotos privadas
              </p>
            </div>
          </div>

          <Link
            href="/app/evolucao"
            className="text-xs font-semibold text-[#CDFA48]"
          >
            Evolução →
          </Link>
        </div>
      }
    >
      <div className="space-y-4 py-2">
        {needsAuth ? (
          <StudentAuthPrompt onAuthenticated={loadData} />
        ) : loading ? (
          <Card className="py-12 text-center text-sm text-[#A1A1AA]">
            Carregando avaliações físicas...
          </Card>
        ) : data ? (
          <>
            {data.anamnesis && (
              <Card className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                    <ClipboardList className="h-4 w-4 text-[#CDFA48]" />
                    Resumo da Anamnese
                  </h2>
                  <span className="text-[11px] text-[#A1A1AA]">
                    {new Date(data.anamnesis.updatedAt).toLocaleDateString("pt-BR")}
                  </span>
                </div>
                <div className="space-y-1 text-xs text-[#A1A1AA]">
                  {data.anamnesis.primaryGoals && (
                    <p>
                      <strong className="text-white">Objetivos:</strong>{" "}
                      {data.anamnesis.primaryGoals}
                    </p>
                  )}
                  {data.anamnesis.reportedLimitations && (
                    <p>
                      <strong className="text-white">Limitações relatadas:</strong>{" "}
                      {data.anamnesis.reportedLimitations}
                    </p>
                  )}
                  {data.anamnesis.injuryHistory && (
                    <p>
                      <strong className="text-white">Lesões informadas:</strong>{" "}
                      {data.anamnesis.injuryHistory}
                    </p>
                  )}
                </div>
              </Card>
            )}

            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                  <Ruler className="h-4 w-4 text-[#CDFA48]" />
                  Avaliações Publicadas
                </h2>
                <Badge tone="neutral">{data.assessments.length}</Badge>
              </div>
              {data.assessments.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#A1A1AA]">
                  Nenhuma avaliação publicada pelo seu personal ainda.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.assessments.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-white/8 bg-[#202020] p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#F5F5F5]">
                          {item.assessmentDate} • Versão {item.version}
                        </span>
                        <Badge tone="accent">{item.composition.source}</Badge>
                      </div>
                      <p className="text-[#D4D4D8]">
                        {item.weightKg ? `Peso: ${item.weightKg} kg` : ""}
                        {item.heightCm ? ` · Altura: ${item.heightCm} cm` : ""}
                        {item.bmi ? ` · IMC: ${item.bmi}` : ""}
                        {item.composition.bodyFatPercent
                          ? ` · %G: ${item.composition.bodyFatPercent}%`
                          : ""}
                        {item.composition.leanMassKg
                          ? ` · Massa Livre: ${item.composition.leanMassKg} kg`
                          : ""}
                      </p>
                      {item.notes && (
                        <p className="text-[#A1A1AA]">{item.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <BodyEvolutionPanel
              assessments={data.assessments}
              points={data.bodyEvolution.points}
              photos={data.photos}
              onReload={loadData}
            />
          </>
        ) : null}
      </div>
    </StudentShell>
  );
}
