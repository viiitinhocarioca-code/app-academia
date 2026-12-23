/**
 * Minha Saúde — Fase 6: saúde feminina (opcional), pós-tratamento e hábitos.
 * - Saúde feminina só existe se o usuário ativar; nunca é ligada pelo gênero.
 * - Estimativas de ciclo são rotuladas como estimativa; não servem como contracepção
 *   nem confirmam ovulação. Nenhum diagnóstico hormonal ou recomendação.
 * - Sono, energia e apetite vêm do check-in diário (sem preencher duas vezes).
 * - Pós-tratamento registra motivo e responsável; nunca sugere interromper ou reduzir dose.
 * - Hábitos: metas configuráveis, pausa e dia de descanso; sem penalização.
 */
import { z } from "zod";
import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, getWeekDateRange, normalizeTimezone } from "@/lib/timezone";
import { HttpError } from "@/modules/tenant/guard";
import { END_REASONS, FEMALE_SYMPTOMS, HABIT_KINDS, LIFE_STAGES, LOCAL_DATE } from "./contracts";
export { END_REASONS, FEMALE_SYMPTOMS, HABIT_KINDS, LIFE_STAGES } from "./contracts";
type FemaleSymptom = keyof typeof FEMALE_SYMPTOMS;
type HabitKind = keyof typeof HABIT_KINDS;
import { getHealthEvolution } from "./integrated";

