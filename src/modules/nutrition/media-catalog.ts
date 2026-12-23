export const NUTRITION_ASSET_KEYS = [
  "alimento-arroz-branco",
  "alimento-arroz-integral",
  "alimento-brocolis",
  "alimento-frango-grelhado",
  "alimento-macarrao",
  "alimento-peixe-grelhado",
  "alimento-salada-verde",
  "opcao-banana-castanhas",
  "opcao-iogurte-banana-granola",
  "opcao-iogurte-morango",
  "opcao-mamao-aveia-suco",
  "opcao-pao-ovos-cafe",
  "placeholder-refeicao",
  "refeicao-almoco",
  "refeicao-jantar",
] as const;

export type NutritionAssetKey = (typeof NUTRITION_ASSET_KEYS)[number];

const ASSET_KEY_SET = new Set<string>(NUTRITION_ASSET_KEYS);

export const FALLBACK_NUTRITION_ASSET_KEY: NutritionAssetKey = "placeholder-refeicao";

/**
 * Mapeamento estrito por slug estável do catálogo TACO (apenas para alimentos individuais).
 * Nunca mapeia peixe como frango ou refeição completa como ingrediente isolado.
 */
const FOOD_SLUG_TO_ASSET: Record<string, NutritionAssetKey> = {
  "taco-arroz-branco-cozido": "alimento-arroz-branco",
  "taco-arroz-integral-cozido": "alimento-arroz-integral",
  "taco-macarrao-cozido": "alimento-macarrao",
  "taco-frango-peito-grelhado": "alimento-frango-grelhado",
  "taco-tilapia-grelhada": "alimento-peixe-grelhado",
  "taco-salmao-grelhado": "alimento-peixe-grelhado",
  "taco-brocolis-cozido": "alimento-brocolis",
  "taco-alface-crespa": "alimento-salada-verde",
};

const SLOT_TO_ASSET: Partial<Record<string, NutritionAssetKey>> = {
  LUNCH: "refeicao-almoco",
  DINNER: "refeicao-jantar",
};

export function isValidNutritionAssetKey(value: string | null | undefined): value is NutritionAssetKey {
  return Boolean(value && ASSET_KEY_SET.has(value));
}

export function buildNutritionWebpSrcSet(key: NutritionAssetKey): string {
  return [
    `/assets/nutricao/webp/128/${key}.webp 128w`,
    `/assets/nutricao/webp/256/${key}.webp 256w`,
    `/assets/nutricao/webp/512/${key}.webp 512w`,
  ].join(", ");
}

export function getNutritionWebpUrl(key: NutritionAssetKey, size: 128 | 256 | 512 = 256): string {
  return `/assets/nutricao/webp/${size}/${key}.webp`;
}

export interface ResolvedNutritionImage {
  /** URL direta quando fornecida pelo nutricionista/catálogo externo */
  directUrl: string | null;
  /** Chave verificada do pacote local WebP (ou placeholder-refeicao) */
  assetKey: NutritionAssetKey;
  src: string;
  srcSet: string | null;
}

export function resolveNutritionImage(params: {
  imageUrl?: string | null;
  imageKey?: string | null;
  foodSlug?: string | null;
  slotType?: string | null;
  kind: "food" | "option" | "meal";
}): ResolvedNutritionImage {
  // 1. Prioriza URL ou chave explícita cadastrada no banco/plano
  if (params.imageUrl) {
    if (isValidNutritionAssetKey(params.imageUrl)) {
      return {
        directUrl: null,
        assetKey: params.imageUrl,
        src: getNutritionWebpUrl(params.imageUrl, 256),
        srcSet: buildNutritionWebpSrcSet(params.imageUrl),
      };
    }
    if (
      params.imageUrl.startsWith("/") ||
      params.imageUrl.startsWith("http://") ||
      params.imageUrl.startsWith("https://")
    ) {
      return {
        directUrl: params.imageUrl,
        assetKey: FALLBACK_NUTRITION_ASSET_KEY,
        src: params.imageUrl,
        srcSet: null,
      };
    }
  }

  // 2. Chave explícita de imagem validada
  if (isValidNutritionAssetKey(params.imageKey)) {
    return {
      directUrl: null,
      assetKey: params.imageKey,
      src: getNutritionWebpUrl(params.imageKey, 256),
      srcSet: buildNutritionWebpSrcSet(params.imageKey),
    };
  }

  // 3. Slug estável do catálogo (exclusivo para itens individuais)
  if (params.kind === "food" && params.foodSlug) {
    const mapped = FOOD_SLUG_TO_ASSET[params.foodSlug];
    if (mapped) {
      return {
        directUrl: null,
        assetKey: mapped,
        src: getNutritionWebpUrl(mapped, 256),
        srcSet: buildNutritionWebpSrcSet(mapped),
      };
    }
  }

  // 4. Imagem ilustrativa de refeição completa somente para Almoço/Jantar
  if (params.kind === "meal" && params.slotType) {
    const mapped = SLOT_TO_ASSET[params.slotType];
    if (mapped) {
      return {
        directUrl: null,
        assetKey: mapped,
        src: getNutritionWebpUrl(mapped, 256),
        srcSet: buildNutritionWebpSrcSet(mapped),
      };
    }
  }

  // Fallback seguro neutro
  return {
    directUrl: null,
    assetKey: FALLBACK_NUTRITION_ASSET_KEY,
    src: getNutritionWebpUrl(FALLBACK_NUTRITION_ASSET_KEY, 256),
    srcSet: buildNutritionWebpSrcSet(FALLBACK_NUTRITION_ASSET_KEY),
  };
}

/**
 * Formata quantidade com unidade de forma natural em PT-BR (g, ml, unidade/unidades, fatia/fatias).
 */
export function formatFoodQuantity(amount: number, unitLabel?: string | null): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const unit = (unitLabel ?? "g").trim().toLowerCase();
  const formatted = Number.isInteger(safe)
    ? String(safe)
    : safe.toFixed(1).replace(".", ",");

  if (unit === "unidade" || unit === "unidades") {
    return `${formatted} ${safe === 1 ? "unidade" : "unidades"}`;
  }
  if (unit === "fatia" || unit === "fatias") {
    return `${formatted} ${safe === 1 ? "fatia" : "fatias"}`;
  }
  if (unit === "colher" || unit === "colheres") {
    return `${formatted} ${safe === 1 ? "colher" : "colheres"}`;
  }
  return `${formatted} ${unitLabel?.trim() || "g"}`;
}
