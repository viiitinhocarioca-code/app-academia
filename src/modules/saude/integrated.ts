/**
 * Minha Saúde — Fase 2: leitura integrada dos módulos existentes (sem duplicar registros).
 * Fontes oficiais: BodyAssessment/BodyMeasurement, WorkoutSession, RunningSession,
 * MealPlan/MealLog, HydrationLog/HydrationGoal, HealthDailyCheckIn, HealthSymptomRecord,
 * MedicationTreatment/MedicationApplication. Dias sem dado ficam sem valor (null): nada é estimado.
 * Nenhuma alteração corporal é atribuída ao medicamento.
 */
import { z } from "zod";
import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { BODY_METRICS_BY_CODE } from "@/modules/body-evolution/contracts";
import { HttpError } from "@/modules/tenant/guard";
import {
  MEAL_DIFFICULTY_REASONS,
  SITE_LABEL,
  SYMPTOM_CATALOG,
  type JourneyCategory,
  type JourneyEvent,
  type SiteCode,
  type SymptomCode,
} from "./contracts";

export { JOURNEY_CATEGORIES, MEAL_DIFFICULTY_REASONS } from "./contracts";
export type { JourneyCategory, JourneyEvent } from "./contracts";
type Reason = keyof typeof MEAL_DIFFICULTY_REASONS;

async function tz(studentId: string, now = new Date()) {
  const s = await db.studentProfile.findUniqueOrThrow({ where: { id: studentId }, select: { timezone: true } });
  const timezone = normalizeTimezone(s.timezone);
  return { timezone, today: formatLocalDate(now, timezone) };
}

function daysIn(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDaysToLocalDate(d, 1)) out.push(d);
  return out;
}

// ─── Evolução (Tela 05) ──────────────────────────────────────────

export async function getHealthEvolution(studentId: string, from: string, to: string) {
  const [assessments, workouts, runs, meals, hydration, checkins] = await Promise.all([
    db.bodyAssessment.findMany({
      where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } },
      orderBy: { measuredAt: "asc" },
      include: { measurements: true },
    }),
    db.workoutSession.findMany({
      where: {
        studentId,
        status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] },
        startedAt: { gte: new Date(`${addDaysToLocalDate(from, -1)}T00:00:00Z`), lte: new Date(`${addDaysToLocalDate(to, 1)}T23:59:59Z`) },
      },
      select: { id: true, startedAt: true, status: true },
    }),
    db.runningSession.findMany({
      where: { studentId, status: "COMPLETED", localDate: { gte: from, lte: to } },
      select: { localDate: true, distanceKm: true, durationSeconds: true },
    }),
    db.mealLog.count({ where: { studentId, localDate: { gte: from, lte: to }, status: { in: ["COMPLETED", "PARTIAL"] } } }),
    db.hydrationLog.groupBy({
      by: ["localDate"],
      where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } },
      _sum: { volumeMl: true },
    }),
    db.healthDailyCheckIn.findMany({
      where: { studentId, localDate: { gte: from, lte: to } },
      select: { localDate: true, wellbeing: true },
      orderBy: { localDate: "asc" },
    }),
  ]);
  const { timezone } = await tz(studentId);

  const weight = assessments.map((a) => ({
    date: a.localDate,
    value: a.weightKg,
    source: a.sourceType,
    assessmentId: a.id,
  }));
  const metricCodes = ["body_fat_pct", "fat_mass_kg", "muscle_mass_kg", "lean_mass_kg"];
  const metrics = metricCodes
    .map((code) => {
      const def = BODY_METRICS_BY_CODE.get(code);
      const points = assessments.flatMap((a) =>
        a.measurements
          .filter((m) => m.metricCode === code)
          .map((m) => ({ date: a.localDate, value: m.value, unit: m.unit, origin: m.origin, source: a.sourceType })),
      );
      return { code, label: def?.namePt ?? code, unit: def?.unit ?? "", points };
    })
    .filter((m) => m.points.length > 0);
  const workoutsInRange = workouts.filter((w) => {
    const d = formatLocalDate(w.startedAt, timezone);
    return d >= from && d <= to;
  });
  const first = weight[0] ?? null;
  const last = weight[weight.length - 1] ?? null;
  return {
    from,
    to,
    weight,
    weightSummary:
      first && last
        ? {
            initial: first.value,
            current: last.value,
            variation: Number((last.value - first.value).toFixed(2)),
            initialDate: first.date,
            currentDate: last.date,
          }
        : null,
    // Composição só aparece quando foi MEDIDA; nunca é estimada a partir do peso.
    metrics,
    complementary: {
      workouts: workoutsInRange.length,
      runs: runs.length,
      distanceKm: Number(runs.reduce((s, r) => s + r.distanceKm, 0).toFixed(2)),
      mealLogs: meals,
      hydrationDays: hydration.length,
      hydrationAvgMl:
        hydration.length > 0
          ? Math.round(hydration.reduce((s, h) => s + (h._sum.volumeMl ?? 0), 0) / hydration.length)
          : null,
      wellbeing: checkins.filter((c) => c.wellbeing !== null).map((c) => ({ date: c.localDate, value: c.wellbeing! })),
    },
  };
}