async function today(studentId: string) {
  const s = await db.studentProfile.findUniqueOrThrow({ where: { id: studentId }, select: { timezone: true } });
  const tz = normalizeTimezone(s.timezone);
  return { tz, today: formatLocalDate(new Date(), tz) };
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

// ─── Saúde feminina ──────────────────────────────────────────────

export const cycleInput = z
  .object({
    startDate: LOCAL_DATE,
    endDate: LOCAL_DATE.nullable(),
    flow: z.enum(["LIGHT", "MODERATE", "HEAVY"]).nullable(),
    notes: z.string().trim().max(500).nullable(),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, { message: "O término precisa ser depois do início.", path: ["endDate"] });

export const femaleLogInput = z.object({
  localDate: LOCAL_DATE,
  symptoms: z.array(z.enum(Object.keys(FEMALE_SYMPTOMS) as [FemaleSymptom, ...FemaleSymptom[]])),
  mood: z.number().int().min(1).max(5).nullable(),
  notes: z.string().trim().max(500).nullable(),
});

export async function setFemaleHealth(studentId: string, enabled: boolean, lifeStage: keyof typeof LIFE_STAGES | null) {
  await db.healthProfile.upsert({
    where: { studentId },
    create: { studentId, femaleHealthEnabled: enabled, lifeStage },
    update: { femaleHealthEnabled: enabled, lifeStage },
  });
}

async function requireFemaleEnabled(studentId: string) {
  const p = await db.healthProfile.findUnique({ where: { studentId } });
  if (!p?.femaleHealthEnabled) throw new HttpError(409, "FEMALE_HEALTH_DISABLED", "Ative a saúde feminina no seu perfil para usar este recurso.");
  return p;
}

/** Estimativa simples (média dos intervalos entre inícios). Só com 3+ ciclos e intervalos plausíveis. */
export function estimateNextStart(starts: string[]): { date: string; basedOn: number; averageDays: number } | null {
  const sorted = [...new Set(starts)].sort();
  if (sorted.length < 3) return null;
  const intervals: number[] = [];
  for (let i = 1; i < sorted.length; i++) intervals.push(daysBetween(sorted[i - 1], sorted[i]));
  const recent = intervals.slice(-6).filter((d) => d >= 15 && d <= 60);
  if (recent.length < 2) return null;
  const avg = Math.round(recent.reduce((s, d) => s + d, 0) / recent.length);
  return { date: addDaysToLocalDate(sorted[sorted.length - 1], avg), basedOn: recent.length, averageDays: avg };
}

export async function getFemaleHealth(studentId: string, from: string, to: string) {
  const profile = await db.healthProfile.findUnique({ where: { studentId } });
  if (!profile?.femaleHealthEnabled) return { enabled: false, lifeStage: profile?.lifeStage ?? null };
  const [cycles, logs, checkins] = await Promise.all([
    db.healthCycleEntry.findMany({ where: { studentId, deletedAt: null }, orderBy: { startDate: "desc" }, take: 24 }),
    db.healthFemaleLog.findMany({ where: { studentId, localDate: { gte: from, lte: to } }, orderBy: { localDate: "asc" } }),
    db.healthDailyCheckIn.findMany({ where: { studentId, localDate: { gte: from, lte: to } }, select: { localDate: true, sleep: true, energy: true, appetite: true, wellbeing: true } }),
  ]);
  const estimate = profile.lifeStage === "MENOPAUSE" ? null : estimateNextStart(cycles.map((c) => c.startDate));
  return {
    enabled: true,
    lifeStage: profile.lifeStage,
    cycles: cycles.map((c) => ({ id: c.id, startDate: c.startDate, endDate: c.endDate, flow: c.flow, notes: c.notes, durationDays: c.endDate ? daysBetween(c.startDate, c.endDate) + 1 : null })),
    logs: logs.map((l) => ({ id: l.id, localDate: l.localDate, symptoms: l.symptoms, mood: l.mood, notes: l.notes })),
    checkins,
    estimate: estimate
      ? { ...estimate, notice: "Estimativa baseada nos seus registros. Ciclos variam: não use como método contraceptivo nem como confirmação de ovulação." }
      : null,
  };
}

export async function saveCycle(studentId: string, userId: string, input: z.infer<typeof cycleInput>, id?: string) {
  await requireFemaleEnabled(studentId);
  const { today: t } = await today(studentId);
  if (input.startDate > t) throw new HttpError(400, "FUTURE_DATE", "Registre apenas datas que já aconteceram.");
  const before = id ? await db.healthCycleEntry.findFirst({ where: { id, studentId, deletedAt: null } }) : null;
  if (id && !before) throw new HttpError(404, "CYCLE_NOT_FOUND", "Registro não encontrado.");
  const row = id ? await db.healthCycleEntry.update({ where: { id }, data: input }) : await db.healthCycleEntry.create({ data: { studentId, ...input } });
  await db.healthRecordRevision.create({
    data: { studentId, actorUserId: userId, entityType: "CYCLE", entityId: row.id, action: id ? "UPDATE" : "CREATE", beforeJson: before ? JSON.parse(JSON.stringify(before)) : undefined, afterJson: JSON.parse(JSON.stringify(row)) },
  });
  return row.id;
}

export async function deleteCycle(studentId: string, userId: string, id: string) {
  const before = await db.healthCycleEntry.findFirst({ where: { id, studentId, deletedAt: null } });
  if (!before) throw new HttpError(404, "CYCLE_NOT_FOUND", "Registro não encontrado.");
  await db.healthCycleEntry.update({ where: { id }, data: { deletedAt: new Date() } });
  await db.healthRecordRevision.create({ data: { studentId, actorUserId: userId, entityType: "CYCLE", entityId: id, action: "DELETE", beforeJson: JSON.parse(JSON.stringify(before)) } });
}

export async function saveFemaleLog(studentId: string, userId: string, input: z.infer<typeof femaleLogInput>) {
  await requireFemaleEnabled(studentId);
  const { today: t } = await today(studentId);
  if (input.localDate > t) throw new HttpError(400, "FUTURE_DATE", "Não é possível registrar um dia futuro.");
  const before = await db.healthFemaleLog.findUnique({ where: { studentId_localDate: { studentId, localDate: input.localDate } } });
  const row = await db.healthFemaleLog.upsert({
    where: { studentId_localDate: { studentId, localDate: input.localDate } },
    create: { studentId, ...input },
    update: { symptoms: input.symptoms, mood: input.mood, notes: input.notes },
  });
  await db.healthRecordRevision.create({
    data: { studentId, actorUserId: userId, entityType: "FEMALE_LOG", entityId: row.id, action: before ? "UPDATE" : "CREATE", beforeJson: before ? JSON.parse(JSON.stringify(before)) : undefined, afterJson: JSON.parse(JSON.stringify(row)) },
  });
}

/** Linha do tempo diária: registros femininos ao lado de treino, corrida, alimentação, água e bem-estar. */
export async function femaleCombinedTimeline(studentId: string, from: string, to: string) {
  await requireFemaleEnabled(studentId);
  const { tz } = await today(studentId);
  const [logs, cycles, checkins, workouts, runs, meals, water, difficulties] = await Promise.all([
    db.healthFemaleLog.findMany({ where: { studentId, localDate: { gte: from, lte: to } } }),
    db.healthCycleEntry.findMany({ where: { studentId, deletedAt: null } }),
    db.healthDailyCheckIn.findMany({ where: { studentId, localDate: { gte: from, lte: to } } }),
    db.workoutSession.findMany({ where: { studentId, status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] }, startedAt: { gte: new Date(`${addDaysToLocalDate(from, -1)}T00:00:00Z`) } }, select: { startedAt: true, totalVolumeKg: true, feedback: { select: { perceivedEffort: true } } } }),
    db.runningSession.findMany({ where: { studentId, status: "COMPLETED", localDate: { gte: from, lte: to } }, select: { localDate: true, distanceKm: true, durationSeconds: true, movingDurationSeconds: true, rpe: true } }),
    db.mealLog.groupBy({ by: ["localDate"], where: { studentId, localDate: { gte: from, lte: to }, status: { in: ["COMPLETED", "PARTIAL"] } }, _count: { _all: true } }),
    db.hydrationLog.groupBy({ by: ["localDate"], where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } }, _sum: { volumeMl: true } }),
    db.healthMealDifficulty.groupBy({ by: ["localDate"], where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } }, _count: { _all: true } }),
  ]);
  const days = [];
  for (let d = from; d <= to && days.length < 120; d = addDaysToLocalDate(d, 1)) {
    const inPeriod = cycles.some((c) => c.startDate <= d && (c.endDate ? d <= c.endDate : d === c.startDate));
    const w = workouts.filter((x) => formatLocalDate(x.startedAt, tz) === d);
    const r = runs.filter((x) => x.localDate === d);
    const c = checkins.find((x) => x.localDate === d);
    const l = logs.find((x) => x.localDate === d);
    days.push({
      date: d,
      menstruation: inPeriod,
      symptoms: l?.symptoms ?? [],
      mood: l?.mood ?? null,
      sleep: c?.sleep ?? null,
      energy: c?.energy ?? null,
      appetite: c?.appetite ?? null,
      satiety: c?.satiety ?? null,
      wellbeing: c?.wellbeing ?? null,
      workouts: w.length || null,
      effort: w.map((x) => x.feedback?.perceivedEffort).filter((v): v is number => typeof v === "number")[0] ?? r.map((x) => x.rpe).filter((v): v is number => v !== null)[0] ?? null,
      runKm: r.length ? Number(r.reduce((s, x) => s + x.distanceKm, 0).toFixed(2)) : null,
      meals: meals.find((m) => m.localDate === d)?._count._all ?? null,
      waterMl: water.find((m) => m.localDate === d)?._sum.volumeMl ?? null,
      mealDifficulties: difficulties.find((m) => m.localDate === d)?._count._all ?? null,
      rest: w.length === 0 && r.length === 0,
    });
  }
  return { days, notice: "Visão cronológica descritiva. O app não ajusta treino nem dieta pela fase do ciclo." };
}

