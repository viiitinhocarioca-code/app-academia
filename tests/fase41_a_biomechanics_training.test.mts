import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import { classifyExerciseBiomechanics } from "../src/modules/biomechanics/classifier";
import {
  evaluateExerciseSubstitutionPair,
  recordSubstitutionLogEntry,
  upsertSubstitutionPreset,
} from "../src/modules/biomechanics/substitution";
import { buildMethodStepGuidance, TRAINING_METHODS } from "../src/modules/biomechanics/training-methods";
import { applyExecutionCommand } from "../src/modules/execution/engine";
import type { WorkoutExecutionState } from "../src/modules/execution/contracts";
import { HttpError } from "../src/modules/tenant/guard";
import {
  addEquipmentToGym,
  createGymFacility,
  linkStudentToGym,
  setStudentTravelMode,
} from "../src/modules/gyms/service";

const tag = crypto.randomBytes(4).toString("hex");
const createdUserIds: string[] = [];

after(async () => {
  if (createdUserIds.length > 0) {
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await db.$disconnect();
});

describe("Fase 4.1-A — Biomecânica, Substituição, Métodos Avançados & Academias", () => {
  it("diferencia região clavicular (superior) de esternocostal (reto) e abdominal (declinado) e rejeita substituição incompatível", () => {
    const incline = classifyExerciseBiomechanics({
      nameEn: "Incline Dumbbell Bench Press",
      namePt: "Supino Inclinado com Halteres",
      bodyPart: "chest",
      targetMuscle: "pectorals",
      equipmentSlug: "dumbbell",
    });
    const flat = classifyExerciseBiomechanics({
      nameEn: "Barbell Bench Press",
      namePt: "Supino Reto com Barra",
      bodyPart: "chest",
      targetMuscle: "pectorals",
      equipmentSlug: "barbell",
    });
    const decline = classifyExerciseBiomechanics({
      nameEn: "Decline Bench Press",
      namePt: "Supino Declinado",
      bodyPart: "chest",
      targetMuscle: "pectorals",
      equipmentSlug: "barbell",
    });

    assert.equal(incline.muscleRegion, "PECTORAL_CLAVICULAR_UPPER");
    assert.equal(flat.muscleRegion, "PECTORAL_STERNOCOSTAL_MID");
    assert.equal(decline.muscleRegion, "PECTORAL_ABDOMINAL_LOWER");

    // PROVA OBRIGATÓRIA: supino inclinado NÃO aceita supino reto automaticamente!
    const evalIncompat = evaluateExerciseSubstitutionPair({
      source: {
        id: "ex-incline",
        primaryMuscleId: "chest",
        muscleRegion: incline.muscleRegion,
        movementPattern: incline.movementPattern,
        executionAngle: incline.executionAngle,
        classificationStatus: "VALIDATED",
      },
      candidate: {
        id: "ex-flat",
        primaryMuscleId: "chest",
        muscleRegion: flat.muscleRegion,
        movementPattern: flat.movementPattern,
        executionAngle: flat.executionAngle,
        classificationStatus: "VALIDATED",
        equipmentId: "barbell",
      },
      allowSubstitution: true,
      authorizedIds: new Set(),
      blockedIds: new Set(),
    });
    assert.equal(evalIncompat.level, "INCOMPATIBLE");

    // Inclinado -> Inclinado com regra validada => AUTHORIZED_DIRECT
    const evalCompat = evaluateExerciseSubstitutionPair({
      source: {
        id: "ex-incline",
        primaryMuscleId: "chest",
        muscleRegion: "PECTORAL_CLAVICULAR_UPPER",
        movementPattern: "PUSH_INCLINED",
        executionAngle: "INCLINE_30_45",
        classificationStatus: "VALIDATED",
      },
      candidate: {
        id: "ex-incline-machine",
        primaryMuscleId: "chest",
        muscleRegion: "PECTORAL_CLAVICULAR_UPPER",
        movementPattern: "PUSH_INCLINED",
        executionAngle: "INCLINE_30_45",
        classificationStatus: "VALIDATED",
        equipmentId: "machine",
      },
      allowSubstitution: true,
      authorizedIds: new Set(),
      blockedIds: new Set(),
      curatedRuleLevel: "AUTHORIZED_DIRECT",
    });
    assert.equal(evalCompat.level, "AUTHORIZED_DIRECT");

    // Exercício UNCLASSIFIED nunca participa de substituição automática
    const evalUnclass = evaluateExerciseSubstitutionPair({
      source: {
        id: "ex-incline",
        primaryMuscleId: "chest",
        muscleRegion: "PECTORAL_CLAVICULAR_UPPER",
        movementPattern: "PUSH_INCLINED",
        executionAngle: "INCLINE_30_45",
        classificationStatus: "VALIDATED",
      },
      candidate: {
        id: "ex-unclass",
        primaryMuscleId: "chest",
        muscleRegion: null,
        movementPattern: null,
        executionAngle: null,
        classificationStatus: "UNCLASSIFIED",
        equipmentId: "machine",
      },
      allowSubstitution: true,
      authorizedIds: new Set(),
      blockedIds: new Set(),
    });
    assert.equal(evalUnclass.level, "INCOMPATIBLE");
  });

  it("motor de execução protege blocos obrigatórios (BI_SET/WARMUP) e não transfere carga automaticamente na substituição", () => {
    assert.equal(TRAINING_METHODS.length, 15);
    assert.ok(buildMethodStepGuidance("DROP_SET", { drops: 2, dropReductionPct: 20 }).length >= 3);

    const baseState: WorkoutExecutionState = {
      sessionId: "s1",
      clientSessionUuid: "u1",
      planId: "p1",
      planName: "Treino A",
      planVersion: 1,
      dayId: "d1",
      dayLabel: "A",
      machineState: "SET_IN_PROGRESS",
      stateBeforePause: null,
      currentExerciseIndex: 0,
      startedAtMs: 1000,
      pausedAtMs: null,
      finishedAtMs: null,
      rest: null,
      processedMutationIds: [],
      notes: null,
      exercises: [
        {
          id: "es1",
          exerciseId: "ex-a",
          name: "Supino Inclinado Halteres",
          muscleGroup: "Peitoral",
          equipment: "Halter",
          orderIndex: 0,
          prescribedSets: 3,
          prescribedReps: "10",
          prescribedTargetLoadKg: 40,
          lastLoadKg: 36,
          prescribedRestSeconds: 90,
          instructions: [],
          trainerNotes: null,
          trainingMethod: "BI_SET",
          blockOrderLocked: true,
          allowReorder: false,
          status: "PENDING",
          skippedReason: null,
          completedAt: null,
          sets: [],
          prescribedAlternatives: [
            {
              exerciseId: "ex-b",
              name: "Supino Inclinado Máquina",
              muscleGroup: "Peitoral",
              equipment: "Máquina",
              targetLoadKg: null,
              lastLoadKg: null,
            },
          ],
        },
        {
          id: "es2",
          exerciseId: "ex-c",
          name: "Crucifixo",
          muscleGroup: "Peitoral",
          equipment: "Polia",
          orderIndex: 1,
          prescribedSets: 3,
          prescribedReps: "12",
          prescribedTargetLoadKg: 15,
          lastLoadKg: 15,
          prescribedRestSeconds: 60,
          instructions: [],
          trainerNotes: null,
          status: "PENDING",
          skippedReason: null,
          completedAt: null,
          sets: [],
        },
      ],
    };

    const block = {...baseState,exercises:baseState.exercises.map(e=>({...e,blockId:"par",trainingMethod:"BI_SET"}))};
    const complete=(state:WorkoutExecutionState,id:string,mutation:string)=>applyExecutionCommand(state,{
      type:"COMPLETE_SET",exerciseSessionId:id,clientMutationId:mutation,reps:8,loadKg:12,
    });
    assert.equal(complete(block,"es2","early").applied,false);
    for (const method of ["REST_PAUSE","DROP_SET"]) {
      const stages = {...baseState,exercises:baseState.exercises.map(e=>({...e,trainingMethod:method,prescribedSets:4,methodConfig:{subSets:1,shortPauseSeconds:12}}))};
      const main=complete(stages,"es1","stage0").state;
      assert.equal(main.rest?.durationSeconds??0,method==="DROP_SET"?0:12);
      assert.equal(main.exercises[0].sets[0].subSetIndex,0);
      const afterStage=complete(main,"es1","stage1").state;
      assert.equal(afterStage.exercises[0].sets[1].subSetIndex,1);
      assert.equal(afterStage.rest?.durationSeconds,90);
      assert.equal(afterStage.exercises[0].status,"IN_PROGRESS");
    }
    const first = complete(block,"es1","first").state;
    assert.equal(first.currentExerciseIndex,1);
    assert.equal(first.rest,null);
    const second = complete(first,"es2","second").state;
    assert.equal(second.currentExerciseIndex,0);
    assert.equal(second.rest?.durationSeconds,60);
    // Bloqueia adiar exercício de BI_SET
    const deferRes = applyExecutionCommand(baseState, {
      type: "DEFER_BUSY_EXERCISE",
      exerciseSessionId: "es1",
      clientMutationId: "m1",
    });
    assert.equal(deferRes.applied, false);
    assert.ok(deferRes.reason?.includes("REORDER_BLOCKED_PROTECTED_BLOCK"));

    // Substituição autorizada NÃO copia carga 40kg/36kg do exercício original!
    const subRes = applyExecutionCommand(baseState, {
      type: "SUBSTITUTE_WITH_ALTERNATIVE",
      exerciseSessionId: "es1",
      alternativeExerciseId: "ex-b",
      clientMutationId: "m2",
    });
    assert.equal(subRes.applied, true);
    assert.equal(subRes.state.exercises[0].exerciseId, "ex-b");
    assert.equal(subRes.state.exercises[0].prescribedTargetLoadKg, null);
    assert.equal(subRes.state.exercises[0].lastLoadKg, null);
    assert.equal(subRes.state.exercises[0].substitutedFromExerciseId, "ex-a");
  });

  it("bloqueia até alternativas prescritas com região, equipamento ou revisão inconsistentes", () => {
    const source={id:"a",primaryMuscleId:"peitoral",muscleRegion:"clavicular",movementPattern:"push",executionAngle:"inclinado",classificationStatus:"VALIDATED"};
    const candidate={...source,id:"b",equipmentId:"halter"};
    const evaluate=(patch:Partial<typeof candidate>={},equipment=["halter"],authorized=["b"])=>evaluateExerciseSubstitutionPair({
      source,candidate:{...candidate,...patch},allowSubstitution:true,authorizedIds:new Set(authorized),blockedIds:new Set(),availableGymEquipmentIds:new Set(equipment)
    }).level;
    assert.equal(evaluate(),"AUTHORIZED_DIRECT");
    assert.equal(evaluate({muscleRegion:"esternocostal"}),"INCOMPATIBLE");
    assert.equal(evaluate({executionAngle:"reto"}),"INCOMPATIBLE");
    assert.equal(evaluate({classificationStatus:"AUTO_CLASSIFIED_PENDING_REVIEW"}),"INCOMPATIBLE");
    assert.equal(evaluate({},[]),"INCOMPATIBLE");
    assert.equal(evaluate({},["halter"],[]),"REQUIRES_PROFESSIONAL_APPROVAL");
  });

  it("persiste academias, equipamentos, modo viagem, presets e log de substituição", async () => {
    const trainer = await db.user.create({
      data: {
        name: `Trainer 41A ${tag}`,
        email: `tr41a-${tag}@test.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "TRAINER",
        trainerProfile: { create: { approvalStatus: "APPROVED" } },
      },
      include: { trainerProfile: true },
    });
    const student = await db.user.create({
      data: {
        name: `Student 41A ${tag}`,
        email: `st41a-${tag}@test.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "STUDENT",
        studentProfile: { create: {} },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(trainer.id, student.id);

    const anyEq = await db.equipment.findFirstOrThrow();
    const anyExercises = await db.exercise.findMany({ take: 2, where: { isActive: true } });
    assert.equal(anyExercises.length, 2);

    const gym = await createGymFacility(trainer.id, {
      name: `Academia 41A ${tag}`,
      environmentType: "HOTEL",
      trainerId: trainer.trainerProfile!.id,
    });
    await addEquipmentToGym(trainer.id, gym.id, { equipmentId: anyEq.id, quantity: 2 });
    // H-02: aluno sem vínculo NÃO pode acessar academia privada
    await assert.rejects(
      () =>
        linkStudentToGym({
          studentId: student.studentProfile!.id,
          gymId: gym.id,
          isPrimary: true,
          setActive: true,
        }),
      (e: unknown) => e instanceof HttpError && e.code === "FORBIDDEN_GYM",
    );
    await db.trainerStudent.create({
      data: {
        trainerId: trainer.trainerProfile!.id,
        studentId: student.studentProfile!.id,
        status: "ACTIVE",
      },
    });
    const ctx = await linkStudentToGym({
      studentId: student.studentProfile!.id,
      gymId: gym.id,
      isPrimary: true,
      setActive: true,
    });
    assert.equal(ctx.activeGymId, gym.id);

    const travel = await setStudentTravelMode({
      studentId: student.studentProfile!.id,
      active: true,
      environmentType: "HOTEL",
    });
    assert.equal(travel.travelModeActive, true);

    const preset = await upsertSubstitutionPreset(trainer.id, {
      name: `Preset ${tag}`,
      sourceExerciseId: anyExercises[0].id,
      alternativeConfigs: [{ exerciseId: anyExercises[1].id, sets: 4, repsRange: "10-12" }],
    });
    assert.ok(preset.id);

    const log = await recordSubstitutionLogEntry({
      studentId: student.studentProfile!.id,
      trainerId: trainer.trainerProfile!.id,
      originalExerciseId: anyExercises[0].id,
      executedExerciseId: anyExercises[1].id,
      reason: "Aparelho ocupado",
      authorizationType: "PRESET",
      loadUsedKg: 25,
    });
    assert.equal(log.loadUsedKg, 25);
  });
});
