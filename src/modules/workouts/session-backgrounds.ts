/**
 * Catálogo de fundos fotográficos (cabeçalho do histórico e detalhe da sessão)
 * e resolução da imagem de uma divisão de treino.
 *
 * Regras:
 * - O ID do asset é estável e nunca deriva da letra do treino (A, B, C…).
 * - A escolha explícita do personal (`explicitAssetId`) vence a automática.
 * - Sem escolha, usa grupo muscular / equipamento / nome dos exercícios da divisão.
 * - Perfil misto, empate ou sem dados: academia genérica (`gym.academia`).
 * - Sem geração de imagem em tempo real e sem acesso a banco: função pura.
 */

export interface BackgroundVariant {
  url: string;
  width: number;
}

export interface BackgroundAsset {
  id: string;
  name: string;
  category: "general" | "strength" | "conditioning";
  tags: string[];
  available: boolean;
  alt: string;
  /** Ponto focal (0–1) usado em `object-position`. */
  focalPoint: { x: number; y: number };
  variants: BackgroundVariant[];
  /** Palavras-chave normalizadas (sem acento, minúsculas) usadas na resolução automática. */
  keywords: string[];
}

const BASE = "/treinos-assets/fundos";

function variants(slug: string, widths: number[]): BackgroundVariant[] {
  return widths.map((width) => ({ url: `${BASE}/${slug}-${width}.webp`, width }));
}

export const GENERIC_BACKGROUND_ID = "gym.academia";

export const BACKGROUND_CATALOG: readonly BackgroundAsset[] = [
  {
    id: "gym.academia",
    name: "Academia genérica",
    category: "general",
    tags: ["geral", "full-body", "misto"],
    available: true,
    alt: "Academia genérica em ambiente de academia escuro",
    focalPoint: { x: 0.76, y: 0.5 },
    variants: variants("academia", [640, 960, 1440]),
    keywords: [],
  },
  {
    id: "gym.banco-regulavel",
    name: "Banco regulável",
    category: "strength",
    tags: ["peito", "supino", "empurrar"],
    available: true,
    alt: "Banco regulável em ambiente de academia escuro",
    focalPoint: { x: 0.76, y: 0.5 },
    variants: variants("banco-regulavel", [640, 960, 1440]),
    keywords: ["peito", "peitoral", "banco", "supino", "crucifixo", "flexao de bracos"],
  },
  {
    id: "gym.estacao-polia",
    name: "Estação de polia",
    category: "strength",
    tags: ["costas", "puxar", "polia", "braços"],
    available: true,
    alt: "Estação de polia em ambiente de academia escuro",
    focalPoint: { x: 0.76, y: 0.5 },
    variants: variants("estacao-polia", [640, 960, 1440]),
    keywords: ["costas", "dorsal", "puxada", "remada", "pulldown", "polia", "biceps", "triceps"],
  },
  {
    id: "gym.leg-press-45",
    name: "Leg press 45°",
    category: "strength",
    tags: ["pernas", "quadríceps", "inferiores"],
    available: true,
    alt: "Leg press 45° em ambiente de academia escuro",
    focalPoint: { x: 0.76, y: 0.5 },
    variants: variants("leg-press-45", [640, 960, 1440]),
    keywords: ["perna", "pernas", "quadriceps", "gluteo", "gluteos", "leg press", "panturrilha", "coxa", "posterior de coxa", "posteriores de coxa"],
  },
  {
    id: "gym.rack-agachamento",
    name: "Rack com barra",
    category: "strength",
    tags: ["agachamento", "pernas", "força", "inferiores"],
    available: true,
    alt: "Rack com barra em ambiente de academia escuro",
    focalPoint: { x: 0.76, y: 0.5 },
    variants: variants("rack-agachamento", [480, 640, 766]),
    keywords: ["agachamento", "levantamento terra", "stiff", "rack", "barra livre"],
  },
  {
    id: "gym.halteres-banco",
    name: "Halteres e banco",
    category: "strength",
    tags: ["ombros", "braços", "peito", "pesos-livres"],
    available: true,
    alt: "Halteres e banco em ambiente de academia escuro",
    focalPoint: { x: 0.76, y: 0.5 },
    variants: variants("halteres-banco", [480, 640, 766]),
    keywords: ["ombro", "ombros", "deltoide", "halteres", "haltere", "elevacao lateral", "desenvolvimento"],
  },
  {
    id: "gym.maquina-pernas-sentada",
    name: "Máquina de pernas sentada",
    category: "strength",
    tags: ["pernas", "inferiores", "máquina"],
    available: true,
    alt: "Máquina de pernas sentada em ambiente de academia escuro",
    focalPoint: { x: 0.76, y: 0.5 },
    variants: variants("maquina-pernas-sentada", [480, 640, 766]),
    keywords: ["cadeira extensora", "cadeira flexora", "mesa flexora", "extensora", "flexora", "adutora", "abdutora"],
  },
  {
    id: "gym.cardio-esteira-remo",
    name: "Esteira e remo",
    category: "conditioning",
    tags: ["cardio", "condicionamento", "aeróbico"],
    available: true,
    alt: "Esteira e remo em ambiente de academia escuro",
    focalPoint: { x: 0.76, y: 0.5 },
    variants: variants("cardio-esteira-remo", [480, 640, 766]),
    keywords: ["cardio", "esteira", "corrida", "bicicleta", "remo ergometro", "aerobico", "eliptico"],
  },
];

