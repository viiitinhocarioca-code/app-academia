"use client";

import React, { useState } from "react";
import {
  Camera,
  Eye,
  EyeOff,
  Maximize2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import type {
  PhysicalAssessmentDTO,
  ProgressPhotoDTO,
  ProgressPhotoPoseType,
} from "@/modules/assessments/contracts";

export interface BodyEvolutionPoint {
  assessmentId: string;
  date: string;
  weightKg: number | null;
  bmi: number | null;
  bodyFatPercent: number | null;
  fatMassKg: number | null;
  leanMassKg: number | null;
  muscleMassKg: number | null;
  waistCm: number | null;
  abdomenCm: number | null;
  chestCm: number | null;
  rightArmCm: number | null;
  leftArmCm: number | null;
  rightThighCm: number | null;
  leftThighCm: number | null;
  source: string;
}

function MetricSpark({
  title,
  unit,
  series,
  color = "#CDFA48",
}: {
  title: string;
  unit: string;
  series: Array<{ date: string; value: number | null }>;
  color?: string;
}) {
  const valid = series.filter(
    (item): item is { date: string; value: number } =>
      item.value !== null && Number.isFinite(item.value),
  );
  if (valid.length < 2) {
    return (
      <div className="rounded-[14px] bg-[#202020] p-3 text-xs text-[#A1A1AA]">
        <p className="font-semibold text-[#F5F5F5]">{title}</p>
        <p className="mt-1">
          Aguardando pelo menos 2 avaliações publicadas com este dado para traçar série temporal.
        </p>
      </div>
    );
  }

  const values = valid.map((v) => v.value);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = Math.max(0.5, max - min);
  const width = 300;
  const height = 96;
  const padX = 20;
  const padY = 16;

  const coords = valid.map((p, idx) => {
    const x = padX + (idx / (valid.length - 1)) * (width - padX * 2);
    const norm = max === min ? 0.5 : (p.value - min) / span;
    const y = height - padY - norm * (height - padY * 2);
    return { ...p, x, y };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(" ");

  return (
    <div className="rounded-[14px] bg-[#202020] p-3.5 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#A1A1AA]">{title}</span>
        <span className="font-semibold tabular-nums text-[#F5F5F5]">
          Último: {valid[valid.length - 1].value} {unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-24 w-full overflow-visible">
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {coords.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x} cy={c.y} r="4" fill={color} />
            <text
              x={c.x}
              y={c.y - 8}
              textAnchor="middle"
              fill="#F5F5F5"
              fontSize="9.5"
              fontWeight="600"
            >
              {c.value}
            </text>
          </g>
        ))}
      </svg>
      <div className="flex justify-between text-[10px] text-[#A1A1AA]">
        <span>{valid[0].date}</span>
        <span>{valid[valid.length - 1].date}</span>
      </div>
    </div>
  );
}

export function BodyEvolutionPanel({
  assessments,
  points,
  photos,
  onReload,
}: {
  assessments: PhysicalAssessmentDTO[];
  points: BodyEvolutionPoint[];
  photos: ProgressPhotoDTO[];
  onReload: () => Promise<void>;
}) {
  const [pose, setPose] = useState<ProgressPhotoPoseType>("FRONT");
  const [takenDate, setTakenDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [shareWithTrainer, setShareWithTrainer] = useState(true);
  const [notes, setNotes] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [comparePhotoAId, setComparePhotoAId] = useState<string>("");
  const [comparePhotoBId, setComparePhotoBId] = useState<string>("");
  const [zoomPhoto, setZoomPhoto] = useState<ProgressPhotoDTO | null>(null);

  const [compareAssAId, setCompareAssAId] = useState<string>("");
  const [compareAssBId, setCompareAssBId] = useState<string>("");

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError("Selecione uma foto JPG, PNG ou WebP.");
      return;
    }
    setUploading(true);
    setError(null);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append("file", selectedFile);
      form.append("pose", pose);
      form.append("takenDate", takenDate);
      form.append("shareWithTrainer", String(shareWithTrainer));
      if (notes.trim()) form.append("notes", notes.trim());

      const res = await fetch("/api/student/assessments", {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Falha ao enviar fotografia.");
        return;
      }
      setSelectedFile(null);
      setNotes("");
      setFeedback("Fotografia salva em armazenamento privado com metadados removidos.");
      await onReload();
    } catch {
      setError("Erro de conexão ao enviar fotografia.");
    } finally {
      setUploading(false);
    }
  }

  async function handleToggleSharing(photo: ProgressPhotoDTO) {
    const res = await fetch(`/api/assessments/photos/${photo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shareWithTrainer: !photo.shareWithTrainer }),
    });
    if (res.ok) {
      await onReload();
    }
  }

  async function handleDeletePhoto(photoId: string) {
    const res = await fetch(`/api/assessments/photos/${photoId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await onReload();
    }
  }

  const assA = assessments.find((a) => a.id === compareAssAId) ?? assessments[1] ?? null;
  const assB = assessments.find((a) => a.id === compareAssBId) ?? assessments[0] ?? null;

  const photoA = photos.find((p) => p.id === comparePhotoAId) ?? photos[1] ?? null;
  const photoB = photos.find((p) => p.id === comparePhotoBId) ?? photos[0] ?? null;

  const formatDiff = (v1?: number | null, v2?: number | null, unit = "") => {
    if (
      v1 === null ||
      v1 === undefined ||
      v2 === null ||
      v2 === undefined
    ) {
      return "--";
    }
    const diff = Number((v2 - v1).toFixed(2));
    return `${diff > 0 ? "+" : ""}${diff}${unit}`;
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#F5F5F5]">
            Séries Corporais Reais
          </h2>
          <Badge tone="neutral">{points.length} avaliação(ões)</Badge>
        </div>

        <p className="text-xs text-[#A1A1AA]">
          Indicadores neutros obtidos exclusivamente das avaliações publicadas pelo personal. Oscilações de peso dependem do objetivo individual (ganho de massa ou redução de gordura).
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <MetricSpark
            title="Peso corporal"
            unit="kg"
            color="#CDFA48"
            series={points.map((p) => ({ date: p.date, value: p.weightKg }))}
          />
          <MetricSpark
            title="Percentual de gordura"
            unit="%"
            color="#38bdf8"
            series={points.map((p) => ({ date: p.date, value: p.bodyFatPercent }))}
          />
          <MetricSpark
            title="Massa livre de gordura"
            unit="kg"
            color="#34d399"
            series={points.map((p) => ({ date: p.date, value: p.leanMassKg }))}
          />
          <MetricSpark
            title="Cintura"
            unit="cm"
            color="#f59e0b"
            series={points.map((p) => ({ date: p.date, value: p.waistCm }))}
          />
        </div>
      </Card>

      {assessments.length >= 2 && (
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-[#F5F5F5]">
            Comparação entre duas avaliações
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={assA?.id ?? ""}
              onChange={(e) => setCompareAssAId(e.target.value)}
              className="min-h-[42px] rounded-xl border border-white/10 bg-[#202020] px-2.5 text-xs text-white"
            >
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  Base: {a.assessmentDate} (v{a.version})
                </option>
              ))}
            </select>
            <select
              value={assB?.id ?? ""}
              onChange={(e) => setCompareAssBId(e.target.value)}
              className="min-h-[42px] rounded-xl border border-white/10 bg-[#202020] px-2.5 text-xs text-white"
            >
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  Comparada: {a.assessmentDate} (v{a.version})
                </option>
              ))}
            </select>
          </div>

          {assA && assB && (
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div className="rounded-xl bg-[#202020] p-2.5">
                <p className="text-[#A1A1AA]">Peso</p>
                <p className="mt-0.5 font-semibold text-white">
                  {formatDiff(assA.weightKg, assB.weightKg, " kg")}
                </p>
              </div>
              <div className="rounded-xl bg-[#202020] p-2.5">
                <p className="text-[#A1A1AA]">% Gordura</p>
                <p className="mt-0.5 font-semibold text-white">
                  {formatDiff(
                    assA.composition.bodyFatPercent,
                    assB.composition.bodyFatPercent,
                    "%",
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-[#202020] p-2.5">
                <p className="text-[#A1A1AA]">Massa Livre</p>
                <p className="mt-0.5 font-semibold text-white">
                  {formatDiff(
                    assA.composition.leanMassKg,
                    assB.composition.leanMassKg,
                    " kg",
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-[#202020] p-2.5">
                <p className="text-[#A1A1AA]">Cintura</p>
                <p className="mt-0.5 font-semibold text-white">
                  {formatDiff(
                    assA.measurements.waistCm,
                    assB.measurements.waistCm,
                    " cm",
                  )}
                </p>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Fotografias Privadas Opcionais */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
              <Camera className="h-4 w-4 text-[#CDFA48]" />
              Fotografias Privadas (Opcional)
            </h3>
            <p className="text-xs text-[#A1A1AA]">
              Armazenadas de forma privada fora de pastas públicas, com controle de acesso ao personal.
            </p>
          </div>
          <Badge tone="neutral">{photos.length} foto(s)</Badge>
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

        <form onSubmit={handleUpload} className="space-y-3 rounded-2xl bg-[#141414] p-3.5">
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={pose}
              onChange={(e) => setPose(e.target.value as ProgressPhotoPoseType)}
              className="min-h-[44px] rounded-xl border border-white/10 bg-[#1c1c1c] px-3 text-xs text-white"
            >
              <option value="FRONT">Frontal</option>
              <option value="SIDE">Lateral</option>
              <option value="BACK">Costas</option>
            </select>

            <input
              type="date"
              value={takenDate}
              onChange={(e) => setTakenDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-white/10 bg-[#1c1c1c] px-3 text-xs text-white"
            />
          </div>

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            className="block w-full text-xs text-[#A1A1AA] file:mr-3 file:rounded-xl file:border-0 file:bg-[#242424] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
          />

          <Input
            label="Observação opcional"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Iluminação, jejum, horário..."
          />

          <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#1c1c1c] px-3 py-2.5 text-xs text-[#F5F5F5]">
            <span>Autorizar visualização do meu personal</span>
            <input
              type="checkbox"
              checked={shareWithTrainer}
              onChange={(e) => setShareWithTrainer(e.target.checked)}
              className="h-4 w-4 accent-[#CDFA48]"
            />
          </label>

          <Button type="submit" fullWidth loading={uploading}>
            <Upload className="h-4 w-4" />
            Enviar foto privada
          </Button>
        </form>

        {/* Comparador lado a lado */}
        {photos.length >= 2 && (
          <div className="space-y-2.5 border-t border-white/10 pt-3">
            <p className="text-xs font-semibold text-[#F5F5F5]">
              Comparação lado a lado
            </p>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={photoA?.id ?? ""}
                onChange={(e) => setComparePhotoAId(e.target.value)}
                className="min-h-[40px] rounded-xl border border-white/10 bg-[#202020] px-2 text-xs text-white"
              >
                {photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.takenDate} · {p.pose}
                  </option>
                ))}
              </select>
              <select
                value={photoB?.id ?? ""}
                onChange={(e) => setComparePhotoBId(e.target.value)}
                className="min-h-[40px] rounded-xl border border-white/10 bg-[#202020] px-2 text-xs text-white"
              >
                {photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.takenDate} · {p.pose}
                  </option>
                ))}
              </select>
            </div>
            {photoA && photoB && (
              <div className="grid grid-cols-2 gap-2.5">
                {[photoA, photoB].map((p, idx) => (
                  <div
                    key={`${p.id}-${idx}`}
                    className="overflow-hidden rounded-xl border border-white/10 bg-[#181818]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.signedUrl}
                      alt={`${p.pose} ${p.takenDate}`}
                      className="h-44 w-full object-cover"
                    />
                    <p className="px-2 py-1 text-[11px] text-[#A1A1AA]">
                      {p.takenDate} • {p.pose}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Galeria com controles individuais */}
        {photos.length > 0 && (
          <div className="grid grid-cols-2 gap-2.5">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="overflow-hidden rounded-xl border border-white/10 bg-[#181818]"
              >
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.signedUrl}
                    alt={`${photo.pose} ${photo.takenDate}`}
                    className="h-36 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setZoomPhoto(photo)}
                    className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 text-white"
                    aria-label="Ampliar imagem"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-1.5 p-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#F5F5F5]">
                      {photo.pose} • {photo.takenDate}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => void handleToggleSharing(photo)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#242424] px-2 py-1 text-[10px] text-[#A1A1AA] hover:text-white"
                    >
                      {photo.shareWithTrainer ? (
                        <>
                          <Eye className="h-3 w-3 text-[#CDFA48]" /> Visível p/ personal
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" /> Só você
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeletePhoto(photo.id)}
                      className="rounded-lg p-1 text-[#A1A1AA] hover:text-red-400"
                      aria-label="Excluir foto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Modal de visualização ampliada */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-w-lg w-full space-y-2">
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              className="ml-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#242424] text-white"
              aria-label="Fechar ampliação"
            >
              <X className="h-5 w-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomPhoto.signedUrl}
              alt={`${zoomPhoto.pose} ${zoomPhoto.takenDate}`}
              className="max-h-[75dvh] w-full rounded-2xl object-contain"
            />
            <p className="text-center text-xs text-[#A1A1AA]">
              {zoomPhoto.pose} • {zoomPhoto.takenDate}
              {zoomPhoto.notes ? ` • ${zoomPhoto.notes}` : ""}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
