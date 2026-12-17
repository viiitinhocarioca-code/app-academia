import "dotenv/config";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import {
  createTrainerByAdmin,
  listTrainersForAdmin,
  reviewExerciseMediaByAdmin,
} from "../src/modules/admin/service";
import {
  sendPasswordResetEmail,
  sendStudentInviteEmail,
} from "../src/lib/mailer";
import {
  activateStudentAccount,
  authenticateUser,
  createStudentInvite,
} from "../src/modules/workouts/service";
import {
  createTrainerPlan,
  createTrainerStudentDirect,
  getTrainerStudentComprehensive,
  publishTrainerPlan,
  replaceTrainerPlanContent,
} from "../src/modules/trainer/service";
import { getExerciseDetail } from "../src/modules/exercises/service";
import {
  applyServerExecutionBatch,
  getStudentEvolution,
  getStudentHistory,
  getStudentPlansData,
  saveStudentWorkoutFeedback,
  startOrResumeStudentSession,
} from "../src/modules/student/service";
import { HttpError } from "../src/modules/tenant/guard";

describe("Fases 05, 07 e 08 — Fluxo Ponta a Ponta, Evolução e Isolamento", () => {
  const createdUserIds: string[] = [];
  const createdPlanIds: string[] = [];
  const createdSessionIds: string[] = [];

  before(async () => {
    await db.$queryRaw`SELECT 1`;
  });

  after(async () => {
    if (createdSessionIds.length > 0) {
      await db.workoutSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
    if (createdPlanIds.length > 0) {
      await db.workoutPlan.deleteMany({
        where: { id: { in: createdPlanIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await db.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await db.$disconnect();
  });

  it("Fluxo completo 1->13: Admin cria personal -> Personal convida aluno -> Aluno ativa -> Ficha publicada -> Execução + Cronômetro -> Histórico -> Evolução -> Feedback -> Consulta do Personal", async () => {
    const admin = await db.user.findFirstOrThrow({ where: { role: "ADMIN" } });
    const suffix = Date.now();

    // 1. Admin cria profissional
    const trainer = await createTrainerByAdmin({
      actorUserId: admin.id,
      name: `Personal E2E ${suffix}`,
      email: `personal.e2e.${suffix}@academia.dev`,
      password: "Password@123",
      cref: `CREF-${suffix}`,
      brandName: "Força e Hipertrofia",
    });
    createdUserIds.push(trainer.userId);
    assert.ok(trainer.id);

    // 2. Profissional convida aluno
    const invite = await createStudentInvite({
      trainerId: trainer.id,
      actorUserId: trainer.userId,
      email: `aluno.e2e.${suffix}@academia.dev`,
      studentName: `Aluno E2E ${suffix}`,
      goal: "Hipertrofia",
    });
    assert.ok(invite.rawToken);

    // 3. Aluno ativa sua conta
    const activated = await activateStudentAccount({
      token: invite.rawToken,
      password: "AlunoPassword@123",
      lgpdConsentAccepted: true,
    });
    createdUserIds.push(activated.user.id);
    assert.ok(activated.user.studentId);

    const authStudent = await authenticateUser(
      `aluno.e2e.${suffix}@academia.dev`,
      "AlunoPassword@123",
    );
    assert.equal(authStudent.user.role, "STUDENT");
    const studentId = activated.user.studentId;

    // 4. Profissional monta uma ficha
    const exerciseA = await db.exercise.findFirstOrThrow({
      where: { trainerId: null },
      orderBy: { namePt: "asc" },
    });
    const exerciseB = await db.exercise.findFirstOrThrow({
      where: { trainerId: null, id: { not: exerciseA.id } },
      orderBy: { namePt: "desc" },
    });

    const plan = await createTrainerPlan({
      trainerId: trainer.id,
      actorUserId: trainer.userId,
      studentId,
      name: `Ficha E2E ${suffix}`,
      goal: "Hipertrofia",
      status: "DRAFT",
      days: [
        {
          label: "A",
          name: "Superiores Completo",
          exercises: [
            {
              exerciseId: exerciseA.id,
              sets: 2,
              repsRange: "8-12",
              targetLoadKg: 40,
              restSeconds: 60,
              notes: "Movimento controlado",
            },
            {
              exerciseId: exerciseB.id,
              sets: 2,
              repsRange: "10-12",
              targetLoadKg: 20,
              restSeconds: 45,
            },
          ],
        },
      ],
    });
    createdPlanIds.push(plan.id);
    assert.equal(plan.status, "DRAFT");

    // 5. Profissional publica a ficha
    const published = await publishTrainerPlan({
      trainerId: trainer.id,
      actorUserId: trainer.userId,
      planId: plan.id,
    });
    assert.equal(published.status, "PUBLISHED");

    // 6. Aluno visualiza o treino publicado
    const studentPlans = await getStudentPlansData(studentId);
    assert.equal(studentPlans.plans.length, 1);
    const dayId = studentPlans.plans[0].days[0].id;
    assert.equal(studentPlans.plans[0].days[0].exercises.length, 2);

    // 7 e 8. Aluno inicia treino e recebe snapshot + instruções
    const started1 = await startOrResumeStudentSession({
      studentId,
      actorUserId: activated.user.id,
      dayId,
      clientSessionUuid: `e2e_sess1_${suffix}`,
    });
    createdSessionIds.push(started1.session.id);
    const ex1 = started1.executionState.exercises[0];
    const ex2 = started1.executionState.exercises[1];
    assert.equal(started1.executionState.machineState, "SET_IN_PROGRESS");

    // 9 e 10. Registra séries + cronômetro inicia automaticamente
    const t0 = Date.now() - 10_000;
    const batch1 = await applyServerExecutionBatch({
      studentId,
      sessionId: started1.session.id,
      actorUserId: activated.user.id,
      commands: [
        {
          type: "COMPLETE_SET",
          clientMutationId: `s1_m1_${suffix}`,
          exerciseSessionId: ex1.id,
          reps: 10,
          loadKg: 40,
          nowMs: t0,
        },
      ],
    });
    assert.equal(batch1.executionState.machineState, "RESTING");
    assert.ok(batch1.executionState.rest);

    // Conclui restante da Sessão 1
    const batch1End = await applyServerExecutionBatch({
      studentId,
      sessionId: started1.session.id,
      actorUserId: activated.user.id,
      commands: [
        {
          type: "SKIP_REST",
          clientMutationId: `s1_skiprest_${suffix}`,
          nowMs: t0 + 30_000,
        },
        {
          type: "COMPLETE_SET",
          clientMutationId: `s1_m2_${suffix}`,
          exerciseSessionId: ex1.id,
          reps: 10,
          loadKg: 42.5,
          nowMs: t0 + 35_000,
        },
        {
          type: "SKIP_EXERCISE",
          clientMutationId: `s1_skipex2_${suffix}`,
          exerciseSessionId: ex2.id,
          reason: "Equipamento em manutenção",
          nowMs: t0 + 40_000,
        },
        {
          type: "FINISH_WORKOUT",
          clientMutationId: `s1_fin_${suffix}`,
          mode: "PARTIAL",
          nowMs: t0 + 50_000,
        },
      ],
    });

    assert.equal(
      batch1End.executionState.machineState,
      "PARTIALLY_COMPLETED",
    );
    assert.equal(batch1End.summary.completedExercises, 1);
    assert.equal(batch1End.summary.skippedExercises, 1);

    // Feedback na sessão 1
    await saveStudentWorkoutFeedback({
      studentId,
      sessionId: started1.session.id,
      actorUserId: activated.user.id,
      difficultyRating: "ADEQUATE",
      comment: "Ótimo treino, aparelho B estava ocupado.",
    });

    // Com apenas 1 sessão, evolução NÃO inventa progressão: hasEnoughData === false
    const evo1 = await getStudentEvolution({ studentId, periodDays: 90 });
    assert.equal(evo1.summary.partialWorkouts, 1);
    assert.equal(evo1.selectedSeries?.hasEnoughData, false);

    // Personal edita a ficha para v2 -> Sessão 1 já encerrada deve preservar snapshot v1 intacto
    await replaceTrainerPlanContent({
      trainerId: trainer.id,
      actorUserId: trainer.userId,
      planId: plan.id,
      name: `Ficha E2E v2 ${suffix}`,
      goal: "Força",
      days: [
        {
          label: "A",
          name: "Superiores Revisado",
          exercises: [
            {
              exerciseId: exerciseA.id,
              sets: 1,
              repsRange: "5-6",
              targetLoadKg: 50,
              restSeconds: 90,
            },
          ],
        },
      ],
    });

    // Inicia Sessão 2 na ficha revisada e verifica lastLoadKg vindo da Sessão 1 (42.5 kg)
    const plansAfterUpdate = await getStudentPlansData(studentId);
    const day2Id = plansAfterUpdate.plans[0].days[0].id;
    const started2 = await startOrResumeStudentSession({
      studentId,
      actorUserId: activated.user.id,
      dayId: day2Id,
      clientSessionUuid: `e2e_sess2_${suffix}`,
    });
    createdSessionIds.push(started2.session.id);
    assert.equal(started2.executionState.planVersion, 2);
    assert.equal(started2.executionState.exercises[0].lastLoadKg, 42.5);

    const exSess2A = started2.executionState.exercises[0];
    await applyServerExecutionBatch({
      studentId,
      sessionId: started2.session.id,
      actorUserId: activated.user.id,
      commands: [
        {
          type: "COMPLETE_SET",
          clientMutationId: `s2_m1_${suffix}`,
          exerciseSessionId: exSess2A.id,
          reps: 6,
          loadKg: 50,
          nowMs: Date.now() - 10_000,
        },
        {
          type: "FINISH_WORKOUT",
          clientMutationId: `s2_fin_${suffix}`,
          mode: "AUTO",
          nowMs: Date.now(),
        },
      ],
    });

    // 12. Histórico preservado com v1 e v2 separados
    const history = await getStudentHistory(studentId);
    assert.equal(history.length, 2);
    const s1Hist = history.find((h) => h.id === started1.session.id);
    assert.equal(s1Hist?.planVersion, 1);
    assert.equal(s1Hist?.status, "PARTIALLY_COMPLETED");
    assert.equal(s1Hist?.exercises[1].status, "SKIPPED");

    // Evolução agora possui 2 sessões reais para exerciseA => hasEnoughData === true
    const evo2 = await getStudentEvolution({ studentId, periodDays: 90 });
    assert.equal(evo2.summary.completedWorkouts, 1);
    assert.equal(evo2.summary.partialWorkouts, 1);
    assert.equal(evo2.selectedSeries?.hasEnoughData, true);
    assert.equal(evo2.selectedSeries?.points.length, 2);
    assert.equal(evo2.selectedSeries?.points[1].maxLoadKg, 50);

    // 13. Personal consulta os resultados e feedbacks reais do seu aluno
    const trainerView = await getTrainerStudentComprehensive({
      trainerId: trainer.id,
      studentId,
      actorUserId: trainer.userId,
    });
    assert.equal(trainerView.workoutStats.completedCount, 1);
    assert.equal(trainerView.workoutStats.partialCount, 1);
    assert.equal(trainerView.student.feedbacks.length, 1);
    assert.equal(trainerView.student.feedbacks[0].difficultyRating, "ADEQUATE");

    // Segurança multitenancy: aluno não pode acessar sessão de outro aluno
    const outroAluno = await db.studentProfile.findFirstOrThrow({
      where: { id: { not: studentId } },
      include: { user: true },
    });
    await assert.rejects(
      async () => {
        await applyServerExecutionBatch({
          studentId: outroAluno.id,
          sessionId: started2.session.id,
          actorUserId: outroAluno.userId,
          commands: [
            {
              type: "FINISH_WORKOUT",
              clientMutationId: `hijack_${suffix}`,
            },
          ],
        });
      },
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    // Segurança adicional (auditoria):
    // A) Bloqueio de sequestro cross-tenant de aluno já existente por e-mail
    const outroTrainer = await db.trainerProfile.findFirstOrThrow({
      where: { id: { not: trainer.id } },
    });
    await assert.rejects(
      async () => {
        await createTrainerStudentDirect({
          trainerId: outroTrainer.id,
          actorUserId: outroTrainer.userId,
          name: "Tentativa Sequestro",
          email: `aluno.e2e.${suffix}@academia.dev`,
        });
      },
      (err: unknown) =>
        err instanceof HttpError &&
        err.status === 409 &&
        err.code === "EXISTING_STUDENT_REQUIRES_INVITE",
    );

    // B) Bloqueio de vazamento de mídia Gym visual (isDistributable: false) em getExerciseDetail
    const importedEx = await db.exercise.findFirstOrThrow({
      where: { externalSource: "hasaneyldrm/exercises-dataset" },
    });
    const detail = await getExerciseDetail({
      exerciseId: importedEx.id,
      viewerRole: "TRAINER",
      viewerTrainerId: trainer.id,
      actorUserId: trainer.userId,
    });
    assert.equal(detail.media.length, 0);
    assert.equal(detail.hasAuthorizedMedia, false);

    // C) Painel Admin: listagem de personais e bloqueio de aprovação de mídia UNAUTHORIZED
    const allTrainers = await listTrainersForAdmin();
    assert.ok(allTrainers.some((t) => t.id === trainer.id));

    const unauthorizedMedia = await db.exerciseMedia.findFirstOrThrow({
      where: { licenseStatus: "UNAUTHORIZED" },
    });
    await assert.rejects(
      async () => {
        await reviewExerciseMediaByAdmin({
          mediaId: unauthorizedMedia.id,
          adminUserId: admin.id,
          decision: "APPROVED",
        });
      },
      (err: unknown) =>
        err instanceof HttpError &&
        err.status === 400 &&
        err.code === "UNAUTHORIZED_MEDIA_LOCKED",
    );

    // D) Camada de e-mail transacional opera de forma segura em console_dev sem RESEND_API_KEY
    const prevKey = process.env.RESEND_API_KEY;
    delete process.env.RESEND_API_KEY;
    try {
      const resetMail = await sendPasswordResetEmail({
        to: `aluno.e2e.${suffix}@academia.dev`,
        token: "tok_demo",
      });
      const inviteMail = await sendStudentInviteEmail({
        to: `aluno.e2e.${suffix}@academia.dev`,
        studentName: "Aluno E2E",
        trainerName: "Personal E2E",
        token: "inv_demo",
      });
      assert.equal(resetMail.provider, "console_dev");
      assert.equal(inviteMail.provider, "console_dev");
    } finally {
      if (prevKey !== undefined) process.env.RESEND_API_KEY = prevKey;
    }
  });
});
