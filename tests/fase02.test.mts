import "dotenv/config";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { hashPassword, verifyPassword } from "../src/lib/crypto";
import { checkRateLimit, resetRateLimiter } from "../src/lib/rate-limit";
import { revokeSessionToken, validateSessionToken } from "../src/lib/auth";
import { HttpError } from "../src/modules/tenant/guard";
import {
  activateStudentAccount,
  authenticateUser,
  completePasswordReset,
  createStudentInvite,
  getStudentSessionDetail,
  getTrainerStudentDetail,
  requestPasswordReset,
  startWorkoutSessionFromDay,
  updatePrescribedExercise,
} from "../src/modules/workouts/service";
import { POST as registerPost } from "../src/app/api/auth/register/route";

describe("Fase 02 — Fundação, Autenticação, Multitenancy e Imutabilidade", () => {
  before(async () => {
    await db.$queryRaw`SELECT 1`;
    resetRateLimiter();
  });

  after(async () => {
    await db.$disconnect();
  });

  it("1. Hash e verificação de senha com scrypt funcionam em tempo constante", async () => {
    const hash = await hashPassword("SenhaForte#2026");
    assert.ok(hash.includes(":"));
    assert.equal(await verifyPassword("SenhaForte#2026", hash), true);
    assert.equal(await verifyPassword("SenhaErrada", hash), false);
  });

  it("2. Login válido cria sessão e revogação invalida o token", async () => {
    const auth = await authenticateUser("personal1@academia.dev", "Personal@123456");
    assert.equal(auth.user.role, "TRAINER");
    assert.ok(auth.user.trainerId);

    const validated = await validateSessionToken(auth.rawToken);
    assert.ok(validated);
    assert.equal(validated.email, "personal1@academia.dev");

    await revokeSessionToken(auth.rawToken);
    const afterRevoke = await validateSessionToken(auth.rawToken);
    assert.equal(afterRevoke, null);
  });

  it("3. Bloqueia cadastro público irrestrito de administradores/personais (403)", async () => {
    const res = await registerPost();
    assert.equal(res.status, 403);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "PUBLIC_REGISTRATION_DISABLED");
  });

  it("4. Fluxo de convite de aluno e ativação exige consentimento LGPD", async () => {
    const p1 = await db.user.findUniqueOrThrow({
      where: { email: "personal1@academia.dev" },
      include: { trainerProfile: true },
    });

    const uniqueEmail = `aluno.teste.${Date.now()}@academia.dev`;
    const invite = await createStudentInvite({
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
      email: uniqueEmail,
      studentName: "Aluno Teste Convite",
      goal: "Condicionamento",
    });

    await assert.rejects(
      () =>
        activateStudentAccount({
          token: invite.rawToken,
          password: "NovaSenha#123",
          lgpdConsentAccepted: false,
        }),
      (err: unknown) => err instanceof HttpError && err.status === 400,
    );

    const activated = await activateStudentAccount({
      token: invite.rawToken,
      password: "NovaSenha#123",
      lgpdConsentAccepted: true,
    });
    assert.equal(activated.user.role, "STUDENT");
    assert.ok(activated.user.studentId);

    // Cleanup do aluno criado no teste
    await db.user.delete({ where: { id: activated.user.id } });
    await db.studentInvite.delete({ where: { id: invite.inviteId } });
  });

  it("5. Recuperação de senha é single-use e revoga sessões antigas", async () => {
    const oldSession = await authenticateUser("aluno2@academia.dev", "Aluno@123456");
    const resetReq = await requestPasswordReset("aluno2@academia.dev");
    assert.ok(resetReq.rawToken);

    await completePasswordReset(resetReq.rawToken, "AlunoNova#123456");

    // Sessão antiga deve estar revogada
    const oldValidated = await validateSessionToken(oldSession.rawToken);
    assert.equal(oldValidated, null);

    // Token não pode ser reutilizado
    await assert.rejects(
      () => completePasswordReset(resetReq.rawToken!, "OutraSenha#123"),
      (err: unknown) => err instanceof HttpError && err.status === 400,
    );

    // Nova senha funciona e restaura senha original do seed
    const newSession = await authenticateUser("aluno2@academia.dev", "AlunoNova#123456");
    await revokeSessionToken(newSession.rawToken);

    const resetBack = await requestPasswordReset("aluno2@academia.dev");
    await completePasswordReset(resetBack.rawToken!, "Aluno@123456");
  });

  it("6. Isolamento Multitenancy: Personal 1 não acessa aluno do Personal 2 e registra AuditLog", async () => {
    const p1 = await db.user.findUniqueOrThrow({
      where: { email: "personal1@academia.dev" },
      include: { trainerProfile: true },
    });
    const a3 = await db.user.findUniqueOrThrow({
      where: { email: "aluno3@academia.dev" },
      include: { studentProfile: true },
    });

    await assert.rejects(
      () =>
        getTrainerStudentDetail({
          trainerId: p1.trainerProfile!.id,
          studentId: a3.studentProfile!.id,
          actorUserId: p1.id,
        }),
      (err: unknown) =>
        err instanceof HttpError &&
        err.status === 403 &&
        err.code === "FORBIDDEN_TENANT_RESOURCE",
    );

    const blockedAudit = await db.auditLog.findFirst({
      where: {
        actorUserId: p1.id,
        action: "CROSS_TENANT_ACCESS_BLOCKED",
        entityId: a3.studentProfile!.id,
      },
      orderBy: { createdAt: "desc" },
    });
    assert.ok(blockedAudit, "Tentativa cross-tenant deve gerar AuditLog");
  });

  it("7. Isolamento de Aluno: Aluno 2 não acessa sessão do Aluno 1", async () => {
    const a1 = await db.user.findUniqueOrThrow({
      where: { email: "aluno1@academia.dev" },
      include: { studentProfile: true },
    });
    const a2 = await db.user.findUniqueOrThrow({
      where: { email: "aluno2@academia.dev" },
      include: { studentProfile: true },
    });

    const a1Session = await db.workoutSession.findFirstOrThrow({
      where: { studentId: a1.studentProfile!.id },
    });

    await assert.rejects(
      () =>
        getStudentSessionDetail({
          studentId: a2.studentProfile!.id,
          sessionId: a1Session.id,
          actorUserId: a2.id,
        }),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );
  });

  it("8. Imutabilidade Prescrição vs Execução: alterar ficha não modifica sessões antigas", async () => {
    const p1 = await db.user.findUniqueOrThrow({
      where: { email: "personal1@academia.dev" },
      include: { trainerProfile: true },
    });
    const a1 = await db.user.findUniqueOrThrow({
      where: { email: "aluno1@academia.dev" },
      include: { studentProfile: true },
    });

    const plan = await db.workoutPlan.findFirstOrThrow({
      where: { trainerId: p1.trainerProfile!.id, studentId: a1.studentProfile!.id },
      include: {
        days: {
          orderBy: { orderIndex: "asc" },
          include: { exercises: { orderBy: { orderIndex: "asc" } } },
        },
      },
    });

    const dayA = plan.days[0];
    const firstEx = dayA.exercises[0];
    const originalVersion = plan.version;
    const originalSets = firstEx.sets;
    const originalLoad = firstEx.targetLoadKg;

    // Cria uma sessão executada com o snapshot atual
    const executedSession = await startWorkoutSessionFromDay({
      studentId: a1.studentProfile!.id,
      actorUserId: a1.id,
      dayId: dayA.id,
    });

    // Personal edita a ficha prescrita (incrementando a versão)
    const updated = await updatePrescribedExercise({
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
      planId: plan.id,
      workoutExerciseId: firstEx.id,
      sets: originalSets + 2,
      targetLoadKg: (originalLoad ?? 60) + 15,
    });

    assert.equal(updated.updatedPlan.version, originalVersion + 1);

    // Sessão já criada preserva exatamente os valores da prescrição antiga
    const reloadedSession = await db.workoutSession.findUniqueOrThrow({
      where: { id: executedSession.id },
      include: { exercises: { orderBy: { orderIndex: "asc" } } },
    });

    assert.equal(reloadedSession.planVersion, originalVersion);
    assert.equal(reloadedSession.exercises[0].prescribedSets, originalSets);
    assert.equal(reloadedSession.exercises[0].prescribedTargetLoadKg, originalLoad);

    // Restaura valores originais do seed e limpa sessão de teste
    await db.workoutSession.delete({ where: { id: executedSession.id } });
    await db.workoutExercise.update({
      where: { id: firstEx.id },
      data: { sets: originalSets, targetLoadKg: originalLoad },
    });
    await db.workoutPlan.update({
      where: { id: plan.id },
      data: { version: originalVersion },
    });
  });

  it("9. Rate limiting bloqueia excesso de tentativas em janela curta", () => {
    resetRateLimiter();
    const key = "test:login:127.0.0.1";
    for (let i = 0; i < 3; i++) {
      assert.equal(checkRateLimit(key, 3, 60_000).allowed, true);
    }
    const blocked = checkRateLimit(key, 3, 60_000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);
  });
});
