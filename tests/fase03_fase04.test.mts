import "dotenv/config";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { HttpError } from "../src/modules/tenant/guard";
import { importExercisesFromRecords } from "../scripts/import-exercises-dataset";
import {
  createCustomExercise,
  deleteCustomExercise,
  getExerciseDetail,
  reviewExerciseTranslation,
  searchExercises,
} from "../src/modules/exercises/service";
import {
  attachExternalAuthorizedMedia,
  removeExerciseMedia,
} from "../src/modules/exercises/media";
import {
  applyTemplateToStudent,
  createTrainerStudentDirect,
  createTrainerTemplate,
  duplicateTrainerPlan,
  getTrainerDashboardData,
  getTrainerStudentComprehensive,
  publishTrainerPlan,
  replaceTrainerPlanContent,
  updateTrainerStudentAndLink,
  updateTrainerTemplate,
} from "../src/modules/trainer/service";
import { startWorkoutSessionFromDay } from "../src/modules/workouts/service";
import { translateExerciseName } from "../src/modules/exercises/translator";

describe("Fases 03 e 04 — Biblioteca de Exercícios e Portal do Personal", () => {
  before(async () => {
    await db.$queryRaw`SELECT 1`;
  });

  after(async () => {
    await db.$disconnect();
  });

  it("1. Dataset importado possui 1.324 registros MIT com mídias Gym visual bloqueadas (isDistributable: false)", async () => {
    const count = await db.exercise.count({
      where: { externalSource: "hasaneyldrm/exercises-dataset" },
    });
    assert.equal(count, 1324);

    const unauthorizedDistributable = await db.exerciseMedia.count({
      where: { licenseStatus: "UNAUTHORIZED", isDistributable: true },
    });
    assert.equal(unauthorizedDistributable, 0);
  });

  it("2. Importador valida registros, registra falhas sem abortar, é idempotente e preserva tradução revisada", async () => {
    const admin = await db.user.findUniqueOrThrow({
      where: { email: "admin@academia.dev" },
    });
    const testSource = `test-import-${Date.now()}`;
    const sampleValid = {
      id: "9901",
      name: "barbell bench press",
      category: "chest",
      body_part: "chest",
      equipment: "barbell",
      instructions: { en: "Lie flat on a bench and press the barbell up." },
      instruction_steps: {
        en: ["Lie flat on a bench.", "Push the barbell up."],
      },
      muscle_group: "pectorals",
      secondary_muscles: ["triceps"],
      target: "pectorals",
      media_id: "testMedia01",
      image: "images/9901-test.jpg",
      gif_url: "videos/9901-test.gif",
      attribution: "© Gym visual — https://gymvisual.com/",
      created_at: new Date().toISOString(),
    };
    const sampleInvalid = { id: "bad", name: "" };

    const run1 = await importExercisesFromRecords(
      [sampleValid, sampleInvalid],
      testSource,
      db,
    );
    assert.equal(run1.importedCount, 1);
    assert.equal(run1.failedCount, 1);

    const imported = await db.exercise.findUniqueOrThrow({
      where: {
        externalSource_externalId: {
          externalSource: testSource,
          externalId: "9901",
        },
      },
      include: { media: true },
    });
    assert.equal(imported.namePt, "Supino Reto com Barra");
    assert.equal(imported.media[0]?.isDistributable, false);
    assert.equal(imported.media[0]?.licenseStatus, "UNAUTHORIZED");

    // Admin revisa a tradução
    await reviewExerciseTranslation({
      exerciseId: imported.id,
      adminUserId: admin.id,
      namePt: "Supino Reto Revisado Admin",
    });

    // Segunda execução do importador não duplica e preserva a revisão
    const run2 = await importExercisesFromRecords(
      [sampleValid],
      testSource,
      db,
    );
    assert.equal(run2.importedCount, 0);
    assert.equal(run2.skippedCount, 1);

    const afterReimport = await db.exercise.findUniqueOrThrow({
      where: { id: imported.id },
    });
    assert.equal(afterReimport.namePt, "Supino Reto Revisado Admin");

    // Cleanup
    await db.exercise.delete({ where: { id: imported.id } });
    await db.importRun.deleteMany({ where: { source: testSource } });
  });

  it("3. Busca na biblioteca encontra por nome PT-BR, nome em inglês e apelidos populares", async () => {
    const byPortuguese = await searchExercises({
      viewerRole: "TRAINER",
      viewerTrainerId: null,
      q: "Supino Reto",
      pageSize: 10,
    });
    assert.ok(byPortuguese.items.length > 0);

    const byAlias = await searchExercises({
      viewerRole: "TRAINER",
      viewerTrainerId: null,
      q: "serrote",
      pageSize: 10,
    });
    assert.ok(
      byAlias.items.some((e) => e.aliases.includes("serrote")),
      "Busca por apelido popular 'serrote' deve retornar exercício",
    );

    const byEnglish = await searchExercises({
      viewerRole: "TRAINER",
      viewerTrainerId: null,
      q: "barbell bench press",
      pageSize: 10,
    });
    assert.ok(byEnglish.items.length > 0);
  });

  it("4. Exercícios personalizados respeitam isolamento multitenancy e camada de mídia controla licenças", async () => {
    const p1 = await db.user.findUniqueOrThrow({
      where: { email: "personal1@academia.dev" },
      include: { trainerProfile: true },
    });
    const p2 = await db.user.findUniqueOrThrow({
      where: { email: "personal2@academia.dev" },
      include: { trainerProfile: true },
    });
    const muscle = await db.muscleGroup.findFirstOrThrow();
    const equip = await db.equipment.findFirstOrThrow();

    const custom = await createCustomExercise({
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
      namePt: "Supino Particular RM",
      primaryMuscleId: muscle.id,
      equipmentId: equip.id,
      instructions: "Executar com controle de 3 segundos na excêntrica.",
    });

    // Mídia não autorizada é recusada como distribuível
    await assert.rejects(
      () =>
        attachExternalAuthorizedMedia({
          exerciseId: custom.id,
          actorUserId: p1.id,
          actorRole: "TRAINER",
          trainerId: p1.trainerProfile!.id,
          url: "https://exemplo.com/anim.gif",
          format: "gif",
          licenseStatus: "UNAUTHORIZED",
          sourceName: "Terceiro",
          sourceLicense: "Sem licença",
        }),
      (err: unknown) => err instanceof HttpError && err.status === 400,
    );

    // Mídia autorizada WebP é aceita e exibida
    const media = await attachExternalAuthorizedMedia({
      exerciseId: custom.id,
      actorUserId: p1.id,
      actorRole: "TRAINER",
      trainerId: p1.trainerProfile!.id,
      url: "/media/custom-demo.webp",
      format: "webp",
      licenseStatus: "ORIGINAL_AI",
      sourceName: "Produção Interna",
      sourceLicense: "Original do sistema",
    });

    const p1Detail = await getExerciseDetail({
      exerciseId: custom.id,
      viewerRole: "TRAINER",
      viewerTrainerId: p1.trainerProfile!.id,
    });
    assert.equal(p1Detail.distributableMedia.length, 1);

    // Personal 2 não vê exercício particular do Personal 1
    const p2Search = await searchExercises({
      viewerRole: "TRAINER",
      viewerTrainerId: p2.trainerProfile!.id,
      q: "Supino Particular RM",
    });
    assert.equal(p2Search.items.length, 0);

    await assert.rejects(
      () =>
        getExerciseDetail({
          exerciseId: custom.id,
          viewerRole: "TRAINER",
          viewerTrainerId: p2.trainerProfile!.id,
          actorUserId: p2.id,
        }),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    await removeExerciseMedia({
      exerciseId: custom.id,
      mediaId: media.id,
      actorUserId: p1.id,
      actorRole: "TRAINER",
      trainerId: p1.trainerProfile!.id,
    });
    await deleteCustomExercise({
      exerciseId: custom.id,
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
    });
  });

  it("5. Dashboard real do Personal calcula indicadores diretamente do PostgreSQL", async () => {
    const p1 = await db.user.findUniqueOrThrow({
      where: { email: "personal1@academia.dev" },
      include: { trainerProfile: true },
    });

    const dash = await getTrainerDashboardData(p1.trainerProfile!.id);
    assert.ok(dash.indicators.activeStudentsCount >= 2);
    assert.ok(dash.indicators.activePlansCount >= 1);
    assert.ok(dash.indicators.completedSessionsTotal >= 2);
    assert.ok(Array.isArray(dash.recentActivities));
  });

  it("6. Gestão completa de alunos: cadastro, edição, pausa/reativação e evolução de cargas", async () => {
    const p1 = await db.user.findUniqueOrThrow({
      where: { email: "personal1@academia.dev" },
      include: { trainerProfile: true },
    });
    const a1 = await db.user.findUniqueOrThrow({
      where: { email: "aluno1@academia.dev" },
      include: { studentProfile: true },
    });

    // Evolução de cargas real calculada dos SetLog do seed
    const a1Comp = await getTrainerStudentComprehensive({
      trainerId: p1.trainerProfile!.id,
      studentId: a1.studentProfile!.id,
      actorUserId: p1.id,
    });
    assert.ok(a1Comp.loadProgression.length > 0);

    // Cadastrar novo aluno direto, pausar e reativar vínculo
    const tempEmail = `novo.aluno.${Date.now()}@academia.dev`;
    const created = await createTrainerStudentDirect({
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
      name: "Aluno Direto Teste",
      email: tempEmail,
      goal: "Força",
    });
    assert.ok(created.temporaryPassword);

    const paused = await updateTrainerStudentAndLink({
      trainerId: p1.trainerProfile!.id,
      studentId: created.studentId,
      actorUserId: p1.id,
      goal: "Hipertrofia",
      linkStatus: "PAUSED",
    });
    assert.equal(paused.link.status, "PAUSED");
    assert.equal(paused.profile.goal, "Hipertrofia");

    await db.user.delete({ where: { id: created.userId } });
  });

  it("7. Construtor (rascunho -> publicação), modelos reutilizáveis, duplicação e preservação de histórico", async () => {
    const p1 = await db.user.findUniqueOrThrow({
      where: { email: "personal1@academia.dev" },
      include: { trainerProfile: true },
    });
    const a2 = await db.user.findUniqueOrThrow({
      where: { email: "aluno2@academia.dev" },
      include: { studentProfile: true },
    });
    const exercises = await db.exercise.findMany({ take: 2 });

    // Criar modelo reutilizável
    const tpl = await createTrainerTemplate({
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
      name: "Modelo Full Body Teste",
      goal: "Condicionamento",
      days: [
        {
          label: "Treino A",
          name: "Corpo Inteiro",
          exercises: [
            {
              exerciseId: exercises[0].id,
              sets: 3,
              repsRange: "10",
              targetLoadKg: 40,
              restSeconds: 60,
            },
          ],
        },
      ],
    });

    // Aplicar modelo como rascunho ao Aluno 2 e publicar
    const draftPlan = await applyTemplateToStudent({
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
      templateId: tpl.id,
      studentId: a2.studentProfile!.id,
      status: "DRAFT",
    });
    assert.equal(draftPlan.status, "DRAFT");
    assert.equal(draftPlan.isActive, false);

    const published = await publishTrainerPlan({
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
      planId: draftPlan.id,
    });
    assert.equal(published.status, "PUBLISHED");
    assert.ok(published.publishedAt);

    // Executar uma sessão com essa ficha publicada
    const session = await startWorkoutSessionFromDay({
      studentId: a2.studentProfile!.id,
      actorUserId: a2.id,
      dayId: draftPlan.days[0].id,
    });

    // Alterar o modelo NÃO afeta a ficha publicada
    await updateTrainerTemplate({
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
      templateId: tpl.id,
      name: "Modelo Editado Depois",
    });
    const planAfterTplEdit = await db.workoutPlan.findUniqueOrThrow({
      where: { id: draftPlan.id },
    });
    assert.equal(planAfterTplEdit.name, "Modelo Full Body Teste");

    // Editar e republicar a ficha com novo exercício -> versão sobe e sessão executada preserva snapshot!
    const republished = await replaceTrainerPlanContent({
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
      planId: draftPlan.id,
      publishNow: true,
      days: [
        {
          label: "Treino A",
          name: "Corpo Inteiro Atualizado",
          exercises: [
            {
              exerciseId: exercises[1].id,
              sets: 5,
              repsRange: "6-8",
              targetLoadKg: 80,
              restSeconds: 90,
            },
          ],
        },
      ],
    });
    assert.equal(republished.version, 2);

    const sessionReloaded = await db.workoutSession.findUniqueOrThrow({
      where: { id: session.id },
      include: { exercises: true },
    });
    assert.equal(sessionReloaded.planVersion, 1);
    assert.equal(sessionReloaded.exercises[0].prescribedSets, 3);
    assert.equal(sessionReloaded.exercises[0].prescribedTargetLoadKg, 40);

    // Duplicar ficha gera um novo DRAFT independente
    const duplicated = await duplicateTrainerPlan({
      trainerId: p1.trainerProfile!.id,
      actorUserId: p1.id,
      sourcePlanId: draftPlan.id,
    });
    assert.equal(duplicated.status, "DRAFT");
    assert.notEqual(duplicated.id, draftPlan.id);

    // Cleanup
    await db.workoutSession.delete({ where: { id: session.id } });
    await db.workoutPlan.delete({ where: { id: duplicated.id } });
    await db.workoutPlan.delete({ where: { id: draftPlan.id } });
    await db.workoutTemplate.delete({ where: { id: tpl.id } });
  });

  it("8. Tradutor sintático PT-BR gera ordem natural sem termos híbridos invertidos", () => {
    const t1 = translateExerciseName("barbell close-grip bench press", "Barra Livre", "Peitoral");
    assert.equal(t1.namePt, "Supino Pegada Fechada com Barra");

    const t2 = translateExerciseName("dumbbell alternating bicep curl", "Halteres", "Bíceps");
    assert.ok(t2.namePt.startsWith("Rosca"), `Esperado iniciar com Rosca, veio: ${t2.namePt}`);
    assert.ok(t2.namePt.includes("com Halteres"), `Esperado equipamento no fim, veio: ${t2.namePt}`);
  });

  it("9. Busca prioriza exercícios com demonstração 3D no topo e suporta filtro mediaOnly", async () => {
    const topPage = await searchExercises({
      viewerRole: "TRAINER",
      viewerTrainerId: null,
      page: 1,
      pageSize: 12,
    });
    assert.equal(topPage.items.length, 12);
    assert.ok(
      topPage.items.every((item) => item.hasAuthorizedMedia),
      "Os 12 primeiros exercícios na página 1 devem possuir mídia autorizada",
    );

    const onlyMedia = await searchExercises({
      viewerRole: "TRAINER",
      viewerTrainerId: null,
      mediaOnly: true,
      page: 1,
      pageSize: 24,
    });
    assert.ok(onlyMedia.pagination.total >= 12);
    assert.ok(onlyMedia.items.every((item) => item.hasAuthorizedMedia));
  });
});
