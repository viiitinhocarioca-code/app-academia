/**
 * Balança nutricional — regras puras (cliente e servidor).
 * Não identifica o alimento pelo peso e não altera a prescrição: só mede e compara.
 */
export type MassUnit = "g" | "kg" | "lb" | "oz";

const TO_GRAMS: Record<MassUnit, number> = { g: 1, kg: 1000, lb: 453.59237, oz: 28.349523125 };

export function toGrams(value: number, unit: MassUnit): number {
  return Number((value * TO_GRAMS[unit]).toFixed(1));
}

/** Leitura estável: as últimas `count` leituras variam no máximo `toleranceG`. */
export function isStable(readingsG: number[], count = 4, toleranceG = 2): boolean {
  if (readingsG.length < count) return false;
  const last = readingsG.slice(-count);
  return Math.max(...last) - Math.min(...last) <= toleranceG;
}

/** Tara aplicada no app (quando a balança não tem tara própria). Nunca negativo. */
export function netWeight(grossG: number, tareG: number): number {
  return Math.max(0, Number((grossG - tareG).toFixed(1)));
}

/** Progresso em relação à quantidade prescrita (só informativo). */
export function progressToTarget(currentG: number, targetG: number | null) {
  if (targetG === null || targetG <= 0) return { percent: null, remainingG: null, exceededG: null };
  const remaining = Number((targetG - currentG).toFixed(1));
  return {
    percent: Math.min(999, Math.round((currentG / targetG) * 100)),
    remainingG: remaining > 0 ? remaining : 0,
    exceededG: remaining < 0 ? Math.abs(remaining) : 0,
  };
}
