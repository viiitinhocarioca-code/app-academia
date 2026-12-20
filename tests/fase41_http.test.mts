import "dotenv/config";
import {test} from "node:test";
import {spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
import {db} from "../src/lib/db";
import {hashPassword} from "../src/lib/crypto";

test("Build local · login, áreas protegidas, permissões de contato e financeiro",async()=>{
  assert.ok(["localhost","127.0.0.1"].includes(new URL(process.env.DATABASE_URL!).hostname));
  const port=38000+Math.floor(Math.random()*10000);
  const root="http://127.0.0.1:"+port;
  const server=spawn(process.execPath,[".next/standalone/server.js"],{
    windowsHide:true,stdio:"inherit",env:{...process.env,PORT:String(port),HOSTNAME:"127.0.0.1"}
  });
  const ids:string[]=[];
  const request=(path:string,cookie="",data?:object,method=data?"POST":"GET")=>fetch(root+path,{
    method,redirect:"manual",headers:{"content-type":"application/json",cookie},body:data?JSON.stringify(data):undefined
  });
  try{
    for(let i=0;i<60;i++){
      assert.equal(server.exitCode,null);
      try{if((await request("/login")).ok)break}catch{}
      await delay(250);
    }
    assert.equal((await request("/api/consulting/dashboard")).status,401);
    for(const path of ["/admin/programas","/personal/programas","/personal/periodizacao"]){
      const res=await request(path);
      assert.ok([307,308].includes(res.status)|| (await res.text()).includes("NEXT_REDIRECT"),path);
    }
    const password=randomUUID()+"Aa1!";
    const passwordHash=await hashPassword(password);
    const email=()=>randomUUID()+"@test.local";
    const trainer=await db.user.create({data:{name:"QA Personal",email:email(),passwordHash,role:"TRAINER",trainerProfile:{create:{approvalStatus:"APPROVED"}}},include:{trainerProfile:true}});
    ids.push(trainer.id);
    const student=await db.user.create({data:{name:"QA Aluno",email:email(),passwordHash,role:"STUDENT",studentProfile:{create:{trainerLinks:{create:{trainerId:trainer.trainerProfile!.id}}}}}});
    ids.push(student.id);
    const nutri=await db.user.create({data:{name:"QA Nutri",email:email(),passwordHash,role:"NUTRITIONIST",nutritionistProfile:{create:{approvalStatus:"APPROVED"}}}});
    ids.push(nutri.id);
    const admin=await db.user.create({data:{name:"QA Admin",email:email(),passwordHash,role:"ADMIN"}});
    ids.push(admin.id);
    async function login(user:{email:string}){
      const res=await request("/api/auth/login","",{email:user.email,password});
      assert.equal(res.status,200);
      return res.headers.get("set-cookie")!.split(";")[0];
    }
    const [p,a,n,adm]=await Promise.all([trainer,student,nutri,admin].map(login));
    for(const [cookie,paths] of [
      [p,["/personal/programas","/personal/periodizacao","/personal/importar","/personal/consultoria","/api/programs","/api/consulting/plans","/api/exercises/substitution-presets"]],
      [n,["/nutri/importar","/nutri/consultoria","/api/consulting/dashboard"]],
      [a,["/app/consultoria","/app/academias","/api/student/gyms","/api/student/clinic-records"]],
      [adm,["/admin/programas"]]
    ] as const){
      for(const path of paths){
        const res=await request(path,cookie);
        assert.equal(res.status,200,path);
        assert.doesNotMatch(await res.text(),/NEXT_REDIRECT|NEXT_HTTP_ERROR_FALLBACK/,path);
      }
    }
    assert.equal((await request("/api/consulting/dashboard",a)).status,403);
    assert.equal((await request("/api/admin/biomechanics",p)).status,403);
    assert.equal((await request("/api/admin/biomechanics",adm)).status,200);
    const sample=await db.exercise.findFirstOrThrow({where:{trainerId:null,isCustom:false,isActive:true}});
    const custom=await (await request("/api/exercises",p,{namePt:"QA "+randomUUID(),primaryMuscleId:sample.primaryMuscleId,equipmentId:sample.equipmentId,
      muscleRegion:"teste",movementPattern:"teste",instructions:"Exclusivo para teste",submitForGlobalReview:true})).json();
    assert.equal(custom.exercise.isCustom,true);
    assert.equal(custom.exercise.globalSubmissionStatus,"PENDING_REVIEW");
    const review={id:custom.exercise.id,updatedAt:custom.exercise.updatedAt,confirmed:true,
      muscleRegion:"teste",movementPattern:"teste",executionAngle:"teste",executionModality:"teste",gripType:"teste",resistanceType:"teste",
      stabilityProfile:"teste",laterality:"teste",jointsInvolved:["teste"],technicalReferences:["Referência de teste"]};
    assert.equal((await request("/api/admin/biomechanics",adm,review,"PATCH")).status,403);
    await db.trainerProfile.create({data:{userId:admin.id,approvalStatus:"APPROVED",cref:"QA-test-only"}});
    assert.equal((await request("/api/admin/biomechanics",adm,review,"PATCH")).status,200);
    assert.equal((await request("/api/admin/biomechanics",adm,review,"PATCH")).status,409);
    const validated=await db.exercise.findUniqueOrThrow({where:{id:custom.exercise.id}});
    assert.equal(validated.classificationStatus,"VALIDATED");
    assert.equal(validated.trainerId,trainer.trainerProfile!.id);
    assert.equal((await request("/api/exercises/"+validated.id,n)).status,403);
    const preview=await request("/api/imports",p,{professionalRole:"TRAINER",fileFormat:"CSV",fileName:"qa.csv",targetType:"WORKOUTS",
      contentBase64:Buffer.from("studentEmail,planName,dayLabel,exerciseName,sets,repsRange,restSeconds\\n".replace("\\n","\n")+student.email+",QA,A,id:"+sample.id+",3,10,60\n"+student.email+",QA,A,SemCorrespondenciaQA,2,12,90").toString("base64")});
    const job=(await preview.json()).job;
    assert.equal(job.validRows,0);
    assert.equal(job.errorRows,2);
    assert.equal((await request("/api/imports?job="+job.id,n)).status,404);
    assert.equal((await request("/api/imports",a)).status,403);
    assert.equal((await request("/api/consulting/plans",p,{whatsappEnabled:true,whatsappNumber:"11999998888"},"PATCH")).status,200);
    assert.equal((await (await request("/api/student/whatsapp-context",a)).json()).trainer.phoneDigits,"5511999998888");
    const plan=await (await request("/api/consulting/plans",p,{name:"QA Serviço",amountCents:8700})).json();
    assert.ok(plan.plan?.id);
    const payload={studentUserId:student.id,planId:plan.plan.id,invoiceCount:2,reminderDays:[]};
    assert.equal((await request("/api/consulting/contracts",n,payload)).status,403);
    assert.equal((await request("/api/consulting/contracts",p,payload)).status,201);
    const list=await (await request("/api/consulting/invoices",a)).json();
    assert.equal(list.invoices.length,2);
    assert.equal((await request("/api/consulting/invoices",p,{invoiceId:list.invoices[0].id,status:"PAID",paymentSource:"EXTERNAL_CONFIRMED"},"PATCH")).status,400);
    assert.equal((await (await request("/api/consulting/dashboard",n)).json()).invoices.length,0);
  }finally{
    server.kill();
    await db.exercise.deleteMany({where:{trainer:{userId:{in:ids}},isCustom:true,namePt:{startsWith:"QA "}}});
    await db.user.deleteMany({where:{id:{in:ids}}});
    await db.$disconnect();
  }
});
