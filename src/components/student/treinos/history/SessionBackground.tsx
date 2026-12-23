"use client";

import { useState } from "react";
import {
  backgroundDefaultSrc,
  backgroundSrcSet,
  type ResolvedBackground,
} from "@/modules/workouts/session-backgrounds";

/**
 * Camada de fundo fotográfico para cards de cabeçalho. Decorativa (alt vazio):
 * o texto do card nunca depende da imagem. Se a imagem falhar, resta o fundo sólido.
 */
export function SessionBackground({
  background,
  sizes = "(max-width: 540px) 100vw, 540px",
  eager = false,
}: {
  background: ResolvedBackground;
  sizes?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={backgroundDefaultSrc(background)}
        srcSet={backgroundSrcSet(background)}
        sizes={sizes}
        alt=""
        aria-hidden="true"
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
        style={{
          objectPosition: `${Math.round(background.focalPoint.x * 100)}% ${Math.round(
            background.focalPoint.y * 100,
          )}%`,
        }}
      />
      {/* Gradiente à esquerda garante legibilidade mesmo com a foto clara */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1B1E1B] via-[#1B1E1B]/70 to-transparent"
      />
    </>
  );
}
