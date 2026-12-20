import "dotenv/config";
import {getSubstitutionsForExercise} from "../src/modules/biomechanics/substitution";
import {readPrivateExerciseMedia,saveUploadedExerciseMedia,removeExerciseMedia} from "../src/modules/exercises/media";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import { formatLocalDate } from "../src/lib/timezone";
import { applyExecutionCommand } from "../src/modules/execution/engine";
import { createRoutineScheduledItem, getStudentRoutine } from "../src/modules/routine/service";
import { recordManualRunningSession } from "../src/modules/running/service";
import {
  applyServerExecutionBatch,
  saveStudentWorkoutFeedback,
  startOrResumeStudentSession,
} from "../src/modules/student/service";
import {
  createTrainerPlan,
  getTrainerDashboardData,
} from "../src/modules/trainer/service";

describe("Fase 1 Bloco 3 — Aparelho Ocupado, Alternativos, Treino Híbrido, Dashboard e Notificações", () => {
  const suffix = String(Date.now());
  const createdUserIds: string[] = [];

  let trainerId = "";
  let trainerUserId = "";
  let studentId = "";
  let studentUserId = "";
  let exMain1 = "";
  let exMain2 = "";
  let exAltPrescribed = "";
  let exUnprescribed = "";

  before(async () => {
    const pwHash = await hashPassword("TesteBloco3@123");

    const tUser = await db.user.create({
      data: {
        name: `Personal B3 ${suffix}`,
        email: `trainer.b3.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "TRAINER",
        isActive: true,
        trainerProfile: { create: { cref: "777111-G/SP" } },
      },
      include: { trainerProfile: true },
    });
    trainerUserId = tUser.id;
    trainerId = tUser.trainerProfile!.id;
    createdUserIds.push(tUser.id);

    const sUser = await db.user.create({
      data: {
        name: `Aluno B3 ${suffix}`,
        email: `student.b3.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "STUDENT",
        isActive: true,
        lgpdConsentAt: new Date(),
        studentProfile: {
          create: { goal: "Híbrido", timezone: "America/Sao_Paulo" },
        },
      },
      include: { studentProfile: true },
    });
    studentUserId = sUser.id;
    studentId = sUser.studentProfile!.id;
    createdUserIds.push(sUser.id);

    await db.trainerStudent.create({
      data: { trainerId, studentId, status: "ACTIVE" },
    });

    const exercises = await db.exercise.findMany({
      where: { trainerId: null, isActive: true },
      take: 4,
      orderBy: { id: "asc" },
      select: { id: true, primaryMuscleId:true,equipmentId:true },
    });
    assert.equal(exercises.length, 4);
    // Par isolado com classificação revisada. Não altere a biblioteca global para testar.
    const createFixture = (name:string)=>db.exercise.create({data:{
      trainerId, namePt:name,nameEn:name,slug:name+"-"+suffix,primaryMuscleId:exercises[0].primaryMuscleId,
      equipmentId:exercises[0].equipmentId,classificationStatus:"VALIDATED",
      muscleRegion:"TEST_REGION",movementPattern:"TEST_PATTERN",executionAngle:"TEST_ANGLE",
      executionModality:"TEST_MODE",laterality:"BILATERAL",
    }});
    exMain1 = (await createFixture("source")).id;
    exMain2 = exercises[1].id;
    exAltPrescribed = (await createFixture('target')).id;
    exUnprescribed = exercises[3].id;
  });

  it("exige nova revisão das alternativas após alteração das limitações do aluno",async()=>{
    const a=await db.studentAnamnesis.create({data:{studentId,trainerId,reportedLimitations:"QA"}});
    try{
      const check=async (reviewed:boolean,date:Date)=>{
        const candidates=await getSubstitutionsForExercise({trainerId,studentId,sourceExerciseId:exMain1,prescriptionUpdatedAt:date,
          prescribedConfigs:[{exerciseId:exAltPrescribed,sets:3,repsRange:"8",restSeconds:30,targetLoadKg:10,restrictionsReviewed:reviewed}]});
        return candidates.find(c=>c.candidateExerciseId===exAltPrescribed)?.level;
      };
      assert.equal(await check(false,a.updatedAt),"REQUIRES_PROFESSIONAL_APPROVAL");
      assert.equal(await check(true,new Date(0)),"REQUIRES_PROFESSIONAL_APPROVAL");
      assert.equal(await check(true,a.updatedAt),"AUTHORIZED_DIRECT");
    }finally{await db.studentAnamnesis.delete({where:{id:a.id}})}
  });

  after(async () => {
    if (createdUserIds.length > 0) {
      await db.auditLog.deleteMany({
        where: { actorUserId: { in: createdUserIds } },
      });
      if (trainerId) await db.workoutPlan.deleteMany({where:{trainerId}});
      await db.exercise.deleteMany({where:{trainerId,id:{in:[exMain1,exAltPrescribed]}}});
      await db.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await db.$disconnect();
  });

  it("1. Aparelho ocupado (adiar + alternativa prescrita + bloqueio de não prescrita), treino híbrido, dashboard e notificações", async () => {
    const today = formatLocalDate(new Date(), "America/Sao_Paulo");

    // Cria ficha publicada híbrida com exercício alternativo prescrito no exercício 1
    const plan = await createTrainerPlan({
      trainerId,
      actorUserId: trainerUserId,
      studentId,
      name: "Plano Híbrido A+Corrida",
      goal: "Força + Resistência",
      status: "PUBLISHED",
      days: [
        {
          label: "Treino A",
          name: "Superior + Corrida",
          cardioConfig: {
            enabled: true,
            mode: "RUNNING",
            targetKm: 3,
            targetDurationMin: 20,
            notes: "Trote leve pós-musculação",
          },
          exercises: [
            {
              exerciseId: exMain1,
              sets: 1,
              repsRange: "10",
              targetLoadKg: 30,
              restSeconds: 45,
              alternativeExerciseIds: [exAltPrescribed],
              alternativeConfigsJson:[{exerciseId:exAltPrescribed,sets:1,repsRange:"10",targetLoadKg:28,restSeconds:45}],
            },
            {
              exerciseId: exMain2,
              sets: 1,
              repsRange: "12",
              targetLoadKg: 20,
              restSeconds: 45,
              alternativeExerciseIds: [],
            },
          ],
        },
      ],
    });

    const mediaActor={exerciseId:exMain1,actorUserId:trainerUserId,actorRole:"TRAINER" as const,trainerId};
    const gif=Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==","base64");
    const media=await saveUploadedExerciseMedia({...mediaActor,buffer:gif,fileName:"demo.gif",mimeType:"image/gif",sourceLicense:"Direitos próprios"});
    try {
      const owner={id:trainerUserId,role:"TRAINER" as const,trainerId,studentId:null,isActive:true,email:"",name:""};
      const viewer={...owner,id:studentUserId,role:"STUDENT" as const,trainerId:null,studentId};
      assert.equal(media.url,"/api/exercise-media/"+media.id);
      assert.deepEqual((await readPrivateExerciseMedia(media.id,owner)).data,gif);
      assert.deepEqual((await readPrivateExerciseMedia(media.id,viewer)).data,gif);
      await assert.rejects(()=>readPrivateExerciseMedia(media.id,{...viewer,studentId:"unrelated"}),{status:404});
      await assert.rejects(()=>readPrivateExerciseMedia(media.id,{...owner,trainerId:"unrelated"}),{status:404});
      await assert.rejects(()=>readPrivateExerciseMedia("../"+media.id,owner),{status:404});
    } finally {
      await removeExerciseMedia({...mediaActor,mediaId:media.id});
    }
    const dayA = plan.days[0];
    const started = await startOrResumeStudentSession({
      studentId,
      dayId: dayA.id,
      actorUserId: studentUserId,
      forceNew: true,
    });

    assert.equal(started.executionState.hybridCardio?.enabled, true);
    assert.equal(started.executionState.hybridCardio?.targetKm, 3);
    assert.equal(
      started.executionState.exercises[0].prescribedAlternatives?.length,
      1,
    );

    const firstExSessionId = started.executionState.exercises[0].id;
    const secondExSessionId = started.executionState.exercises[1].id;

    // 1. Tentativa de substituição por exercício NÃO autorizado pelo personal falha no motor
    const unauthorizedSub = applyExecutionCommand(started.executionState, {
      type: "SUBSTITUTE_WITH_ALTERNATIVE",
      clientMutationId: `unauth-sub-${suffix}`,
      exerciseSessionId: firstExSessionId,
      alternativeExerciseId: exUnprescribed,
    });
    assert.equal(unauthorizedSub.applied, false);
    assert.ok(unauthorizedSub.reason?.includes("ALTERNATIVE_NOT_PRESCRIBED"));

    // 2. Adiar exercício ocupado move para o fim da fila sem marcar como pulado + substituir por alternativa autorizada
    const syncedBatch = await applyServerExecutionBatch({
      studentId,
      sessionId: started.executionState.sessionId,
      actorUserId: studentUserId,
      commands: [
        {
          type: "DEFER_BUSY_EXERCISE",
          clientMutationId: `defer-${suffix}`,
          exerciseSessionId: firstExSessionId,
        },
        {
          type: "SUBSTITUTE_WITH_ALTERNATIVE",
          clientMutationId: `sub-${suffix}`,
          exerciseSessionId: firstExSessionId,
          alternativeExerciseId: exAltPrescribed,
          reason: "Máquina ocupada",
        },
        {
          type: "COMPLETE_SET",
          clientMutationId: `set-2-${suffix}`,
          exerciseSessionId: secondExSessionId,
          reps: 12,
          loadKg: 22,
        },
        {
          type: "SKIP_REST",
          clientMutationId: `skipr-${suffix}`,
        },
        {
          type: "COMPLETE_SET",
          clientMutationId: `set-1-${suffix}`,
          exerciseSessionId: firstExSessionId,
          reps: 10,
          loadKg: 28,
        },
        {
          type: "FINISH_WORKOUT",
          clientMutationId: `fin-${suffix}`,
          mode: "AUTO",
        },
      ],
    });

    assert.equal(syncedBatch.rejected.length, 0);
    assert.equal(syncedBatch.summary.finalStatus, "COMPLETED");

    // Verifica persistência no banco da substituição e reordenação
    const subExRow = await db.exerciseSession.findUniqueOrThrow({
      where: { id: firstExSessionId },
    });
    assert.equal(subExRow.exerciseId, exAltPrescribed);
    assert.equal(subExRow.substitutedFromExerciseId, exMain1);
    assert.equal(subExRow.orderIndex, 1);


    const logs=await db.exerciseSubstitutionLog.findMany({where:{exerciseSessionId:firstExSessionId}});
    assert.equal(logs.length,1);
    assert.equal(logs[0].loadUsedKg,28);
    assert.equal(logs[0].setsCompleted,1);
    assert.equal(logs[0].executedExerciseId,exAltPrescribed);
    assert.equal(logs[0].originalExerciseId,exMain1);

    // 3. Feedback pós-treino
    await saveStudentWorkoutFeedback({
      studentId,
      sessionId: started.executionState.sessionId,
      actorUserId: studentUserId,
      difficultyRating: "ADEQUATE",
      painReported: false,
      comment: "Troca pela alternativa funcionou muito bem.",
    });

    // Notificações WORKOUT_COMPLETED e FEEDBACK_RECEIVED foram enviadas ao personal
    const trainerNotifs = await db.notification.findMany({
      where: { userId: trainerUserId },
    });
    const notifTypes = new Set(trainerNotifs.map((n) => n.type));
    assert.ok(notifTypes.has("WORKOUT_COMPLETED"));
    assert.ok(notifTypes.has("FEEDBACK_RECEIVED"));

    // 4. Registra corrida pós-treino + avaliação agendada para validar Dashboard e Minha Rotina sem duplicar
    await recordManualRunningSession(studentId, {
      environment: "STREET",
      localDate: today,
      distanceKm: 3,
      durationSeconds: 1100,
      linkedWorkoutDayId: dayA.id,
    });
    await createRoutineScheduledItem(
      trainerId,
      studentId,
      {
        type: "PHYSICAL_ASSESSMENT",
        title: "Avaliação Híbrida",
        scheduledDate: today,
      },
      trainerUserId,
    );

    const dashboard = await getTrainerDashboardData(trainerId);
    assert.equal(dashboard.indicators.completedSessionsTotal, 1);
    assert.equal(dashboard.indicators.completedRunsTotal, 1);
    assert.equal(dashboard.indicators.pendingAssessmentsCount, 1);

    const routine = await getStudentRoutine(studentId, today);
    const workoutItems = routine.activities.filter((a) => a.category === "WORKOUT");
    const runItems = routine.activities.filter((a) => a.category === "RUNNING");
    assert.equal(workoutItems.length, 1);
    assert.equal(workoutItems[0].completed, true);
    assert.equal(runItems.length, 1);
    assert.equal(runItems[0].completed, true);
  });
});
