import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { HttpError } from "@/modules/tenant/guard";
import { formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { localDateTimeToUtc } from "@/modules/reminders/service";

/**
 * Encerramento automático de treinos esquecidos abertos.
 *
 * Regra: uma sessão IN_PROGRESS/PAUSED iniciada em um dia local anterior ao dia de hoje
 * (fuso do aluno) é encerrada como se tivesse terminado às 23:59:59 daquele dia:
 * - com alguma série concluída → PARTIALLY_COMPLETED;
 * - sem nenhuma série → ABANDONED ("não treinou").
 * A sessão fica marcada (autoClosedAt) para a home perguntar ao aluno se o treino foi concluído.
 * Nada é inventado: as séries registradas são mantidas como estão.
 */

export const AUTO_CLOSE_NOTE =
  "Encerrado automaticamente: o treino ficou aberto depois das 23:59:59 do dia.";

/** Só pergunta sobre sessões encerradas nos últimos 7 dias. */
const REVIEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function endOfLocalDayUtc(localDate: string, timeZone: string): Date {
  return new Date(localDateTimeToUtc(localDate, "23:59", timeZone).getTime() + 59_000);
}

export async function autoCloseStaleSessions(
  studentId: string,
  now: Date = new Date(),
): Promise<number> {
  const open = await db.workoutSession.findMany({
    where: { studentId, status: { in: ["IN_PROGRESS", "PAUSED"] } },
    select: {
      id: true,
      startedAt: true,
      notes: true,
      student: { select: { timezone: true } },
      exercises: {
        select: {
          sets: {
            where: { completed: true },
            select: { reps: true, loadKg: true, completedAt: true },
          },
        },
      },
    },
  });
  if (open.length === 0) return 0;

  let closed = 0;
  for (const s of open) {
    const tz = normalizeTimezone(s.student.timezone);
    const startedDay = formatLocalDate(s.startedAt, tz);
    const today = formatLocalDate(now, tz);
    if (startedDay >= today) continue;

    const sets = s.exercises.flatMap((ex) => ex.sets);
    const endOfDay = endOfLocalDayUtc(startedDay, tz);
    const lastSetAt = sets.reduce<Date | null>(
      (acc, st) => (st.completedAt && (!acc || st.completedAt > acc) ? st.completedAt : acc),
      null,
    );
    const hasSets = sets.length > 0;
    const totalVolumeKg = Number(
      sets.reduce((sum, st) => sum + st.reps * st.loadKg, 0).toFixed(2),
    );
    const durationSeconds =
      hasSets && lastSetAt
        ? Math.max(0, Math.round((Math.min(lastSetAt.getTime(), endOfDay.getTime()) - s.startedAt.getTime()) / 1000))
        : null;

    // Condição de corrida: só encerra se continuar aberta.
    const result = await db.workoutSession.updateMany({
      where: { id: s.id, status: { in: ["IN_PROGRESS", "PAUSED"] } },
      data: {
        status: hasSets ? "PARTIALLY_COMPLETED" : "ABANDONED",
        machineState: "PARTIALLY_COMPLETED",
        finishedAt: endOfDay,
        pausedAt: null,
        restStateJson: Prisma.DbNull,
        durationSeconds,
        totalVolumeKg,
        notes: s.notes ? `${s.notes}\n${AUTO_CLOSE_NOTE}` : AUTO_CLOSE_NOTE,
        autoClosedAt: now,
        autoCloseReviewedAt: null,
      },
    });
    closed += result.count;
  }
  return closed;
}

export type AutoCloseReview = {
  sessionId: string;
  dayLabel: string;
  localDate: string;
  completedSets: number;
  status: "PARTIALLY_COMPLETED" | "ABANDONED";
};

export async function getPendingAutoCloseReview(
  studentId: string,
  now: Date = new Date(),
): Promise<AutoCloseReview | null> {
  const s = await db.workoutSession.findFirst({
    where: {
      studentId,
      autoClosedAt: { not: null, gte: new Date(now.getTime() - REVIEW_WINDOW_MS) },
      autoCloseReviewedAt: null,
      status: { in: ["PARTIALLY_COMPLETED", "ABANDONED"] },
    },
    orderBy: { startedAt: "desc" },
    select: {
      id: true,
      status: true,
      startedAt: true,
      dayLabelSnapshot: true,
      day: { select: { label: true, name: true } },
      student: { select: { timezone: true } },
      exercises: { select: { _count: { select: { sets: { where: { completed: true } } } } } },
    },
  });
  if (!s) return null;
  return {
    sessionId: s.id,
    dayLabel: s.dayLabelSnapshot ?? (s.day ? `${s.day.label} — ${s.day.name}` : "Treino"),
    localDate: formatLocalDate(s.startedAt, normalizeTimezone(s.student.timezone)),
    completedSets: s.exercises.reduce((sum, ex) => sum + ex._count.sets, 0),
    status: s.status as "PARTIALLY_COMPLETED" | "ABANDONED",
  };
}

export const AUTO_CLOSE_ANSWERS = ["COMPLETED", "PARTIAL", "NOT_DONE"] as const;
export type AutoCloseAnswer = (typeof AUTO_CLOSE_ANSWERS)[number];

const ANSWER_NOTE: Record<AutoCloseAnswer, string> = {
  COMPLETED: "Aluno confirmou depois que o treino foi concluído.",
  PARTIAL: "Aluno confirmou depois que fez parte do treino.",
  NOT_DONE: "Aluno confirmou depois que não fez o treino.",
};

export async function reviewAutoClosedSession(
  studentId: string,
  sessionId: string,
  answer: AutoCloseAnswer,
  now: Date = new Date(),
) {
  const s = await db.workoutSession.findFirst({
    where: { id: sessionId, studentId, autoClosedAt: { not: null } },
    select: { id: true, notes: true, autoCloseReviewedAt: true },
  });
  if (!s) throw new HttpError(404, "SESSION_NOT_FOUND", "Treino não encontrado.");
  if (s.autoCloseReviewedAt) return { ok: true, alreadyReviewed: true };

  const status =
    answer === "COMPLETED" ? "COMPLETED" : answer === "PARTIAL" ? "PARTIALLY_COMPLETED" : "ABANDONED";
  await db.workoutSession.update({
    where: { id: s.id },
    data: {
      status,
      machineState: status === "ABANDONED" ? "PARTIALLY_COMPLETED" : status,
      autoCloseReviewedAt: now,
      notes: `${s.notes ?? ""}\n${ANSWER_NOTE[answer]}`.trim(),
    },
  });
  return { ok: true, alreadyReviewed: false };
}
