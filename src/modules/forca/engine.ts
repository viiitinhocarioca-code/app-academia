/**
 * Módulo Força — regras determinísticas para quem está emagrecendo.
 * Não sugere, calcula nem altera dose de medicamento.
 * Os modelos de treino e os limites são rascunho até a validação por profissional com CREF e médico.
 */
export const FEELINGS = ["GOOD", "SO_SO", "BAD"] as const;
export type Feeling = (typeof FEELINGS)[number];

export const SYMPTOMS = ["LOW_ENERGY", "MILD_NAUSEA", "STRONG_NAUSEA", "VOMITING", "DIARRHEA", "DIZZINESS"] as const;
export type Symptom = (typeof SYMPTOMS)[number];

export const RED_FLAGS = [
  "CHEST_PAIN",
  "FAINTING",
  "SEVERE_BREATHLESSNESS",
  "SEVERE_ABDOMINAL_PAIN",
  "PERSISTENT_VOMITING",
] as const;
export type RedFlag = (typeof RED_FLAGS)[number];

export type TrainingDecision = "NORMAL" | "SHORT" | "REST" | "EMERGENCY";

const REST_SYMPTOMS: Symptom[] = ["STRONG_NAUSEA", "VOMITING", "DIARRHEA", "DIZZINESS"];

export function decideTraining(input: {
  feeling: Feeling;
  symptoms: Symptom[];
  redFlags: RedFlag[];
}): TrainingDecision {
  if (input.redFlags.length > 0) return "EMERGENCY";
  if (input.feeling === "BAD" || input.symptoms.some((s) => REST_SYMPTOMS.includes(s))) return "REST";
  if (input.feeling === "SO_SO" || input.symptoms.length > 0) return "SHORT";
  return "NORMAL";
}

export const SCREENING_QUESTIONS = [
  { key: "heartSymptoms", text: "Tem dor no peito, desmaio ou falta de ar fora do comum?" },
  { key: "chronicDisease", text: "Tem doença no coração, nos rins ou pressão sem controle?" },
  { key: "lowSugarMedication", text: "Usa insulina ou outro remédio que baixe o açúcar no sangue?" },
  { key: "pregnancyOrInjury", text: "Está grávida, operou há pouco tempo ou trata alguma lesão?" },
  { key: "eatingDisorder", text: "Tem ou já teve transtorno alimentar?" },
] as const;
export type ScreeningKey = (typeof SCREENING_QUESTIONS)[number]["key"];

export function evaluateScreening(answers: Record<ScreeningKey, boolean>) {
  return {
    needsClearance: Object.values(answers).some(Boolean),
    hideNumbers: answers.eatingDisorder,
  };
}

export const SHORT_WORKOUT = { exercises: 2, sets: 2, loadFactor: 0.9 } as const;

/** Treino curto: 2 primeiros exercícios, até 2 séries e 10% menos carga. */
export function shortenLoad(loadKg: number | null): number | null {
  return loadKg === null ? null : Math.floor(loadKg * SHORT_WORKOUT.loadFactor * 2) / 2;
}

export const APPLICATION_SITES = {
  ABDOMEN_LEFT: "Abdome, lado esquerdo",
  ABDOMEN_RIGHT: "Abdome, lado direito",
  THIGH_LEFT: "Coxa esquerda",
  THIGH_RIGHT: "Coxa direita",
  ARM_LEFT: "Braço esquerdo",
  ARM_RIGHT: "Braço direito",
} as const;
/** Remédio semanal: menos dias que isto entre duas aplicações pede confirmação com quem receitou. */
export const MIN_WEEKLY_GAP_DAYS = 5;
export type ApplicationSite = keyof typeof APPLICATION_SITES;

/** Produtos sem registro que a Anvisa proibiu, e versões manipuladas. */
const BLOCKED_PRODUCT = /retatrutid|\bt\s?-?36\b|paragua|manipulad|\blipoless\b|\btg\b/i;
export function isBlockedProduct(name: string): boolean {
  return BLOCKED_PRODUCT.test(name.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
}

const HARD_DAY = { minObservations: 3, minHardPct: 60 } as const;

/** Quantos dias depois da aplicação costumam ser difíceis (0 = dia da aplicação). */
export function findHardDays(
  applications: string[],
  wellness: Array<{ date: string; decision: string }>,
): number[] {
  const day = (d: string) => Math.round(Date.parse(`${d}T12:00:00Z`) / 86_400_000);
  const applied = [...new Set(applications)].map(day).sort((a, b) => a - b);
  const byOffset = new Map<number, { total: number; hard: number }>();
  for (const entry of wellness) {
    const at = day(entry.date);
    const last = applied.filter((a) => a <= at).pop();
    if (last === undefined || at - last > 6) continue;
    const slot = byOffset.get(at - last) ?? { total: 0, hard: 0 };
    slot.total += 1;
    if (entry.decision !== "NORMAL") slot.hard += 1;
    byOffset.set(at - last, slot);
  }
  return [...byOffset.entries()]
    .filter(([, s]) => s.total >= HARD_DAY.minObservations && (s.hard / s.total) * 100 >= HARD_DAY.minHardPct)
    .map(([offset]) => offset)
    .sort((a, b) => a - b);
}

export function describeHardDays(offsets: number[]): string {
  if (offsets.length === 0) return "Ainda sem padrão claro nos registros.";
  const label = (n: number) =>
    n === 0 ? "no dia da aplicação" : n === 1 ? "1 dia depois" : `${n} dias depois`;
  const items = offsets.map(label);
  const text =
    items.length === 1 ? items[0] : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
  return `Costumam ser mais difíceis: ${text}. Prefira o treino pesado nos outros dias.`;
}

/** Topo da faixa em todas as séries, em 2 treinos seguidos: dá para subir a menor carga disponível. */
export function isReadyToIncrease(
  repsRange: string,
  prescribedSets: number,
  lastSessions: Array<Array<{ loadKg: number; reps: number }>>,
): boolean {
  const numbers = repsRange.match(/\d+/g)?.map(Number) ?? [];
  const top = Math.max(0, ...numbers);
  if (top === 0 || /s\b/i.test(repsRange) || lastSessions.length < 2) return false;
  const [latest, previous] = lastSessions;
  const full = (sets: typeof latest) =>
    sets.length >= prescribedSets && sets.every((s) => s.loadKg > 0 && s.reps >= top);
  const load = (sets: typeof latest) => Math.min(...sets.map((s) => s.loadKg));
  return full(latest) && full(previous) && load(latest) === load(previous);
}
