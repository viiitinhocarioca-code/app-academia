"use client";

import React from "react";

interface HydrationGlassOrbProps {
  totalMl: number;
  targetMl: number;
  percent: number;
  remainingMl: number;
}

/**
 * Componente visual puro (Glassmorphism 3D em azul) desacoplado da regra de negócio.
 * Recebe apenas métricas já calculadas pelo serviço/contrato de hidratação.
 */
export function HydrationGlassOrb({
  totalMl,
  targetMl,
  percent,
  remainingMl,
}: HydrationGlassOrbProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  // Evita colapso completo da onda no fundo e mantém borda visível
  const liquidTopPct = 100 - clamped;

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <div
        className="relative flex h-56 w-56 items-center justify-center rounded-full border border-sky-300/30 bg-[#0b1524]/80 shadow-[0_20px_60px_-15px_rgba(14,165,233,0.45),inset_0_2px_18px_rgba(186,230,253,0.22)] backdrop-blur-xl sm:h-60 sm:w-60"
        role="img"
        aria-label={`Hidratação diária em ${percent}%, ${totalMl} de ${targetMl} ml`}
      >
        {/* Halo luminoso azul externo */}
        <div
          className="pointer-events-none absolute -inset-3 rounded-full opacity-40 blur-2xl transition-opacity duration-500"
          style={{
            background:
              "radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(2,132,199,0.08) 65%, transparent 100%)",
          }}
        />

        {/* Interior recortado da esfera de vidro */}
        <div className="relative h-[92%] w-[92%] overflow-hidden rounded-full border border-white/15 bg-gradient-to-b from-[#0f1f36]/90 to-[#06101f]/95 shadow-[inset_0_-18px_32px_rgba(2,132,199,0.35)]">
          {/* Volume de água proporcional */}
          <div
            className="absolute inset-x-0 bottom-0 transition-all duration-700 ease-out"
            style={{
              height: `${clamped}%`,
              background:
                "linear-gradient(180deg, rgba(56,189,248,0.88) 0%, rgba(14,165,233,0.92) 48%, rgba(3,105,161,0.98) 100%)",
              boxShadow: "0 -6px 24px rgba(56,189,248,0.45)",
            }}
          >
            {/* Onda 1 (crista mais clara) */}
            {clamped > 0 && clamped < 100 && (
              <>
                <div
                  className="pointer-events-none absolute -top-3 left-[-50%] h-6 w-[200%] rounded-[45%] bg-sky-300/35 animate-[spin_9s_linear_infinite]"
                  style={{ transformOrigin: "50% 60%" }}
                />
                <div
                  className="pointer-events-none absolute -top-2.5 left-[-40%] h-5 w-[180%] rounded-[42%] bg-cyan-200/25 animate-[spin_13s_linear_infinite_reverse]"
                  style={{ transformOrigin: "50% 60%" }}
                />
              </>
            )}

            {/* Bolhas internas animadas */}
            {clamped >= 12 && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <span className="absolute bottom-3 left-[24%] h-2 w-2 rounded-full bg-white/45 animate-bounce" />
                <span className="absolute bottom-8 left-[62%] h-1.5 w-1.5 rounded-full bg-sky-100/50 animate-pulse" />
                <span className="absolute bottom-5 left-[44%] h-2.5 w-2.5 rounded-full bg-cyan-100/35 animate-ping" />
              </div>
            )}
          </div>

          {/* Linha sutil do nível atual quando em 0% */}
          {clamped === 0 && (
            <div
              className="pointer-events-none absolute inset-x-4 h-[2px] rounded-full bg-sky-400/25"
              style={{ top: `${Math.min(96, liquidTopPct)}%` }}
            />
          )}

          {/* Reflexos 3D especulares de vidro */}
          <div className="pointer-events-none absolute left-4 top-3 h-16 w-24 -rotate-24 rounded-full bg-gradient-to-b from-white/30 to-transparent blur-[1px]" />
          <div className="pointer-events-none absolute right-5 bottom-4 h-8 w-8 rounded-full bg-sky-200/15 blur-sm" />
          <div className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/20" />

          {/* Leitura central */}
          <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-4 text-center drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-100/85">
              Hidratação
            </span>
            <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums text-white">
              {totalMl}
              <span className="ml-1 text-base font-medium text-sky-100/85">
                ml
              </span>
            </p>
            <p className="mt-1 text-xs font-medium tabular-nums text-sky-100/90">
              {percent}% da meta ({targetMl} ml)
            </p>
            <span className="mt-2 rounded-full border border-white/20 bg-black/35 px-2.5 py-0.5 text-[11px] font-medium text-sky-100 backdrop-blur-sm">
              {remainingMl > 0
                ? `Faltam ${remainingMl} ml`
                : "Meta diária atingida"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