// ─── Pós-tratamento ──────────────────────────────────────────────

/** Encerra registrando motivo e responsável. O histórico nunca é apagado. */
export async function endTreatmentWithReason(studentId: string, userId: string, treatmentId: string, reason: keyof typeof END_REASONS, endedByName: string | null) {
  const t = await db.medicationTreatment.findFirst({ where: { id: treatmentId, studentId } });
  if (!t) throw new HttpError(404, "TREATMENT_NOT_FOUND", "Tratamento não encontrado.");
  const after = await db.medicationTreatment.update({
    where: { id: treatmentId },
    data: { active: false, endedAt: t.endedAt ?? new Date(), pausedAt: null, endReason: `${reason}${endedByName ? `|${endedByName.slice(0, 120)}` : ""}`, endedByUserId: userId },
  });
  await db.healthRecordRevision.create({
    data: { studentId, actorUserId: userId, entityType: "TREATMENT", entityId: treatmentId, action: "UPDATE", beforeJson: JSON.parse(JSON.stringify(t)), afterJson: JSON.parse(JSON.stringify(after)) },
  });
}

export async function getPostTreatment(studentId: string) {
  const { today: t } = await today(studentId);
  const ended = await db.medicationTreatment.findMany({ where: { studentId, OR: [{ active: false }, { endedAt: { not: null } }] }, orderBy: { endedAt: "desc" } });
  const items = [];
  for (const tr of ended) {
    const endDate = tr.endedAt ? formatLocalDate(tr.endedAt) : null;
    const [reason, who] = (tr.endReason ?? "").split("|");
    const since = endDate ?? t;
    const [evo, appts, checkins, programs] = await Promise.all([
      getHealthEvolution(studentId, since, t),
      db.healthAppointment.count({ where: { studentId, localDate: { gte: since } } }),
      db.healthDailyCheckIn.findMany({ where: { studentId, localDate: { gte: since, lte: t } }, select: { sleep: true, energy: true, appetite: true, wellbeing: true } }),
      db.healthCareProgram.findMany({ where: { studentId, kind: "MAINTENANCE", isTemplate: false }, select: { id: true, name: true, status: true } }),
    ]);
    const avg = (k: "sleep" | "energy" | "appetite" | "wellbeing") => {
      const v = checkins.map((c) => c[k]).filter((x): x is number => x !== null);
      return v.length ? Number((v.reduce((s, x) => s + x, 0) / v.length).toFixed(1)) : null;
    };
    items.push({
      id: tr.id,
      medicationName: tr.productName,
      endDate,
      reason: END_REASONS[reason as keyof typeof END_REASONS] ?? (reason || "Não informado"),
      responsible: who || tr.prescriber || null,
      daysSince: endDate ? daysBetween(endDate, t) : null,
      followUp: {
        appointments: appts,
        weight: evo.weightSummary,
        workouts: evo.complementary.workouts,
        runs: evo.complementary.runs,
        meals: evo.complementary.mealLogs,
        hydrationAvgMl: evo.complementary.hydrationAvgMl,
        sleepAvg: avg("sleep"),
        energyAvg: avg("energy"),
        appetiteAvg: avg("appetite"),
        wellbeingAvg: avg("wellbeing"),
      },
      maintenancePrograms: programs,
    });
  }
  return { items, notice: "Acompanhamento descritivo. O app não sugere interromper, reduzir ou retomar medicamentos." };
}

