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
 * Renderiza GIF, WebP, MP4 ou imagem estática exclusivamente quando autorizada
 * e sob demanda (lazy loading / preload=none), exibindo fallback limpo caso contrário.
 */
export function ExerciseMediaViewer({
  exerciseName,
  muscleGroup,
  equipment,
  media,
  compact = false,
}: {
  exerciseName: string;
  muscleGroup: string;
  equipment: string;
  media: DistributableMediaItem[];
  compact?: boolean;
}) {
  const primary = media[0];
  const [videoActivated, setVideoActivated] = useState(false);

  if (!primary) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-[16px] border border-white/[0.08] bg-[#090909] px-4 text-center ${
          compact ? "h-40" : "h-56"
        }`}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#242424] text-[#A1A1AA]">
          <ImageOff className="h-5 w-5" />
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

  const isVideo =
    primary.type === "VIDEO" ||
    primary.format === "mp4" ||
    primary.url.toLowerCase().endsWith(".mp4");

  if (isVideo) {
    return (
      <div
        className={`relative overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#090909] ${
          compact ? "h-40" : "h-60"
        }`}
      >
        {videoActivated ? (
          <video
            src={primary.url}
            autoPlay
            loop
            muted
            playsInline
            controls
            preload="metadata"
            className="h-full w-full object-contain"
          />
        ) : (
          <button
            type="button"
            onClick={() => setVideoActivated(true)}
            className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#F5F5F5] hover:bg-[#171717]"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#CDFA48] text-[#090909]">
              <Play className="h-5 w-5 fill-current" />
            </div>
            <span className="flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA]">
              <Film className="h-3.5 w-3.5 text-[#CDFA48]" />
              Carregar vídeo MP4 sob demanda
            </span>
          </button>
        )}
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
        className="h-full w-full object-contain"
      />
      {primary.attribution && (
        <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-[#090909]/80 px-2.5 py-1 text-[10px] text-[#A1A1AA]">
          <ShieldAlert className="h-3 w-3 text-[#CDFA48]" />
          {primary.attribution}
        </span>
      )}
    </div>
  );
}
