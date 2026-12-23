"use client";

import React, { useState } from "react";
import { Film, ImageOff, Play, ShieldAlert } from "lucide-react";

export interface DistributableMediaItem {
  id: string;
  type: "IMAGE" | "ANIMATION" | "VIDEO";
  url: string;
  format?: string | null;
  mimeType?: string | null;
  sourceName?: string | null;
  attribution?: string | null;
}

/**
 * Renderiza vídeo MP4 oficial, capa aprovada do mascote ou mídia autorizada.
 * Prioridade:
 *  1. VIDEO (.mp4/.webm) autorizado
 *  2. fallbackCoverUrl (capa oficial do mascote — evita exibir boneco antigo de fundo branco)
 *  3. IMAGE / ANIMATION autorizada
 *  4. fallback neutro escuro
 */
export function ExerciseMediaViewer({
  exerciseName,
  muscleGroup,
  equipment,
  media,
  compact = false,
  posterUrl = null,
  fallbackCoverUrl = null,
  autoPlayVideo = false,
}: {
  exerciseName: string;
  muscleGroup: string;
  equipment: string;
  media: DistributableMediaItem[];
  compact?: boolean;
  posterUrl?: string | null;
  fallbackCoverUrl?: string | null;
  autoPlayVideo?: boolean;
}) {
  const videoItem = media.find(
    (m) =>
      m.type === "VIDEO" ||
      m.format === "mp4" ||
      m.url.toLowerCase().endsWith(".mp4") ||
      m.url.toLowerCase().endsWith(".webm"),
  );
  const primary = videoItem ?? media[0];
  const [videoActivated, setVideoActivated] = useState(autoPlayVideo);
  const [erroredUrls, setErroredUrls] = useState<string[]>([]);

  const isVideo =
    Boolean(primary) &&
    (primary!.type === "VIDEO" ||
      primary!.format === "mp4" ||
      primary!.url.toLowerCase().endsWith(".mp4") ||
      primary!.url.toLowerCase().endsWith(".webm"));

  // 1. Vídeo MP4/WebM autorizado tem prioridade máxima
  if (primary && isVideo && !erroredUrls.includes(primary.url)) {
    return (
      <div
        className={`relative overflow-hidden rounded-[16px] border border-[#303730] bg-[#0E1110] ${
          compact ? "aspect-[16/9] max-h-60 w-full" : "aspect-[16/9] w-full"
        }`}
      >
        {videoActivated || autoPlayVideo ? (
          <video
            src={primary.url}
            poster={posterUrl ?? undefined}
            autoPlay
            loop
            muted
            playsInline
            controls
            preload="metadata"
            onError={() =>
              setErroredUrls((prev) =>
                prev.includes(primary.url) ? prev : [...prev, primary.url],
              )
            }
            className="h-full w-full bg-[#0E1110] object-cover"
          />
        ) : (
          <button
            type="button"
            onClick={() => setVideoActivated(true)}
            className="relative flex h-full w-full flex-col items-center justify-center gap-2 text-[#F5F5F5] hover:bg-[#171717]"
          >
            {posterUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={posterUrl}
                alt={`Capa de ${exerciseName}`}
                className="absolute inset-0 h-full w-full object-cover opacity-55"
              />
            )}
            <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-[#CCEC7D] text-[#0E1110] shadow-lg">
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
            </div>
            <span className="relative z-10 flex items-center gap-1.5 rounded-full bg-[#0E1110]/85 px-3 py-1 text-xs font-medium text-[#F4F5F1]">
              <Film className="h-3.5 w-3.5 text-[#CCEC7D]" aria-hidden="true" />
              Reproduzir vídeo demonstrativo
            </span>
          </button>
        )}
      </div>
    );
  }

  // 2. Sem vídeo MP4: se houver capa oficial do mascote, exibe limpa em fundo escuro (sem boneco antigo)
  if (fallbackCoverUrl && !erroredUrls.includes(fallbackCoverUrl)) {
    return (
      <div className="relative overflow-hidden rounded-[16px] border border-[#303730] bg-[#121513]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fallbackCoverUrl}
          alt={`Demonstração de ${exerciseName}`}
          loading="lazy"
          decoding="async"
          onError={() =>
            setErroredUrls((prev) =>
              prev.includes(fallbackCoverUrl) ? prev : [...prev, fallbackCoverUrl],
            )
          }
          className="block aspect-[2/1] w-full bg-[#121513] object-cover object-center"
        />
      </div>
    );
  }

  // 3. Mídia estática/GIF autorizada quando não há vídeo nem capa oficial do mascote
  if (!primary || erroredUrls.includes(primary.url)) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-[16px] border border-white/[0.08] bg-[#090909] px-4 text-center ${
          compact ? "h-40" : "h-56"
        }`}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#242424] text-[#A1A1AA]">
          <ImageOff className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="mt-2.5 text-sm font-medium text-[#F5F5F5]">
          Demonstração visual em produção
        </p>
        <p className="mt-1 max-w-xs text-xs text-[#A1A1AA]">
          {muscleGroup} · {equipment}. Mídias de terceiros sem licença de redistribuição não são exibidas.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#090909] ${
        compact ? "h-40" : "h-60"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={primary.url}
        alt={`Demonstração de ${exerciseName}`}
        loading="lazy"
        decoding="async"
        onError={() =>
          setErroredUrls((prev) =>
            prev.includes(primary.url) ? prev : [...prev, primary.url],
          )
        }
        className="h-full w-full object-contain"
      />
      {primary.attribution && (
        <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-[#090909]/80 px-2.5 py-1 text-[10px] text-[#A1A1AA]">
          <ShieldAlert className="h-3 w-3 text-[#CDFA48]" aria-hidden="true" />
          {primary.attribution}
        </span>
      )}
    </div>
  );
}