// ─── Jornada (Tela 06) ───────────────────────────────────────────

export async function getJourney(
  studentId: string,
  from: string,
  to: string,
  categories?: JourneyCategory[],
): Promise<{ events: JourneyEvent[]; counts: Record<string, number> }> {
  const want = (c: JourneyCategory) => !categories || categories.length === 0 || categories.includes(c);
  const { timezone } = await tz(studentId);
  const fromInstant = new Date(`${addDaysToLocalDate(from, -1)}T00:00:00Z`);
  const toInstant = new Date(`${addDaysToLocalDate(to, 1)}T23:59:59Z`);
  const local = (d: Date) => formatLocalDate(d, timezone);
  const hhmm = (d: Date) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, hour: "2-digit", minute: "2-digit" }).format(d);
  const events: JourneyEvent[] = [];

  if (want("TREATMENT")) {
    const [treatments, versions] = await Promise.all([
      db.medicationTreatment.findMany({ where: { studentId }, select: { id: true, productName: true, startedAt: true, endedAt: true } }),
      db.healthPrescriptionVersion.findMany({
        where: { studentId, version: { gt: 1 }, effectiveFrom: { gte: from, lte: to } },
        include: { treatment: { select: { productName: true } } },
      }),
    ]);
    for (const t of treatments) {
      const d = local(t.startedAt);
      if (d >= from && d <= to)
        events.push({ id: `t-${t.id}`, date: d, time: null, category: "TREATMENT", title: "Início do tratamento", detail: t.productName, href: `/app/saude/tratamento?id=${t.id}` });
      if (t.endedAt) {
        const e = local(t.endedAt);
        if (e >= from && e <= to)
          events.push({ id: `te-${t.id}`, date: e, time: null, category: "TREATMENT", title: "Tratamento encerrado", detail: t.productName, href: `/app/saude/tratamento?id=${t.id}` });
      }
    }
    for (const v of versions) {
      events.push({ id: `pv-${v.id}`, date: v.effectiveFrom, time: null, category: "TREATMENT", title: `Prescrição atualizada (v${v.version})`, detail: v.treatment.productName, href: `/app/saude/tratamento?id=${v.treatmentId}` });
    }
  }
  if (want("APPLICATION")) {
    const apps = await db.medicationApplication.findMany({
      where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } },
      include: { treatment: { select: { productName: true } } },
    });
    for (const a of apps)
      events.push({ id: `a-${a.id}`, date: a.localDate, time: a.localTime, category: "APPLICATION", title: "Aplicação registrada", detail: `${a.treatment.productName}${a.site && a.site !== "NOT_INFORMED" ? ` · ${SITE_LABEL[a.site as SiteCode] ?? a.site}` : ""}`, href: `/app/saude/aplicacao?id=${a.id}` });
  }
  if (want("APPOINTMENT")) {
    const appts = await db.healthAppointment.findMany({ where: { studentId, localDate: { gte: from, lte: to } } });
    for (const a of appts)
      events.push({ id: `ap-${a.id}`, date: a.localDate, time: a.localTime, category: "APPOINTMENT", title: a.title, detail: a.status === "CANCELED" ? "Cancelado" : a.professionalName, href: "/app/saude/calendario" });
  }
  if (want("BODY")) {
    const body = await db.bodyAssessment.findMany({
      where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } },
      select: { id: true, localDate: true, weightKg: true, sourceType: true, measuredAt: true },
    });
    for (const b of body)
      events.push({ id: `b-${b.id}`, date: b.localDate, time: hhmm(b.measuredAt), category: "BODY", title: b.sourceType === "PROFESSIONAL_ASSESSMENT" ? "Avaliação física" : "Pesagem", detail: `${b.weightKg.toLocaleString("pt-BR")} kg`, href: `/app/evolucao-corporal/${b.id}` });
  }
  if (want("CHECKIN")) {
    const cs = await db.healthDailyCheckIn.findMany({ where: { studentId, localDate: { gte: from, lte: to } } });
    for (const c of cs)
      events.push({ id: `c-${c.id}`, date: c.localDate, time: null, category: "CHECKIN", title: "Check-in diário", detail: c.wellbeing ? `Bem-estar ${c.wellbeing}/5` : null, href: "/app/saude/checkin" });
  }
  if (want("SYMPTOM")) {
    const ss = await db.healthSymptomRecord.findMany({ where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } } });
    for (const s of ss)
      events.push({ id: `s-${s.id}`, date: s.localDate, time: hhmm(s.occurredAt), category: "SYMPTOM", title: s.symptomCode === "NONE" ? "Nenhum sintoma relatado" : s.customLabel ?? SYMPTOM_CATALOG[s.symptomCode as SymptomCode] ?? s.symptomCode, detail: null, href: "/app/saude/sintomas" });
  }
  if (want("WORKOUT")) {
    const ws = await db.workoutSession.findMany({
      where: { studentId, status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] }, startedAt: { gte: fromInstant, lte: toInstant } },
      select: { id: true, startedAt: true, dayLabelSnapshot: true, status: true },
    });
    for (const w of ws) {
      const d = local(w.startedAt);
      if (d < from || d > to) continue;
      events.push({ id: `w-${w.id}`, date: d, time: hhmm(w.startedAt), category: "WORKOUT", title: w.status === "COMPLETED" ? "Treino concluído" : "Treino parcial", detail: w.dayLabelSnapshot, href: `/app/historico/${w.id}` });
    }
  }
  if (want("RUN")) {
    const rs = await db.runningSession.findMany({
      where: { studentId, status: "COMPLETED", localDate: { gte: from, lte: to } },
      select: { id: true, localDate: true, distanceKm: true, durationSeconds: true, startedAt: true },
    });
    for (const r of rs)
      events.push({ id: `r-${r.id}`, date: r.localDate, time: hhmm(r.startedAt), category: "RUN", title: "Corrida", detail: `${r.distanceKm.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} km · ${Math.round(r.durationSeconds / 60)} min`, href: "/app/corrida" });
  }
  if (want("MEAL")) {
    const ms = await db.mealLog.findMany({
      where: { studentId, localDate: { gte: from, lte: to }, status: { in: ["COMPLETED", "PARTIAL"] } },
      select: { id: true, localDate: true, loggedTime: true, mealTitleSnapshot: true, status: true },
    });
    for (const m of ms)
      events.push({ id: `m-${m.id}`, date: m.localDate, time: m.loggedTime, category: "MEAL", title: m.mealTitleSnapshot, detail: m.status === "PARTIAL" ? "Parcial" : "Registrada", href: "/app/alimentacao" });
  }

  events.sort((a, b) => `${b.date}${b.time ?? ""}`.localeCompare(`${a.date}${a.time ?? ""}`) || a.id.localeCompare(b.id));
  const counts: Record<string, number> = {};
  for (const e of events) counts[e.category] = (counts[e.category] ?? 0) + 1;
  return { events: events.slice(0, 500), counts };
}

