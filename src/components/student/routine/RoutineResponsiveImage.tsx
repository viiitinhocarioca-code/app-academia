"use client";

export type RoutineBackdropName =
  | "academia"
  | "hidratacao"
  | "sono"
  | "cafe-da-manha"
  | "almoco"
  | "lanche"
  | "jantar";

export type RoutineCharacterName = "mascote" | "atleta" | "mascote-treino";

interface RoutineResponsiveImageProps {
  kind: "fundo" | "personagem";
  name: RoutineBackdropName | RoutineCharacterName;
  sizes: string;
  alt?: string;
  eager?: boolean;
  className?: string;
}

export function RoutineResponsiveImage({
  kind,
  name,
  sizes,
  alt = "",
  eager = false,
  className = "",
}: RoutineResponsiveImageProps) {
  const folder = kind === "fundo" ? "fundos" : "personagens";
  const widths = kind === "fundo" ? [640, 960, 1440] : [384, 640, 960];
  const srcSet = widths
    .map((w) => `/rotina-assets/${folder}/${name}-${w}.webp ${w}w`)
    .join(", ");
  const fallbackSrc = `/rotina-assets/${folder}/${name}-${widths[1]}.webp`;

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
        className={className}
      />
    </picture>
  );
}

/**
 * Mapeia a categoria ou nome da refeição para a fotografia temática correspondente.
 * Retorna null quando não há correspondência direta (exibe fundo neutro com ícone).
 */
export function resolveMealBackdrop(
  slotType?: string | null,
  title?: string | null,
): RoutineBackdropName | null {
  const slot = (slotType ?? "").toUpperCase();
  if (slot === "BREAKFAST") return "cafe-da-manha";
  if (slot === "LUNCH") return "almoco";
  if (slot === "DINNER" || slot === "SUPPER") return "jantar";
  if (
    slot === "MORNING_SNACK" ||
    slot === "AFTERNOON_SNACK" ||
    slot === "PRE_WORKOUT" ||
    slot === "POST_WORKOUT" ||
    slot === "SNACK"
  ) {
    return "lanche";
  }

  const hay = (title ?? "").toLowerCase();
  if (/caf[eé]|desjejum|breakfast|manh[ãa]/.test(hay)) return "cafe-da-manha";
  if (/almo[çc]o|lunch/.test(hay)) return "almoco";
  if (/jantar|ceia|noite|dinner/.test(hay)) return "jantar";
  if (/lanche|colac|pr[eé][\s-]?treino|p[oó]s[\s-]?treino|snack/.test(hay)) {
    return "lanche";
  }
  return null;
}
