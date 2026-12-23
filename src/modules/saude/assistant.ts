/**
 * Assistente de acompanhamento (Fase 5). O resumo é sempre montado pelo app a partir de
 * registros reais (determinístico). A IA, quando ligada e consentida, só reescreve esses
 * fatos — recebe os números, nunca nome ou documento — e a resposta é validada.
 */
import type { SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { HttpError } from "@/modules/tenant/guard";
import { requireAnyLink, type ProCategory } from "./access";
import { aiAvailability, runAi } from "./ai";
import { getCalendar } from "./service";

export interface Fact {
  key: string;
  label: string;
  value: number | string;
  source: string;
}

async function localRange(studentId: string, period: "week" | "month") {
  const s = await db.studentProfile.findUniqueOrThrow({ where: { id: studentId }, select: { timezone: true } });
  const tz = normalizeTimezone(s.timezone);
  const to = formatLocalDate(new Date(), tz);
  const from = addDaysToLocalDate(to, period === "week" ? -6 : -29);
  return { from, to, tz };
}

/** Fatos do período. Com `allowed`, só categorias autorizadas entram (visão profissional). */
export async function buildFacts(studentId: string, from: string, to: string, allowed?: Set<ProCategory>) {
  const can = (c: ProCategory) => !allowed || allowed.has(c);
  const s = await db.studentProfile.findUniqueOrThrow({ where: { id: studentId }, select: { timezone: true } });
  const tz = normalizeTimezone(s.timezone);
  const days: string[] = [];
  for (let d = from; d <= to; d = addDaysToLocalDate(d, 1)) days.push(d);
  const facts: Fact[] = [];
  const missing: string[] = [];

  if (can("TRAINING")) {
    const ws = await db.workoutSession.findMany({
      where: { studentId, status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] }, startedAt: { gte: new Date(`${addDaysToLocalDate(from, -1)}T00:00:00Z`) } },
      select: { startedAt: true },
    });
    facts.push({ key: "workouts", label: "treinos", value: ws.filter((w) => { const d = formatLocalDate(w.startedAt, tz); return d >= from && d <= to; }).length, source: "/app/historico" });
  }
  if (can("RUNNING")) {
    const n = await db.runningSession.count({ where: { studentId, status: "COMPLETED", localDate: { gte: from, lte: to } } });
    facts.push({ key: "runs", label: "corridas", value: n, source: "/app/corrida" });
  }
  if (can("CHECKINS")) {
    const cs = await db.healthDailyCheckIn.findMany({ where: { studentId, localDate: { gte: from, lte: to } }, select: { localDate: true } });
    facts.push({ key: "checkins", label: "check-ins", value: cs.length, source: "/app/saude/checkin" });
    const without = days.length - new Set(cs.map((c) => c.localDate)).size;
    if (without > 0) missing.push(`${without} dia(s) sem check-in`);
  }
  if (can("HYDRATION")) {
    const hs = await db.hydrationLog.groupBy({ by: ["localDate"], where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } } });
    facts.push({ key: "hydrationDays", label: "dias com registro de água", value: hs.length, source: "/app/hidratacao" });
    const without = days.length - hs.length;
    if (without > 0) missing.push(`${without} dia(s) sem registro de hidratação`);
  }
  if (can("NUTRITION")) {
    const n = await db.mealLog.count({ where: { studentId, localDate: { gte: from, lte: to }, status: { in: ["COMPLETED", "PARTIAL"] } } });
    facts.push({ key: "meals", label: "refeições registradas", value: n, source: "/app/alimentacao" });
  }
  if (can("SYMPTOMS")) {
    const n = await db.healthSymptomRecord.count({ where: { studentId, deletedAt: null, localDate: { gte: from, lte: to }, symptomCode: { not: "NONE" } } });
    facts.push({ key: "symptoms", label: "relatos de sintomas", value: n, source: "/app/saude/sintomas" });
  }
  if (can("MEDICATION")) {
    const cal = await getCalendar(studentId, from, to);
    const done = cal.events.filter((e) => e.type === "APPLICATION_REGISTERED").length;
    const unconfirmed = cal.events.filter((e) => e.type === "APPLICATION_UNCONFIRMED").length;
    facts.push({ key: "applications", label: "aplicações registradas", value: done, source: "/app/saude/calendario" });
    if (unconfirmed > 0) missing.push(`${unconfirmed} aplicação(ões) agendada(s) sem confirmação`);
  }
  if (!allowed) {
    const q = await db.healthReportQuestion.count({ where: { studentId, deletedAt: null, resolved: false } });
    if (q > 0) facts.push({ key: "questions", label: "perguntas para a próxima consulta", value: q, source: "/app/saude/relatorio" });
  }
  return { from, to, facts, missing };
}