// ─── Entre aplicações (Tela 15) ──────────────────────────────────

export async function getBetweenApplications(
  studentId: string,
  treatmentId: string,
  periodIndex: number,
  custom?: { from: string; to: string },
) {
  const { today } = await tz(studentId);
  const treatment = await db.medicationTreatment.findFirst({ where: { id: treatmentId, studentId } });
  if (!treatment) throw new HttpError(404, "TREATMENT_NOT_FOUND", "Tratamento não encontrado.");
  // Períodos baseados nas datas EFETIVAMENTE registradas (agenda prescrita é informação separada).
  const apps = await db.medicationApplication.findMany({
    where: { studentId, treatmentId, deletedAt: null },
    orderBy: [{ localDate: "asc" }, { localTime: "asc" }],
    select: { localDate: true },
  });
  const dates = Array.from(new Set(apps.map((a) => a.localDate)));
  const periods = dates.map((d, i) => ({
    from: d,
    to: i < dates.length - 1 ? addDaysToLocalDate(dates[i + 1], -1) : today,
    current: i === dates.length - 1,
  }));
  let range: { from: string; to: string } | null = null;
  if (custom) range = custom;
  else if (periods.length > 0) {
    const idx = Math.min(Math.max(periods.length - 1 - periodIndex, 0), periods.length - 1);
    range = { from: periods[idx].from, to: periods[idx].to > today ? today : periods[idx].to };
  }
  if (!range) return { periods: [], range: null, days: [] };
  const to = range.to > today ? today : range.to; // nunca preenche o futuro
  const [checkins, symptoms, hydration, meals, workouts, runs] = await Promise.all([
    db.healthDailyCheckIn.findMany({ where: { studentId, localDate: { gte: range.from, lte: to } } }),
    db.healthSymptomRecord.findMany({ where: { studentId, deletedAt: null, localDate: { gte: range.from, lte: to }, symptomCode: { not: "NONE" } } }),
    db.hydrationLog.groupBy({ by: ["localDate"], where: { studentId, deletedAt: null, localDate: { gte: range.from, lte: to } }, _sum: { volumeMl: true } }),
    db.mealLog.groupBy({ by: ["localDate"], where: { studentId, localDate: { gte: range.from, lte: to }, status: { in: ["COMPLETED", "PARTIAL"] } }, _count: { _all: true } }),
    db.workoutSession.findMany({ where: { studentId, status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] } }, select: { startedAt: true } }),
    db.runningSession.groupBy({ by: ["localDate"], where: { studentId, status: "COMPLETED", localDate: { gte: range.from, lte: to } }, _count: { _all: true } }),
  ]);
  const { timezone } = await tz(studentId);
  const workoutByDay = new Map<string, number>();
  for (const w of workouts) {
    const d = formatLocalDate(w.startedAt, timezone);
    if (d >= range.from && d <= to) workoutByDay.set(d, (workoutByDay.get(d) ?? 0) + 1);
  }
  const days = daysIn(range.from, to).map((date, i) => {
    const c = checkins.find((x) => x.localDate === date) ?? null;
    const sy = symptoms.filter((s) => s.localDate === date);
    return {
      date,
      dayIndex: i,
      appetite: c?.appetite ?? null,
      satiety: c?.satiety ?? null,
      energy: c?.energy ?? null,
      sleep: c?.sleep ?? null,
      wellbeing: c?.wellbeing ?? null,
      hasCheckIn: Boolean(c),
      symptoms: sy.map((s) => s.customLabel ?? SYMPTOM_CATALOG[s.symptomCode as SymptomCode] ?? s.symptomCode),
      hydrationMl: hydration.find((h) => h.localDate === date)?._sum.volumeMl ?? null,
      meals: meals.find((m) => m.localDate === date)?._count._all ?? null,
      workouts: workoutByDay.get(date) ?? null,
      runs: runs.find((r) => r.localDate === date)?._count._all ?? null,
    };
  });
  return { periods: periods.slice().reverse(), range: { from: range.from, to }, days };
}

