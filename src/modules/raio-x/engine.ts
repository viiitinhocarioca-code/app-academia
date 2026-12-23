/**
 * Raio-X do Aluno — regras determinísticas, sem IA e sem diagnóstico.
 * Compara as últimas 4 semanas com as 4 anteriores.
 * Os limites abaixo são ponto de partida e exigem validação de personal e nutricionista.
 */
export const RAIO_X_LIMITS = {
  windowDays: 28,
  strengthDropPct: 5,
  strengthMinExercises: 2,
  strengthMinSessions: 2,
  strengthMaxReps: 15,
  proteinTolerancePct: 10,
  proteinBadDaysPct: 50,
  proteinMinDays: 7,
  mealCoveragePct: 75,
  runningIncreasePct: 30,
  runningMinPreviousKm: 5,
  runningMinPreviousRuns: 2,
  sleepMinHours: 6,
  sleepMinCheckIns: 7,
  weightMinReadings: 3,
  weightMinSpanDays: 14,
  handledDays: 14,
  alarmWeeklyLossPct: 0.3,
  followUpMinDays: 14,
  followUpMaxDays: 90,
  followUpChangePct: 3,
} as const;

export const RAIO_X_RULES = ["STRENGTH", "PROTEIN", "RUNNING", "SLEEP", "WEIGHT"] as const;
export type RaioXRuleKey = (typeof RAIO_X_RULES)[number];
export type RaioXStatus = "ALERT" | "HANDLED" | "OK" | "INSUFFICIENT" | "NOT_SHARED";
export type RaioXRole = "TRAINER" | "NUTRITIONIST";

export interface RaioXRule {
  key: RaioXRuleKey;
  title: string;
  status: RaioXStatus;
  detail: string;
  owners: RaioXRole[];
}

export interface StrengthSession {
  date: string;
  exercises: Array<{
    key: string;
    name: string;
    sets: Array<{ loadKg: number; reps: number }>;
  }>;
}
export interface ProteinDay {
  loggedMeals: number;
  plannedMeals: number;
  complete: boolean;
  proteinGrams: number;
}

/** `null` em um bloco = o aluno não liberou esse dado para quem está vendo. */
export interface RaioXInput {
  currentStart: string;
  strength: StrengthSession[] | null;
  protein: { targetGrams: number | null; days: ProteinDay[] } | null;
  running: Array<{ date: string; distanceKm: number }> | null;
  sleepHours: number[] | null;
  weight: {
    maxWeeklyLossPct: number | null;
    readings: Array<{ date: string; weightKg: number }>;
  } | null;
}

const L = RAIO_X_LIMITS;
const fmt = (n: number, digits = 1) =>
  n.toLocaleString("pt-BR", { maximumFractionDigits: digits });

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Epley: ajusta a carga pelas repetições, para 40 kg x 12 não parecer pior que 42 kg x 8. */
export function estimateStrength(loadKg: number, reps: number): number {
  return reps <= 1 ? loadKg : loadKg * (1 + reps / 30);
}

type Verdict = Pick<RaioXRule, "status" | "detail">;
const insufficient = (detail: string): Verdict => ({ status: "INSUFFICIENT", detail });

