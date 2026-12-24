import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { getStudentHomeData } from "../src/modules/student/service";
import {
  AUTO_CLOSE_NOTE,
  autoCloseStaleSessions,
  endOfLocalDayUtc,
  getPendingAutoCloseReview,
  reviewAutoClosedSession,
} from "../src/modules/workouts/auto-close";

const TAG = `teste-autoclose-${Date.now()}`;
const TZ = "America/Sao_Paulo";

describe("Encerramento automático de treino esquecido aberto (23:59:59)", () => {
  let studentId = "";
  let otherStudentId = "";
  let trainerId = "";

  async function openSession(
    sid: string,
    startedAt: Date,
    sets: number,
    status: "IN_PROGRESS" | "PAUSED" = "IN_PROGRESS",
  ) {
    return db.workoutSession.create({
      data: {
        trainerId,
        studentId: sid,
        planVersion: 1,
        dayLabelSnapshot: "Treino A — Peito",
        prescriptionSnapshot: {},
        status,
        startedAt,
        exercises: {
          create: {
            exerciseNameSnapshot: "Supino reto",
            muscleGroupSnapshot: "Peito",
            equipmentSnapshot: "Barra",
            orderIndex: 0,
            prescribedSets: 4,
            prescribedReps: "10",
            prescribedRestSeconds: 60,
            sets: {
              create: Array.from({ length: sets }, (_, i) => ({
                setNumber: i + 1,
                reps: 10,
                loadKg: 40,
                completedAt: new Date(startedAt.getTime() + (i + 1) * 120_000),
              })),
            },
          },
        },
      },
    });
  }

  before(async () => {
    const mk = (s: string, extra: object) =>
      db.user.create({
        data: { name: `Teste ${s}`, email: `${TAG}-${s}@teste.local`, passwordHash: "x", ...extra },
        include: { studentProfile: true, trainerProfile: true },
      });
    const t = await mk("personal", { role: "TRAINER", trainerProfile: { create: {} } });
    trainerId = t.trainerProfile!.id;
    const a = await mk("aluno", { role: "STUDENT", studentProfile: { create: { timezone: TZ } } });
    const b = await mk("outro", { role: "STUDENT", studentProfile: { create: { timezone: TZ } } });
    studentId = a.studentProfile!.id;
    otherStudentId = b.studentProfile!.id;
  });

  after(async () => {
    await db.workoutSession.deleteMany({ where: { studentId: { in: [studentId, otherStudentId] } } });
    await db.user.deleteMany({ where: { email: { startsWith: TAG } } });
    await db.$disconnect();
  });

  it("fim do dia local é 23:59:59 no fuso do aluno", () => {
    // São Paulo é UTC-3: 23:59:59 local = 02:59:59 UTC do dia seguinte
    assert.equal(endOfLocalDayUtc("2026-12-20", TZ).toISOString(), "2026-12-21T02:59:59.000Z");
  });

  it("sessão de hoje continua aberta", async () => {
    const s = await openSession(studentId, new Date(), 2);
    assert.equal(await autoCloseStaleSessions(studentId), 0);
    const row = await db.workoutSession.findUniqueOrThrow({ where: { id: s.id } });
    assert.equal(row.status, "IN_PROGRESS");
    assert.equal(row.autoClosedAt, null);
    await db.workoutSession.delete({ where: { id: s.id } });
  });

  it("ontem com séries vira PARTIALLY_COMPLETED às 23:59:59; ontem sem séries vira ABANDONED", async () => {
    const now = new Date("2026-12-23T15:00:00.000Z"); // 12:00 em São Paulo
    const withSets = await openSession(studentId, new Date("2026-12-22T21:00:00.000Z"), 2);
    const empty = await openSession(studentId, new Date("2026-12-21T12:00:00.000Z"), 0, "PAUSED");

    assert.equal(await autoCloseStaleSessions(studentId, now), 2);

    const a = await db.workoutSession.findUniqueOrThrow({ where: { id: withSets.id } });
    assert.equal(a.status, "PARTIALLY_COMPLETED");
    assert.equal(a.finishedAt?.toISOString(), "2026-12-23T02:59:59.000Z");
    assert.equal(a.totalVolumeKg, 800);
    assert.equal(a.durationSeconds, 240);
    assert.ok(a.notes?.includes(AUTO_CLOSE_NOTE));
    assert.ok(a.autoClosedAt);

    const b = await db.workoutSession.findUniqueOrThrow({ where: { id: empty.id } });
    assert.equal(b.status, "ABANDONED");
    assert.equal(b.durationSeconds, null);
    assert.equal(b.pausedAt, null);

    // Idempotente
    assert.equal(await autoCloseStaleSessions(studentId, now), 0);

    // Séries registradas são preservadas
    const sets = await db.setLog.count({ where: { exerciseSession: { sessionId: withSets.id } } });
    assert.equal(sets, 2);
  });

  it("home pergunta sobre o treino mais recente e aceita a resposta", async () => {
    const now = new Date("2026-12-23T15:00:00.000Z");
    const pending = await getPendingAutoCloseReview(studentId, now);
    assert.ok(pending);
    assert.equal(pending.localDate, "2026-12-22");
    assert.equal(pending.completedSets, 2);
    assert.equal(pending.status, "PARTIALLY_COMPLETED");

    await reviewAutoClosedSession(studentId, pending.sessionId, "COMPLETED", now);
    const row = await db.workoutSession.findUniqueOrThrow({ where: { id: pending.sessionId } });
    assert.equal(row.status, "COMPLETED");
    assert.ok(row.autoCloseReviewedAt);
    assert.match(row.notes ?? "", /confirmou depois que o treino foi concluído/);

    // Responder de novo não altera
    const again = await reviewAutoClosedSession(studentId, pending.sessionId, "NOT_DONE", now);
    assert.equal(again.alreadyReviewed, true);

    // Próxima pendência: o treino sem séries
    const next = await getPendingAutoCloseReview(studentId, now);
    assert.ok(next);
    assert.equal(next.status, "ABANDONED");
    await reviewAutoClosedSession(studentId, next.sessionId, "NOT_DONE", now);
    assert.equal(await getPendingAutoCloseReview(studentId, now), null);
  });

  it("outro aluno não responde por sessão alheia nem tem sessão fechada", async () => {
    const mine = await openSession(otherStudentId, new Date(), 1);
    const foreign = await db.workoutSession.findFirstOrThrow({ where: { studentId } });
    await assert.rejects(
      reviewAutoClosedSession(otherStudentId, foreign.id, "COMPLETED"),
      /Treino não encontrado/,
    );
    const row = await db.workoutSession.findUniqueOrThrow({ where: { id: mine.id } });
    assert.equal(row.status, "IN_PROGRESS");
  });

  it("getStudentHomeData encerra a sessão antiga e devolve a pergunta", async () => {
    const old = await openSession(studentId, new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), 1);
    const home = await getStudentHomeData(studentId);
    assert.equal(home.inProgressSession, null);
    assert.equal(home.pendingAutoCloseReview?.sessionId, old.id);
  });
});