// ─── Nutrição integrada (Tela 16) ────────────────────────────────

export const mealDifficultyInput = z.object({
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealPlanMealId: z.string().min(1).nullable(),
  mealTitle: z.string().trim().min(1).max(120),
  reasons: z.array(z.enum(Object.keys(MEAL_DIFFICULTY_REASONS) as [Reason, ...Reason[]])).min(1),
  notes: z.string().trim().max(500).nullable(),
});

export async function getNutritionIntegration(studentId: string, date: string) {
  const [plan, logs, hydration, goal, difficulties] = await Promise.all([
    db.mealPlan.findFirst({
      where: { studentId, status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
      include: { meals: { orderBy: { orderIndex: "asc" } } },
    }),
    db.mealLog.findMany({ where: { studentId, localDate: date }, orderBy: { loggedAt: "asc" } }),
    db.hydrationLog.aggregate({ where: { studentId, deletedAt: null, localDate: date }, _sum: { volumeMl: true } }),
    db.hydrationGoal.findUnique({ where: { studentId }, select: { dailyTargetMl: true } }),
    db.healthMealDifficulty.findMany({ where: { studentId, localDate: date, deletedAt: null }, orderBy: { createdAt: "desc" } }),
  ]);
  const meals = (plan?.meals ?? []).map((m) => {
    const log = logs.find((l) => l.mealPlanMealId === m.id) ?? null;
    const state = !log ? "PENDING" : log.status === "PARTIAL" || log.isPartial ? "PARTIAL" : log.status;
    return {
      id: m.id,
      title: m.title,
      slotType: m.slotType,
      scheduledTime: m.scheduledTime,
      modality: m.modality,
      state,
      difficulties: difficulties.filter((d) => d.mealPlanMealId === m.id).map((d) => ({ id: d.id, reasons: d.reasons, notes: d.notes })),
    };
  });
  // Macros só quando o nutricionista liberou a exibição ao aluno.
  let macros: { proteinGrams: number; carbsGrams: number; fatGrams: number } | null = null;
  if (plan?.showMacrosToStudent) {
    const sum = { proteinGrams: 0, carbsGrams: 0, fatGrams: 0 };
    let any = false;
    for (const l of logs) {
      const t = l.consumedTotalsJson as Record<string, number> | null;
      if (!t) continue;
      any = true;
      sum.proteinGrams += Number(t.proteinGrams ?? 0);
      sum.carbsGrams += Number(t.carbsGrams ?? t.carbohydrateGrams ?? 0);
      sum.fatGrams += Number(t.fatGrams ?? 0);
    }
    macros = any
      ? { proteinGrams: Math.round(sum.proteinGrams), carbsGrams: Math.round(sum.carbsGrams), fatGrams: Math.round(sum.fatGrams) }
      : null;
  }
  return {
    date,
    plan: plan ? { id: plan.id, name: plan.name, version: plan.version } : null,
    meals,
    counts: {
      prescribed: meals.length,
      registered: meals.filter((m) => m.state === "COMPLETED").length,
      partial: meals.filter((m) => m.state === "PARTIAL").length,
      pending: meals.filter((m) => m.state === "PENDING").length,
    },
    hydration: { totalMl: hydration._sum.volumeMl ?? 0, targetMl: goal?.dailyTargetMl ?? null },
    macros,
    otherDifficulties: difficulties.filter((d) => !d.mealPlanMealId).map((d) => ({ id: d.id, mealTitle: d.mealTitle, reasons: d.reasons, notes: d.notes })),
  };
}

export async function createMealDifficulty(studentId: string, userId: string, input: z.infer<typeof mealDifficultyInput>) {
  const { today } = await tz(studentId);
  if (input.localDate > today) throw new HttpError(400, "FUTURE_DATE", "Não é possível registrar um dia futuro.");
  let mealPlanId: string | null = null;
  if (input.mealPlanMealId) {
    const meal = await db.mealPlanMeal.findFirst({
      where: { id: input.mealPlanMealId, mealPlan: { studentId } },
      select: { mealPlanId: true },
    });
    if (!meal) throw new HttpError(404, "MEAL_NOT_FOUND", "Refeição não encontrada no seu plano.");
    mealPlanId = meal.mealPlanId;
  }
  const created = await db.$transaction(async (tx) => {
    const d = await tx.healthMealDifficulty.create({
      data: {
        studentId,
        localDate: input.localDate,
        mealPlanId,
        mealPlanMealId: input.mealPlanMealId,
        mealTitle: input.mealTitle,
        reasons: input.reasons,
        notes: input.notes,
      },
    });
    await tx.healthRecordRevision.create({
      data: { studentId, actorUserId: userId, entityType: "MEAL_DIFFICULTY", entityId: d.id, action: "CREATE", afterJson: JSON.parse(JSON.stringify(d)) },
    });
    return d;
  });
  return created.id;
}

// ─── Mapa corporal (Tela 07) ─────────────────────────────────────

export async function getSiteHistory(studentId: string, take = 30) {
  const rows = await db.medicationApplication.findMany({
    where: { studentId, deletedAt: null },
    orderBy: [{ localDate: "desc" }, { localTime: "desc" }],
    take,
    select: { id: true, localDate: true, localTime: true, site: true, siteNotes: true, treatmentId: true },
  });
  return rows.map((r) => ({ ...r, siteLabel: SITE_LABEL[r.site as SiteCode] ?? r.site }));
}