export function evaluateStrength(sessions: StrengthSession[], currentStart: string): Verdict {
  const byExercise = new Map<string, { name: string; before: number[]; now: number[] }>();
  for (const session of sessions) {
    for (const ex of session.exercises) {
      const valid = ex.sets.filter(
        (s) => s.loadKg > 0 && s.reps >= 1 && s.reps <= L.strengthMaxReps,
      );
      if (valid.length === 0) continue;
      const best = Math.max(...valid.map((s) => estimateStrength(s.loadKg, s.reps)));
      const entry = byExercise.get(ex.key) ?? { name: ex.name, before: [], now: [] };
      (session.date >= currentStart ? entry.now : entry.before).push(best);
      byExercise.set(ex.key, entry);
    }
  }
  const comparable = [...byExercise.values()].filter(
    (e) => e.before.length >= L.strengthMinSessions && e.now.length >= L.strengthMinSessions,
  );
  if (comparable.length < L.strengthMinExercises) {
    return insufficient(
      `É preciso ter pelo menos ${L.strengthMinExercises} exercícios repetidos nos dois períodos.`,
    );
  }
  const dropped = comparable
    .map((e) => {
      const before = median(e.before);
      return { name: e.name, pct: ((median(e.now) - before) / before) * 100 };
    })
    .filter((e) => e.pct <= -L.strengthDropPct)
    .sort((a, b) => a.pct - b.pct);
  if (dropped.length >= L.strengthMinExercises) {
    const names = dropped
      .slice(0, 3)
      .map((d) => `${d.name} (${fmt(d.pct, 0)}%)`)
      .join(", ");
    return {
      status: "ALERT",
      detail: `Caiu em ${dropped.length} de ${comparable.length} exercícios: ${names}.`,
    };
  }
  return {
    status: "OK",
    detail: `Mantida ou maior em ${comparable.length - dropped.length} de ${comparable.length} exercícios.`,
  };
}

export function evaluateProtein(input: NonNullable<RaioXInput["protein"]>): Verdict {
  const target = input.targetGrams;
  if (!target) return insufficient("O nutricionista ainda não definiu a meta de proteína.");
  // Dia com poucas refeições registradas não prova que a pessoa comeu pouco.
  const usable = input.days.filter(
    (d) => d.complete && d.loggedMeals * 100 >= Math.max(1, d.plannedMeals) * L.mealCoveragePct,
  );
  if (usable.length < L.proteinMinDays) {
    return insufficient(
      `Só ${usable.length} dia(s) com registro completo. São necessários ${L.proteinMinDays}.`,
    );
  }
  const floor = target * (1 - L.proteinTolerancePct / 100);
  const below = usable.filter((d) => d.proteinGrams < floor).length;
  return {
    status: (below / usable.length) * 100 >= L.proteinBadDaysPct ? "ALERT" : "OK",
    detail: `Abaixo da meta de ${fmt(target, 0)} g em ${below} de ${usable.length} dias com registro completo.`,
  };
}

export function evaluateRunning(
  runs: NonNullable<RaioXInput["running"]>,
  currentStart: string,
): Verdict {
  const sum = (list: typeof runs) => list.reduce((acc, r) => acc + r.distanceKm, 0);
  const now = runs.filter((r) => r.date >= currentStart);
  const before = runs.filter((r) => r.date < currentStart);
  const nowKm = sum(now);
  const beforeKm = sum(before);
  if (before.length < L.runningMinPreviousRuns || beforeKm < L.runningMinPreviousKm) {
    return insufficient("Poucas corridas no período anterior para comparar.");
  }
  const pct = ((nowKm - beforeKm) / beforeKm) * 100;
  return {
    status: pct >= L.runningIncreasePct ? "ALERT" : "OK",
    detail: `${fmt(nowKm)} km em 4 semanas, contra ${fmt(beforeKm)} km antes (${pct >= 0 ? "+" : ""}${fmt(pct, 0)}%).`,
  };
}

export function evaluateSleep(hours: number[]): Verdict {
  if (hours.length < L.sleepMinCheckIns) {
    return insufficient(
      `Só ${hours.length} check-in(s) com sono. São necessários ${L.sleepMinCheckIns}.`,
    );
  }
  const avg = hours.reduce((a, b) => a + b, 0) / hours.length;
  return {
    status: avg < L.sleepMinHours ? "ALERT" : "OK",
    detail: `Média de ${fmt(avg)} h por noite em ${hours.length} check-ins.`,
  };
}

