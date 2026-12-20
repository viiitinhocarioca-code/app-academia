"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldCheck, Upload } from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import {
  ExerciseMediaViewer,
  type DistributableMediaItem,
} from "@/components/workout/ExerciseMediaViewer";

interface ExerciseDetailData {
  id: string;
  trainerId: string | null;
  externalId: string | null;
  externalSource: string | null;
  externalLicense: string | null;
  namePt: string;
  nameEn: string;
  aliases: string[];
  bodyPart: string | null;
  targetMuscle: string | null;
  secondaryMuscles: string[];
  description: string | null;
  instructions: string | null;
  instructionsEn: string | null;
  instructionStepsPt: string[];
  instructionStepsEn: string[];
  tips: string | null;
  translationReviewed: boolean;
  primaryMuscle: { namePt: string };
  equipment: { namePt: string };
  distributableMedia: DistributableMediaItem[];
  mediaComplianceNotes: Array<{
    id: string;
    sourceName: string | null;
    sourceLicense: string | null;
    attribution: string | null;
  }>;
}

export default function ExerciseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [exercise, setExercise] = useState<ExerciseDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [revNamePt, setRevNamePt] = useState("");
  const [revSteps, setRevSteps] = useState("");
  const [revAliases, setRevAliases] = useState("");
  const [revMsg, setRevMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    const res = await fetch(`/api/exercises/${id}`, { cache: "no-store" });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? "Exercício não encontrado.");
      setLoading(false);
      return;
    }
    const data = await res.json();
    const ex = data.exercise as ExerciseDetailData;
    setExercise(ex);
    setRevNamePt(ex.namePt);
    setRevSteps(
      ex.instructionStepsPt.length > 0
        ? ex.instructionStepsPt.join("\n")
        : ex.instructions ?? "",
    );
    setRevAliases(ex.aliases.join(", "));
    setLoading(false);
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/exercises/${id}`, { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          setError(d.error ?? "Exercício não encontrado.");
          return;
        }
        const data = await res.json();
        const ex = data.exercise as ExerciseDetailData;
        if (!cancelled) {
          setExercise(ex);
          setRevNamePt(ex.namePt);
          setRevSteps(
            ex.instructionStepsPt.length > 0
              ? ex.instructionStepsPt.join("\n")
              : ex.instructions ?? "",
          );
          setRevAliases(ex.aliases.join(", "));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleUploadMedia(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) return;
    setUploading(true);
    setUploadMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", uploadFile);
      fd.append("sourceLicense","Declaro ter direitos de uso e compartilhamento com meus alunos.");
      const res = await fetch(`/api/exercises/${id}/media`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadMsg(data.error ?? "Falha ao enviar mídia.");
        return;
      }
      setUploadFile(null);
      setUploadMsg("Mídia autorizada anexada com sucesso.");
      await loadDetail();
    } finally {
      setUploading(false);
    }
  }

  async function handleAdminReview(e: React.FormEvent) {
    e.preventDefault();
    setRevMsg(null);
    const res = await fetch(`/api/admin/exercises/${id}/translation`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        namePt: revNamePt,
        instructionStepsPt: revSteps
          .split(/\r?\n+/)
          .map((s) => s.trim())
          .filter(Boolean),
        aliases: revAliases
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setRevMsg(data.error ?? "Apenas administradores podem revisar traduções globais.");
      return;
    }
    setRevMsg("Tradução marcada como revisada pelo administrador.");
    await loadDetail();
  }

  return (
    <TrainerShell
      title={exercise ? exercise.namePt : "Detalhes do Exercício"}
      subtitle={exercise ? exercise.nameEn : "Instruções, musculatura e mídias"}
    >
      <div className="mb-4">
        <Link
          href="/personal/exercicios"
          className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para biblioteca
        </Link>
      </div>

      {error && <Card className="text-sm text-red-400">{error}</Card>}
      {loading && !exercise && !error && <Card className="h-64 animate-pulse" />}

      {exercise && (
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-4">
            <ExerciseMediaViewer
              exerciseName={exercise.namePt}
              muscleGroup={exercise.primaryMuscle.namePt}
              equipment={exercise.equipment.namePt}
              media={exercise.distributableMedia}
            />

            <Card padding="md" className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Badge tone="accent">{exercise.primaryMuscle.namePt}</Badge>
                <Badge tone="neutral">{exercise.equipment.namePt}</Badge>
                {exercise.translationReviewed && (
                  <Badge tone="success">
                    <CheckCircle2 className="h-3 w-3" /> Tradução revisada
                  </Badge>
                )}
              </div>

              {exercise.secondaryMuscles.length > 0 && (
                <p className="text-xs text-[#A1A1AA]">
                  <span className="text-[#F5F5F5]">Sinergistas:</span>{" "}
                  {exercise.secondaryMuscles.join(", ")}
                </p>
              )}

              {exercise.aliases.length > 0 && (
                <p className="text-xs text-[#A1A1AA]">
                  <span className="text-[#F5F5F5]">Termos de busca:</span>{" "}
                  {exercise.aliases.join(" · ")}
                </p>
              )}

              {exercise.externalSource && (
                <div className="rounded-[12px] bg-[#242424] p-3 text-xs text-[#A1A1AA]">
                  <p className="flex items-center gap-1.5 font-medium text-[#F5F5F5]">
                    <ShieldCheck className="h-4 w-4 text-[#CDFA48]" />
                    Origem: {exercise.externalSource} (#{exercise.externalId})
                  </p>
                  <p className="mt-1">{exercise.externalLicense}</p>
                  {exercise.mediaComplianceNotes.map((note) => (
                    <p key={note.id} className="mt-1 text-[11px] text-amber-300">
                      Restrição de mídia registrada: {note.sourceLicense}
                    </p>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="space-y-4">
            <Card padding="lg">
              <h2 className="text-base font-semibold text-[#F5F5F5]">
                Instruções de execução (PT-BR)
              </h2>
              {exercise.instructionStepsPt.length > 0 ? (
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[#F5F5F5]">
                  {exercise.instructionStepsPt.map((step, i) => (
                    <li key={i} className="leading-relaxed text-[#A1A1AA]">
                      <span className="text-[#F5F5F5]">{step}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-[#A1A1AA]">
                  {exercise.instructions || "Sem instruções cadastradas."}
                </p>
              )}

              {exercise.instructionsEn && (
                <details className="mt-4 rounded-[12px] bg-[#242424] p-3 text-xs text-[#A1A1AA]">
                  <summary className="cursor-pointer font-medium text-[#F5F5F5]">
                    Ver texto original em inglês
                  </summary>
                  <p className="mt-2 leading-relaxed">{exercise.instructionsEn}</p>
                </details>
              )}
            </Card>

            {/* Upload de mídia autorizada */}
            <Card padding="lg">
              <h2 className="text-base font-semibold text-[#F5F5F5]">
                Gerenciar mídia autorizada (GIF, WebP, MP4)
              </h2>
              <form onSubmit={handleUploadMedia} className="mt-3 space-y-3">
                <input
                  type="file"
                  accept="image/gif,image/webp,video/mp4,image/png,image/jpeg"
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-[#A1A1AA] file:mr-3 file:rounded-[10px] file:border-0 file:bg-[#242424] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#F5F5F5]"
                />
                <label className="block text-sm"><input type="checkbox" required/> Confirmo os direitos de uso e compartilhamento desta mídia com meus alunos.</label>
                <Button type="submit" loading={uploading} disabled={!uploadFile}>
                  <Upload className="h-4 w-4" />
                  Enviar mídia autorizada
                </Button>
                {uploadMsg && (
                  <p className="text-xs text-[#CDFA48]">{uploadMsg}</p>
                )}
              </form>
            </Card>

            {/* Revisão de tradução (Admin) */}
            <Card padding="lg">
              <h2 className="text-base font-semibold text-[#F5F5F5]">
                Revisão e correção de tradução (Administrador)
              </h2>
              <form onSubmit={handleAdminReview} className="mt-3 space-y-3">
                <Input
                  label="Nome em português"
                  value={revNamePt}
                  onChange={(e) => setRevNamePt(e.target.value)}
                />
                <Input
                  label="Apelidos populares (separados por vírgula)"
                  value={revAliases}
                  onChange={(e) => setRevAliases(e.target.value)}
                />
                <div>
                  <label
                    htmlFor="rev-steps"
                    className="block text-sm font-medium text-[#F5F5F5]"
                  >
                    Passos em português (1 por linha)
                  </label>
                  <textarea
                    id="rev-steps"
                    rows={4}
                    value={revSteps}
                    onChange={(e) => setRevSteps(e.target.value)}
                    className="mt-1.5 w-full rounded-[12px] border border-white/10 bg-[#090909] p-3 text-sm text-[#F5F5F5]"
                  />
                </div>
                <Button type="submit" variant="secondary">
                  Aprovar tradução (Admin)
                </Button>
                {revMsg && <p className="text-xs text-[#CDFA48]">{revMsg}</p>}
              </form>
            </Card>
          </div>
        </div>
      )}
    </TrainerShell>
  );
}