// ─── Hábitos ─────────────────────────────────────────────────────

export const habitInput = z.object({
  name: z.string().trim().min(2).max(80),
  kind: z.enum(Object.keys(HABIT_KINDS) as [HabitKind, ...HabitKind[]]),
  targetPerWeek: z.number().int().min(1).max(7),
});

/** Para hábitos ligados a módulos do app, o "feito" vem dos registros reais. */
async function autoDone(studentId: string, kind: HabitKind, dates: string[], tz: string): Promise<Set<string>> {
  const [from, to] = [dates[0], dates[dates.length - 1]];
  const set = new Set<string>();
  if (kind === "HYDRATION") (await db.hydrationLog.groupBy({ by: ["localDate"], where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } } })).forEach((r) => set.add(r.localDate));
  if (kind === "MEALS") (await db.mealLog.groupBy({ by: ["localDate"], where: { studentId, localDate: { gte: from, lte: to }, status: { in: ["COMPLETED", "PARTIAL"] } } })).forEach((r) => set.add(r.localDate));
  if (kind === "ACTIVITY") {
    (await db.runningSession.findMany({ where: { studentId, status: "COMPLETED", localDate: { gte: from, lte: to } }, select: { localDate: true } })).forEach((r) => set.add(r.localDate));
    (await db.workoutSession.findMany({ where: { studentId, status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] }, startedAt: { gte: new Date(`${addDaysToLocalDate(from, -1)}T00:00:00Z`) } }, select: { startedAt: true } })).forEach((w) => set.add(formatLocalDate(w.startedAt, tz)));
  }
  if (kind === "SLEEP") (await db.healthDailyCheckIn.findMany({ where: { studentId, localDate: { gte: from, lte: to }, sleep: { not: null } }, select: { localDate: true } })).forEach((r) => set.add(r.localDate));
  return set;
}