export function deterministicText(period: "week" | "month", facts: Fact[], missing: string[]): string {
  const intro = period === "week" ? "Nesta semana" : "Nos últimos 30 dias";
  const parts = facts.filter((f) => typeof f.value === "number").map((f) => `${f.value} ${f.label}`);
  const body = parts.length ? `${intro} você registrou ${parts.join(", ")}.` : `${intro} não há registros nas categorias disponíveis.`;
  return missing.length ? `${body} Ficaram sem registro: ${missing.join("; ")}.` : body;
}

const SYSTEM = [
  "Você organiza registros de um aplicativo de saúde para o próprio usuário ou para um profissional autorizado.",
  "Use SOMENTE os fatos fornecidos em JSON. Não invente números, sintomas ou resultados.",
  "Não diagnostique, não prescreva, não fale de dose, não sugira mudar tratamento e não atribua causas.",
  "Escreva em português do Brasil, em até 5 frases curtas e neutras, sem cobranças nem metas de perda de peso.",
  "Se faltarem dados, diga quais registros estão ausentes.",
].join(" ");

export async function patientSummary(studentId: string, userId: string, period: "week" | "month", useAi: boolean) {
  const { from, to } = await localRange(studentId, period);
  const { facts, missing } = await buildFacts(studentId, from, to);
  const base = { from, to, facts, missing, text: deterministicText(period, facts, missing), generatedBy: "APP" as "APP" | "AI", ai: null as null | { provider: string; model: string } };
  if (!useAi) return base;
  const r = await runAi(userId, { feature: "PATIENT_SUMMARY", system: SYSTEM, text: JSON.stringify({ periodo: { de: from, ate: to }, fatos: facts.map(({ label, value }) => ({ label, value })), ausentes: missing }) }, studentId);
  return { ...base, text: r.text, generatedBy: "AI" as const, ai: { provider: r.provider, model: r.model } };
}

export async function proSummary(viewer: SessionUser, studentId: string, from: string, to: string, useAi: boolean) {
  const access = await requireAnyLink(viewer, studentId);
  const { facts, missing } = await buildFacts(studentId, from, to, access.categories);
  const base = { from, to, facts, missing, text: deterministicText("month", facts, missing).replace("você registrou", "o paciente registrou"), generatedBy: "APP" as "APP" | "AI", ai: null as null | { provider: string; model: string } };
  if (!useAi) return base;
  // O paciente precisa ter consentido o uso de IA com seus dados.
  const status = await aiAvailability(viewer.id, "PRO_SUMMARY", studentId);
  if (!status.consent) throw new HttpError(403, "AI_CONSENT_REQUIRED", "O paciente não autorizou o uso de IA com seus registros.");
  const r = await runAi(viewer.id, { feature: "PRO_SUMMARY", system: SYSTEM + " O leitor é um profissional; o texto deve ser revisado antes de qualquer uso.", text: JSON.stringify({ periodo: { de: from, ate: to }, fatos: facts.map(({ label, value }) => ({ label, value })), ausentes: missing }) }, studentId);
  return { ...base, text: r.text, generatedBy: "AI" as const, ai: { provider: r.provider, model: r.model } };
}

export async function setAiConsent(studentId: string, consent: boolean) {
  await db.healthProfile.upsert({
    where: { studentId },
    create: { studentId, aiConsentAt: consent ? new Date() : null },
    update: { aiConsentAt: consent ? new Date() : null },
  });
}