/** Tendência do peso em % por semana (regressão linear), ou null se faltarem pesagens. */
export function weeklyWeightChange(readings: Array<{ date: string; weightKg: number }>): number | null {
  const day = (date: string) => Date.parse(`${date}T12:00:00Z`) / 86_400_000;
  const r = [...readings].sort((a, b) => a.date.localeCompare(b.date));
  const span = r.length > 1 ? day(r[r.length - 1].date) - day(r[0].date) : 0;
  if (r.length < L.weightMinReadings || span < L.weightMinSpanDays) return null;
  const xs = r.map((p) => day(p.date));
  const mx = xs.reduce((a, b) => a + b, 0) / r.length;
  const my = r.reduce((a, p) => a + p.weightKg, 0) / r.length;
  const slope =
    r.reduce((a, p, i) => a + (xs[i] - mx) * (p.weightKg - my), 0) /
    xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  return ((slope * 7) / my) * 100;
}

/** Alarme de força: o peso está caindo e a força caiu junto. */
export function isStrengthAlarm(
  rules: Array<Pick<RaioXRule, "key" | "status">>,
  readings: Array<{ date: string; weightKg: number }> | null,
): boolean {
  const strength = rules.find((r) => r.key === "STRENGTH")?.status;
  if ((strength !== "ALERT" && strength !== "HANDLED") || !readings) return false;
  const weekly = weeklyWeightChange(readings);
  return weekly !== null && weekly <= -L.alarmWeeklyLossPct;
}

export function evaluateWeight(input: NonNullable<RaioXInput["weight"]>): Verdict {
  if (!input.maxWeeklyLossPct) {
    return insufficient("O nutricionista ainda não definiu o limite de perda por semana.");
  }
  // Tendência, para uma pesagem isolada não disparar alerta.
  const weeklyPct = weeklyWeightChange(input.readings);
  if (weeklyPct === null) {
    return insufficient(
      `São necessárias ${L.weightMinReadings} pesagens em pelo menos ${L.weightMinSpanDays} dias.`,
    );
  }
  const limit = `limite de ${fmt(input.maxWeeklyLossPct)}%`;
  if (weeklyPct >= -0.05) return { status: "OK", detail: `Sem perda de peso no período (${limit}).` };
  return {
    status: -weeklyPct > input.maxWeeklyLossPct ? "ALERT" : "OK",
    detail: `Perda média de ${fmt(-weeklyPct)}% por semana (${limit}).`,
  };
}

export type FollowUpStatus = "WAITING" | "INSUFFICIENT" | "IMPROVED" | "STABLE" | "DECLINED";
export interface StrengthFollowUp {
  status: FollowUpStatus;
  detail: string;
  /** Força média por semana; 100 = média das 4 semanas antes do ajuste. Semana 0 começa no ajuste. */
  weeks: Array<{ week: number; index: number }>;
}

/** Antes e depois da força em torno de um ajuste. Mostra coincidência no tempo, não prova de causa. */
export function evaluateStrengthFollowUp(
  sessions: StrengthSession[],
  adjustedOn: string,
  today: string,
): StrengthFollowUp {
  const day = (date: string) => Math.round(Date.parse(`${date}T12:00:00Z`) / 86_400_000);
  const start = day(adjustedOn);
  const elapsed = day(today) - start;
  if (elapsed < L.followUpMinDays) {
    const left = L.followUpMinDays - elapsed;
    return {
      status: "WAITING",
      detail: `Acompanhando a força. O primeiro resultado sai em ${left} ${left === 1 ? "dia" : "dias"}.`,
      weeks: [],
    };
  }
  const byExercise = new Map<string, Array<{ offset: number; value: number }>>();
  for (const session of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    const offset = day(session.date) - start;
    if (offset < -L.windowDays) continue;
    for (const ex of session.exercises) {
      const valid = ex.sets.filter(
        (s) => s.loadKg > 0 && s.reps >= 1 && s.reps <= L.strengthMaxReps,
      );
      if (valid.length === 0) continue;
      const list = byExercise.get(ex.key) ?? [];
      list.push({ offset, value: Math.max(...valid.map((s) => estimateStrength(s.loadKg, s.reps))) });
      byExercise.set(ex.key, list);
    }
  }
  const changes: number[] = [];
  const weekly = new Map<number, number[]>();
  for (const points of byExercise.values()) {
    const before = points.filter((p) => p.offset < 0);
    const after = points.filter((p) => p.offset > 0);
    if (before.length < L.strengthMinSessions || after.length < L.strengthMinSessions) continue;
    const base = median(before.map((p) => p.value));
    const recent = median(after.slice(-L.strengthMinSessions).map((p) => p.value));
    changes.push((recent / base - 1) * 100);
    for (const p of points) {
      const week = Math.floor(p.offset / 7);
      weekly.set(week, [...(weekly.get(week) ?? []), (p.value / base) * 100]);
    }
  }
  if (changes.length < L.strengthMinExercises) {
    return {
      status: "INSUFFICIENT",
      detail: `Faltam treinos para comparar pelo menos ${L.strengthMinExercises} exercícios antes e depois.`,
      weeks: [],
    };
  }
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const pct = mean(changes);
  const weeksElapsed = Math.floor(elapsed / 7);
  const scope = `em ${weeksElapsed} semanas, na média de ${changes.length} exercícios`;
  const status =
    pct >= L.followUpChangePct ? "IMPROVED" : pct <= -L.followUpChangePct ? "DECLINED" : "STABLE";
  return {
    status,
    detail:
      status === "IMPROVED"
        ? `A força subiu ${fmt(pct, 0)}% ${scope}.`
        : status === "DECLINED"
          ? `A força caiu ${fmt(-pct, 0)}% ${scope}. Vale rever o ajuste.`
          : `A força ficou estável ${scope}.`,
    weeks: [...weekly.entries()]
      .sort(([a], [b]) => a - b)
      .map(([week, values]) => ({ week, index: Math.round(mean(values) * 10) / 10 })),
  };
}

