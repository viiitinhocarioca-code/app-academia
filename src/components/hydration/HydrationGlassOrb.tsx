"use client";

import React from "react";

interface HydrationGlassOrbProps {
  totalMl: number;
  targetMl: number;
  percent: number;
  remainingMl: number;
  pulseKey?: number;
}

/**
 * Esfera Glassmorphism 3D com líquido animado via SVG (ondas, cáusticas, bolhas e reflexos de vidro).
 * Totalmente desacoplada da regra de negócio e respeitando prefers-reduced-motion.
 */
export function HydrationGlassOrb({
  totalMl,
  targetMl,
  percent,
  remainingMl,
  pulseKey = 0,
}: HydrationGlassOrbProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  const goalReached = clamped >= 100;
  // Converte percentual em coordenada Y do SVG (viewBox 200x200)
  const waterY = 200 - (clamped / 100) * 192;

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <div
        key={pulseKey}
        className={`relative flex h-60 w-60 items-center justify-center rounded-full border p-2 backdrop-blur-xl transition-all duration-700 sm:h-64 sm:w-64 ${
          goalReached
            ? "border-emerald-300/50 shadow-[0_20px_70px_-10px_rgba(56,189,248,0.6),0_0_32px_rgba(205,250,72,0.35),inset_0_2px_22px_rgba(224,242,254,0.35)]"
            : "border-sky-300/35 shadow-[0_20px_65px_-14px_rgba(14,165,233,0.5),inset_0_2px_20px_rgba(186,230,253,0.28)]"
        } bg-[#09121f]/85`}
        role="img"
        aria-label={`Hidratação diária em ${percent}%, ${totalMl} de ${targetMl} ml`}
      >
        {/* Halo externo suave */}
        <div
          className="pointer-events-none absolute -inset-4 rounded-full opacity-45 blur-2xl transition-opacity duration-500"
          style={{
            background: goalReached
              ? "radial-gradient(circle, rgba(56,189,248,0.55) 0%, rgba(205,250,72,0.18) 52%, transparent 100%)"
              : "radial-gradient(circle, rgba(56,189,248,0.5) 0%, rgba(2,132,199,0.12) 60%, transparent 100%)",
          }}
        />

        {/* Interior recortado da esfera 3D */}
        <div className="relative h-full w-full overflow-hidden rounded-full border border-white/15 bg-gradient-to-b from-[#0f2238] via-[#091626] to-[#040a14] shadow-[inset_0_-18px_36px_rgba(2,132,199,0.4),inset_0_12px_26px_rgba(186,230,253,0.12)]">
          <svg
            viewBox="0 0 200 200"
            className="h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="apexWaterGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.92" />
                <stop offset="45%" stopColor="#0284c7" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0.98" />
              </linearGradient>
              <linearGradient id="apexWaveBack" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#0369a1" stopOpacity="0.5" />
              </linearGradient>
              <clipPath id="apexSphereClip">
                <circle cx="100" cy="100" r="99" />
              </clipPath>
            </defs>

            <g clipPath="url(#apexSphereClip)">
              {/* Grupo que desliza verticalmente conforme o volume */}
              <g
                style={{
                  transform: `translateY(${waterY}px)`,
                  transition: "transform 850ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                {/* Onda de fundo mais lenta */}
                {clamped > 0 && (
                  <g className="motion-safe:animate-[apexWaveDriftBack_8s_linear_infinite]">
                    <path
                      d="M -200 4 Q -175 -6, -150 4 T -100 4 T -50 4 T 0 4 T 50 4 T 100 4 T 150 4 T 200 4 T 250 4 T 300 4 T 350 4 T 400 4 V 230 H -200 Z"
                      fill="url(#apexWaveBack)"
                    />
                  </g>
                )}

                {/* Corpo principal da água + onda frontal */}
                <g className="motion-safe:animate-[apexWaveDriftFront_5.5s_linear_infinite]">
                  <path
                    d="M -200 6 Q -175 16, -150 6 T -100 6 T -50 6 T 0 6 T 50 6 T 100 6 T 150 6 T 200 6 T 250 6 T 300 6 T 350 6 T 400 6 V 230 H -200 Z"
                    fill="url(#apexWaterGrad)"
                  />
                  {/* Crista iluminada */}
                  <path
                    d="M -200 6 Q -175 16, -150 6 T -100 6 T -50 6 T 0 6 T 50 6 T 100 6 T 150 6 T 200 6 T 250 6 T 300 6 T 350 6 T 400 6"
                    fill="none"
                    stroke="#e0f2fe"
                    strokeOpacity="0.65"
                    strokeWidth="2.2"
                  />
                </g>

                {/* Cáusticas sutis subaquáticas */}
                {clamped >= 15 && (
                  <g opacity="0.22">
                    <ellipse cx="62" cy="70" rx="34" ry="8" fill="#bae6fd" />
                    <ellipse cx="145" cy="92" rx="28" ry="6" fill="#7dd3fc" />
                    <ellipse cx="95" cy="128" rx="40" ry="7" fill="#38bdf8" />
                  </g>
                )}
              </g>

              {/* Bolhas subindo naturalmente dentro da esfera */}
              {clamped >= 8 && (
                <g>
                  <circle
                    cx="46"
                    cy="185"
                    r="3.2"
                    fill="#e0f2fe"
                    fillOpacity="0.55"
                    className="motion-safe:animate-[apexBubbleRise_5.2s_ease-in_infinite]"
                  />
                  <circle
                    cx="82"
                    cy="192"
                    r="2.2"
                    fill="#bae6fd"
                    fillOpacity="0.5"
                    className="motion-safe:animate-[apexBubbleRise_4.4s_ease-in_1.1s_infinite]"
                  />
                  <circle
                    cx="128"
                    cy="188"
                    r="4.2"
                    fill="#e0f2fe"
                    fillOpacity="0.45"
                    className="motion-safe:animate-[apexBubbleRise_6.4s_ease-in_0.6s_infinite]"
                  />
                  <circle
                    cx="154"
                    cy="190"
                    r="2.6"
                    fill="#7dd3fc"
                    fillOpacity="0.6"
                    className="motion-safe:animate-[apexBubbleRise_4.8s_ease-in_2.1s_infinite]"
                  />
                  <circle
                    cx="104"
                    cy="196"
                    r="1.9"
                    fill="#ffffff"
                    fillOpacity="0.6"
                    className="motion-safe:animate-[apexBubbleRise_3.9s_ease-in_1.7s_infinite]"
                  />
                </g>
              )}

              {/* Arco especular superior esquerdo (vidro 3D) */}
              <path
                d="M 32 72 A 84 84 0 0 1 88 22"
                fill="none"
                stroke="#ffffff"
                strokeOpacity="0.58"
                strokeWidth="7"
                strokeLinecap="round"
              />
              {/* Reflexo oval de estúdio */}
              <ellipse
                cx="66"
                cy="56"
                rx="13"
                ry="8"
                transform="rotate(-28 66 56)"
                fill="#ffffff"
                fillOpacity="0.68"
              />
              {/* Rim light inferior direito */}
              <path
                d="M 162 128 A 84 84 0 0 1 118 176"
                fill="none"
                stroke="#e0f2fe"
                strokeOpacity="0.32"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </g>
          </svg>

          {/* Leitura central sobreposta */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-100/90">
              Hidratação
            </span>
            <p className="mt-1 text-4xl font-extrabold tracking-tight tabular-nums text-white">
              {totalMl}
              <span className="ml-1 text-base font-medium text-sky-100/90">
                ml
              </span>
            </p>
            <p className="mt-0.5 text-xs font-semibold tabular-nums text-sky-100">
              {percent}% da meta ({targetMl} ml)
            </p>
            <span
              className={`mt-2 rounded-full border px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-md ${
                goalReached
                  ? "border-[#CDFA48]/60 bg-[#CDFA48]/20 text-[#e7ff9c]"
                  : "border-white/25 bg-black/40 text-sky-50"
              }`}
            >
              {remainingMl > 0
                ? `Faltam ${remainingMl} ml`
                : "Meta diária atingida!"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
