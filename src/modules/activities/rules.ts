import { SOURCE_PRIORITY, type ActivitySource } from "./contracts";

/** Regras puras de deduplicação de atividades. */

export type ActivityCandidate = {
  source: string;
  modality: string;
  startedAt: Date;
  durationSeconds?: number | null;
  distanceM?: number | null;
};

const START_TOLERANCE_MS = 5 * 60 * 1000;
const DURATION_TOLERANCE = 0.1;

/** Mesma modalidade (ou uma delas "OTHER"), início a até 5 min e duração a ±10%. */
export function isSameActivity(a: ActivityCandidate, b: ActivityCandidate): boolean {
  const sameModality = a.modality === b.modality || a.modality === "OTHER" || b.modality === "OTHER";
  if (!sameModality) return false;
  if (Math.abs(a.startedAt.getTime() - b.startedAt.getTime()) > START_TOLERANCE_MS) return false;
  if (a.durationSeconds && b.durationSeconds) {
    const max = Math.max(a.durationSeconds, b.durationSeconds);
    if (Math.abs(a.durationSeconds - b.durationSeconds) > max * DURATION_TOLERANCE) return false;
  }
  return true;
}

function priorityOf(source: string): number {
  return SOURCE_PRIORITY[source as ActivitySource] ?? 0;
}

/** Retorna "incoming" se a nova atividade deve ser a principal; empate mantém a que já existe. */
export function pickPrimary(incoming: ActivityCandidate, existing: ActivityCandidate): "incoming" | "existing" {
  return priorityOf(incoming.source) > priorityOf(existing.source) ? "incoming" : "existing";
}

/** Campos que uma atividade secundária pode completar na principal. */
export const MERGEABLE_FIELDS = [
  "endedAt",
  "durationSeconds",
  "movingSeconds",
  "distanceM",
  "calories",
  "caloriesSource",
  "avgHr",
  "maxHr",
  "elevationGainM",
  "avgSpeedKmh",
  "avgPaceSecPerKm",
  "avgCadence",
  "avgPowerW",
  "lapsJson",
  "hrZonesJson",
  "routeJson",
  "extraJson",
] as const;

/** Devolve só os campos nulos da principal que a secundária tem preenchidos. */
export function mergeMissingFields<T extends Record<string, unknown>>(
  primary: T,
  secondary: Record<string, unknown>,
): Partial<T> {
  const patch: Record<string, unknown> = {};
  for (const field of MERGEABLE_FIELDS) {
    if ((primary[field] === null || primary[field] === undefined) && secondary[field] != null) {
      patch[field] = secondary[field];
    }
  }
  // Calorias herdadas carregam a origem delas
  if ("calories" in patch && secondary.caloriesSource != null) {
    patch.caloriesSource = secondary.caloriesSource;
  }
  return patch as Partial<T>;
}