export async function getHabits(studentId: string) {
  const { tz, today: t } = await today(studentId);
  const week = getWeekDateRange(t).dates;
  const habits = await db.healthHabit.findMany({ where: { studentId, archivedAt: null }, orderBy: { createdAt: "asc" }, include: { logs: { where: { localDate: { gte: week[0], lte: week[6] } } } } });
  const out = [];
  for (const h of habits) {
    const auto = h.kind === "CUSTOM" || h.kind === "WALK" || h.kind === "REST" ? new Set<string>() : await autoDone(studentId, h.kind as HabitKind, week, tz);
    const days = week.map((d) => {
      const log = h.logs.find((l) => l.localDate === d);
      return { date: d, status: log?.status ?? (auto.has(d) ? "DONE" : null), auto: !log && auto.has(d), future: d > t };
    });
    const done = days.filter((d) => d.status === "DONE").length;
    out.push({
      id: h.id,
      name: h.name,
      kind: h.kind,
      kindLabel: HABIT_KINDS[h.kind as HabitKind] ?? h.kind,
      targetPerWeek: h.targetPerWeek,
      paused: Boolean(h.pausedAt),
      days,
      done,
      // Mensagem sempre positiva; nada de "falhou" ou punições.
      message: h.pausedAt ? "Meta pausada. Retome quando quiser." : done >= h.targetPerWeek ? "Meta da semana alcançada. Muito bem!" : done > 0 ? `${done} de ${h.targetPerWeek} nesta semana. Cada registro conta.` : "Semana nova, comece quando fizer sentido para você.",
    });
  }
  return { today: t, week, habits: out };
}

export async function createHabit(studentId: string, input: z.infer<typeof habitInput>) {
  const count = await db.healthHabit.count({ where: { studentId, archivedAt: null } });
  if (count >= 20) throw new HttpError(400, "HABIT_LIMIT", "Limite de 20 hábitos ativos.");
  return (await db.healthHabit.create({ data: { studentId, ...input } })).id;
}

export async function updateHabit(studentId: string, id: string, patch: { paused?: boolean; archived?: boolean; targetPerWeek?: number }) {
  const h = await db.healthHabit.findFirst({ where: { id, studentId } });
  if (!h) throw new HttpError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
  await db.healthHabit.update({
    where: { id },
    data: {
      ...(patch.paused !== undefined ? { pausedAt: patch.paused ? new Date() : null } : {}),
      ...(patch.archived ? { archivedAt: new Date() } : {}),
      ...(patch.targetPerWeek ? { targetPerWeek: patch.targetPerWeek } : {}),
    },
  });
}

/** Marca um dia como feito, descanso ou limpa. Futuro não é permitido. */
export async function logHabit(studentId: string, habitId: string, localDate: string, status: "DONE" | "REST" | null) {
  const { today: t } = await today(studentId);
  if (localDate > t) throw new HttpError(400, "FUTURE_DATE", "Não é possível marcar um dia futuro.");
  const h = await db.healthHabit.findFirst({ where: { id: habitId, studentId, archivedAt: null } });
  if (!h) throw new HttpError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
  if (status === null) await db.healthHabitLog.deleteMany({ where: { habitId, localDate } });
  else
    await db.healthHabitLog.upsert({
      where: { habitId_localDate: { habitId, localDate } },
      create: { habitId, studentId, localDate, status },
      update: { status },
    });
}
