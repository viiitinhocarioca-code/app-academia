import "dotenv/config";
import { reviewProgram } from "../src/modules/programs/review";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { createPeriodizationPlan, syncPeriodizationToRoutine } from "../src/modules/periodization/service";
import { createTrainingProgram, duplicateTrainingProgram, listTrainingPrograms, recommendProgramsForProfile } from "../src/modules/programs/service";
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockDates } from "../src/modules/periodization/dates";
test("Recorrência semanal inclusiva, sem duplicar e com virada de ano", () => {
  assert.deepEqual(blockDates(new Date("2026-12-28"), new Date("2027-01-04"), [1,1,5]), ["2026-12-28","2027-01-01","2027-01-04"]);
  assert.deepEqual(blockDates(new Date("2026-12-28"),new Date("2027-01-04"),[]), ["2026-12-28"]);
  assert.throws(() => blockDates(new Date("2026-12-28"),new Date("2028-01-04"),[1]));
});

test("Versão privada, isolamento e revisão transacional dos compromissos futuros", async () => {
  const suffix = randomUUID();
  const trainer = await db.user.create({
    data: { name:"Teste", passwordHash:"!", email:suffix+"@test.local", role:"TRAINER", trainerProfile:{create:{}} },
    include:{trainerProfile:true},
  });
  const users=[trainer.id];
  try {
    const trainerId=trainer.trainerProfile!.id;
    const student=await db.user.create({
      data:{name:"Aluno",passwordHash:"!",email:"s"+suffix+"@test.local",role:"STUDENT",studentProfile:{create:{}}},
      include:{studentProfile:true}
    });
    users.push(student.id);
    const studentId=student.studentProfile!.id;
    await db.trainerStudent.create({data:{trainerId,studentId,status:"ACTIVE"}});
    const ex=await db.exercise.findFirstOrThrow({where:{trainerId:null,isActive:true}});
    const program=await createTrainingProgram(trainer.id,{
      name:suffix,description:"Programa",category:"TEST",goal:"Teste",level:"BEGINNER",
      modality:"STRENGTH",divisionType:"SINGLE",frequencyPerWeek:1,estimatedMinutes:30,
      plannedWeeks:1,environmentType:"HOME",referencesText:"Fonte de teste",
      daysJson:[{label:"A",name:"A",exercises:[{exerciseId:ex.id,namePt:ex.namePt,sets:2,repsRange:"6"}]}],
    });
    assert.equal((await listTrainingPrograms({userId:student.id,search:suffix})).length,0);
    await assert.rejects(duplicateTrainingProgram(student.id,program.id),{code:"FORBIDDEN_PROGRAM"});
    const copy=await duplicateTrainingProgram(trainer.id,program.id);
    assert.equal(copy.version,program.version+1);
    assert.ok(!(await recommendProgramsForProfile(trainer.id,{availableEquipment:[]})).some(row=>row.program.id===program.id));
    const admin = await db.user.create({data:{
      role:"ADMIN",name:"Revisor",passwordHash:"!",email:"admin"+suffix+"@test.local",
    }});
    users.push(admin.id);
    await assert.rejects(reviewProgram(trainer.id,program.id,"SUBMIT"),{code:"STALE_REVIEW"});
    await db.trainingProgram.update({where:{id:program.id},data:{validationStatus:"VALIDATED"}});
    const submitted=await reviewProgram(trainer.id,program.id,"SUBMIT");
    await assert.rejects(reviewProgram(trainer.id,program.id,"SUBMIT"),{code:"ALREADY_SUBMITTED"});
    await assert.rejects(reviewProgram(trainer.id,submitted.id,"PUBLISH"),{code:"FORBIDDEN_REVIEW"});
    assert.equal((await listTrainingPrograms({userId:student.id,search:suffix})).length,0);
    await reviewProgram(admin.id,submitted.id,"PUBLISH");
    const published=await listTrainingPrograms({userId:student.id,search:suffix});
    assert.deepEqual(published.map(p=>p.id),[submitted.id]);
    assert.equal((await db.trainingProgram.findUniqueOrThrow({where:{id:program.id}})).scope,"PRIVATE");
    await assert.rejects(reviewProgram(admin.id,submitted.id,"REJECT"),{code:"STALE_REVIEW"});
    const date=(n:number)=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
    const input={studentId,name:suffix,startsAt:date(2),endsAt:date(8),blocks:[
      {title:"Atividade",startsAt:date(2),endsAt:date(8),phaseType:"CUSTOM",daysOfWeek:[1,3,5]}
    ]};
    const original=await createPeriodizationPlan(trainerId,trainer.id,input);
    assert.equal(await syncPeriodizationToRoutine(original.id,trainerId),0);
    const revise=()=>createPeriodizationPlan(trainerId,trainer.id,{...input,replacesId:original.id,
      blocks:[{...input.blocks[0],title:"Revisão",daysOfWeek:[2,4]}]});
    await revise();
    await assert.rejects(revise(),{code:"STALE_PLAN"});
    const rows=await db.routineScheduledItem.findMany({where:{studentId}});
    assert.equal(rows.filter(r=>r.status==="CANCELLED").length,3);
    assert.equal(rows.filter(r=>r.status==="PENDING" && r.title==="Revisão").length,2);
  } finally {
    await db.user.deleteMany({where:{id:{in:users}}});
    await db.$disconnect();
  }
});