const META: Record<RaioXRuleKey, { title: string; owners: RaioXRole[]; cause: string }> = {
  STRENGTH: { title: "Força", owners: ["TRAINER"], cause: "queda de força" },
  PROTEIN: { title: "Proteína", owners: ["NUTRITIONIST"], cause: "proteína abaixo da meta" },
  RUNNING: { title: "Corrida", owners: ["TRAINER"], cause: "aumento no volume de corrida" },
  SLEEP: { title: "Sono", owners: ["TRAINER", "NUTRITIONIST"], cause: "sono curto" },
  WEIGHT: { title: "Peso", owners: ["TRAINER", "NUTRITIONIST"], cause: "perda de peso rápida" },
};

export function buildRaioXRules(input: RaioXInput): RaioXRule[] {
  const verdicts: Record<RaioXRuleKey, Verdict | null> = {
    STRENGTH: input.strength && evaluateStrength(input.strength, input.currentStart),
    PROTEIN: input.protein && evaluateProtein(input.protein),
    RUNNING: input.running && evaluateRunning(input.running, input.currentStart),
    SLEEP: input.sleepHours && evaluateSleep(input.sleepHours),
    WEIGHT: input.weight && evaluateWeight(input.weight),
  };
  return RAIO_X_RULES.map((key) => ({
    key,
    title: META[key].title,
    owners: META[key].owners,
    ...(verdicts[key] ?? { status: "NOT_SHARED", detail: "O aluno ainda não liberou este dado." }),
  }));
}

function joinPt(items: string[]): string {
  return items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

export function summarizeRaioX(rules: RaioXRule[]): string {
  const active = (r: RaioXRule) => r.status === "ALERT" || r.status === "HANDLED";
  const strength = rules.find((r) => r.key === "STRENGTH")!;
  const others = joinPt(
    rules.filter((r) => r.key !== "STRENGTH" && active(r)).map((r) => META[r.key].cause),
  );
  if (active(strength)) {
    return others
      ? `A força caiu. Possíveis causas: ${others}.`
      : "A força caiu, sem causa aparente nos dados disponíveis.";
  }
  if (others) {
    return strength.status === "OK"
      ? `Força mantida. Pontos de atenção: ${others}.`
      : `Pontos de atenção: ${others}.`;
  }
  return rules.some((r) => r.status === "OK")
    ? "Nenhum ponto de atenção nos dados disponíveis."
    : "Ainda não há dados suficientes para analisar.";
}