export function normalizeBackgroundText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function getBackgroundAsset(id: string | null | undefined): BackgroundAsset | null {
  if (!id) return null;
  return BACKGROUND_CATALOG.find((a) => a.id === id) ?? null;
}

export interface BackgroundDayProfile {
  dayName?: string | null;
  exercises: Array<{
    name?: string | null;
    muscleGroup?: string | null;
    equipment?: string | null;
  }>;
}

function hasKeyword(text: string, keyword: string): boolean {
  if (!text) return false;
  // Palavra inteira (evita "perna" casar com "pernalonga" ou "ombro" com "sombrio").
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`).test(text);
}

/**
 * Pontua cada asset pelo conteúdo real da divisão. Pesos: grupo muscular 3,
 * equipamento 2, nome do exercício 1, nome da divisão 1.
 */
export function scoreBackgroundAssets(profile: BackgroundDayProfile): Map<string, number> {
  const scores = new Map<string, number>();
  const add = (text: string | null | undefined, weight: number) => {
    const norm = normalizeBackgroundText(text);
    if (!norm) return;
    for (const asset of BACKGROUND_CATALOG) {
      if (!asset.available) continue;
      // Cada campo conta uma vez por asset (várias palavras no mesmo campo não inflam).
      if (asset.keywords.some((kw) => hasKeyword(norm, kw))) {
        scores.set(asset.id, (scores.get(asset.id) ?? 0) + weight);
      }
    }
  };
  add(profile.dayName, 1);
  for (const ex of profile.exercises) {
    add(ex.muscleGroup, 3);
    add(ex.equipment, 2);
    add(ex.name, 1);
  }
  return scores;
}

export interface ResolvedBackground {
  id: string;
  alt: string;
  focalPoint: { x: number; y: number };
  variants: BackgroundVariant[];
  /** `explicit` = escolha do personal; `auto` = pelo conteúdo; `fallback` = genérica. */
  source: "explicit" | "auto" | "fallback";
}

function toResolved(asset: BackgroundAsset, source: ResolvedBackground["source"]): ResolvedBackground {
  return {
    id: asset.id,
    alt: asset.alt,
    focalPoint: asset.focalPoint,
    variants: asset.variants,
    source,
  };
}

export function resolveSessionBackground(params: {
  explicitAssetId?: string | null;
  profile?: BackgroundDayProfile | null;
}): ResolvedBackground {
  const explicit = getBackgroundAsset(params.explicitAssetId);
  if (explicit && explicit.available) return toResolved(explicit, "explicit");

  const generic = getBackgroundAsset(GENERIC_BACKGROUND_ID) as BackgroundAsset;
  if (!params.profile || params.profile.exercises.length === 0) {
    return toResolved(generic, "fallback");
  }

  const ranked = [...scoreBackgroundAssets(params.profile).entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  );
  const [best, second] = ranked;
  // Sem predominância clara (empate ou vantagem menor que 25%): academia genérica.
  if (!best || best[1] <= 0 || (second && best[1] <= second[1] * 1.25)) {
    return toResolved(generic, "fallback");
  }
  const asset = getBackgroundAsset(best[0]);
  return asset ? toResolved(asset, "auto") : toResolved(generic, "fallback");
}

export function backgroundSrcSet(bg: Pick<ResolvedBackground, "variants">): string {
  return bg.variants.map((v) => `${v.url} ${v.width}w`).join(", ");
}

export function backgroundDefaultSrc(bg: Pick<ResolvedBackground, "variants">): string {
  const sorted = [...bg.variants].sort((a, b) => a.width - b.width);
  return (sorted.find((v) => v.width >= 640) ?? sorted[sorted.length - 1]).url;
}
