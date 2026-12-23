"use client";

import { useState } from "react";

export type TreinosBackdropName =
  | "academia"
  | "banco-regulavel"
  | "estacao-polia"
  | "leg-press-45";

export type TreinosCharacterName = "mascote";

interface TreinosResponsiveImageProps {
  kind: "fundo" | "personagem";
  name: TreinosBackdropName | TreinosCharacterName;
  sizes: string;
  alt?: string;
  eager?: boolean;
  className?: string;
}

export function TreinosResponsiveImage({
  kind,
  name,
  sizes,
  alt = "",
  eager = false,
  className = "",
}: TreinosResponsiveImageProps) {
  const [erroredNames, setErroredNames] = useState<string[]>([]);

  const activeName =
    kind === "fundo" && erroredNames.includes(name) && name !== "academia"
      ? "academia"
      : name;

  if (erroredNames.includes(activeName)) {
    return null;
  }

  const folder = kind === "fundo" ? "fundos" : "personagens";
  const widths = kind === "fundo" ? [640, 960, 1440] : [384, 640, 960];
  const srcSet = widths
    .map((w) => `/treinos-assets/${folder}/${activeName}-${w}.webp ${w}w`)
    .join(", ");
  const fallbackSrc = `/treinos-assets/${folder}/${activeName}-${widths[1]}.webp`;

  return (
    <picture className="contents">
      <source type="image/webp" srcSet={srcSet} sizes={sizes} />
      <img
        src={fallbackSrc}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        onError={() => {
          setErroredNames((prev) =>
            prev.includes(activeName) ? prev : [...prev, activeName],
          );
        }}
        className={className}
      />
    </picture>
  );
}

const BACKDROP_PATTERNS: Array<{
  name: Exclude<TreinosBackdropName, "academia">;
  regex: RegExp;
}> = [
  {
    name: "banco-regulavel",
    regex:
      /peit|peitoral|chest|supino|crucifixo|fly|tr[ií]ceps|empurr|push|banco|bench|ombro anterior|deltoide anterior/i,
  },
  {
    name: "estacao-polia",
    regex:
      /costa|dorsal|back|lat|b[ií]ceps|puxad|remad|polia|cabo|cable|pull|barra fixa|pulldown|row|trap[eé]zio/i,
  },
  {
    name: "leg-press-45",
    regex:
      /perna|leg|quadr[ií]ceps|posterior|isquio|gl[uú]teo|panturrilh|coxa|agachament|squat|extensor|flexor|stiff|afundo|passada|lower|inferior/i,
  },
];

/**
 * Seleciona a ambientação visual do cartão com base nos grupos musculares,
 * equipamentos e nomes reais da divisão/exercícios — nunca apenas pela letra A/B/C.
 * Em caso de empate, ausência de classificação ou treino misto, usa "academia".
 */
export function resolveWorkoutBackdrop(day: {
  name: string;
  exercises: Array<{ name: string; muscleGroup: string; equipment: string }>;
}): TreinosBackdropName {
  const scores: Record<Exclude<TreinosBackdropName, "academia">, number> = {
    "banco-regulavel": 0,
    "estacao-polia": 0,
    "leg-press-45": 0,
  };

  const addWeight = (text: string, weight: number) => {
    if (!text) return;
    for (const rule of BACKDROP_PATTERNS) {
      if (rule.regex.test(text)) {
        scores[rule.name] += weight;
      }
    }
  };

  addWeight(day.name, 3);
  for (const ex of day.exercises) {
    addWeight(ex.muscleGroup, 3);
    addWeight(ex.equipment, 2);
    addWeight(ex.name, 1);
  }

  const ranked = (
    Object.entries(scores) as Array<
      [Exclude<TreinosBackdropName, "academia">, number]
    >
  ).sort((a, b) => b[1] - a[1]);

  const [best, second] = ranked;
  if (!best || best[1] <= 0) {
    return "academia";
  }
  if (second && best[1] <= second[1]) {
    return "academia";
  }
  return best[0];
}
