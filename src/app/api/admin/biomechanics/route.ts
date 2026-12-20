import { z } from "zod";
import {db} from "@/lib/db";
import {handleApiError} from "@/lib/api-utils";
import {requireAuth,assertRole,HttpError} from "@/modules/tenant/guard";

const field=z.string().trim().min(2).max(120);
const review=z.object({
  id:field,updatedAt:z.iso.datetime(),confirmed:z.literal(true),
  muscleRegion:field,movementPattern:field,executionAngle:field,executionModality:field,
  resistanceType:field,stabilityProfile:field,laterality:field,gripType:field,
  jointsInvolved:z.array(field).min(1).max(20),
  technicalReferences:z.array(z.string().trim().min(10).max(500)).min(1).max(12),
});
export async function GET(request:Request){
  try{
    const user=await requireAuth();
    assertRole(user,["ADMIN"]);
    const sp=new URL(request.url).searchParams;
    const q=sp.get("q")?.trim().slice(0,100);
    const where={isActive:true,classificationStatus:{not:"VALIDATED"},
      ...(sp.get("custom")==="1"?{globalSubmissionStatus:"PENDING_REVIEW",isCustom:true}:{trainerId:null,isCustom:false,organizationId:null}),
      ...(q?{namePt:{contains:q,mode:"insensitive" as const}}:{})};
    const [total,items]=await Promise.all([
      db.exercise.count({where}),
      db.exercise.findMany({where,take:20,orderBy:[{exerciseSessions:{_count:"desc"}},{workoutExercises:{_count:"desc"}},{id:"asc"}],
        select:{id:true,namePt:true,nameEn:true,updatedAt:true,muscleRegion:true,movementPattern:true,executionAngle:true,
          executionModality:true,resistanceType:true,stabilityProfile:true,laterality:true,gripType:true,jointsInvolved:true,
          technicalReferences:true,instructions:true,secondaryMuscles:true,primaryMuscle:{select:{namePt:true}},
          equipment:{select:{namePt:true}},_count:{select:{exerciseSessions:true,workoutExercises:true}}}})
    ]);
    return Response.json({items,total});
  }catch(e){return handleApiError(e)}
}
export async function PATCH(request:Request){
  try{
    const user=await requireAuth();
    assertRole(user,["ADMIN"]);
    const {id,updatedAt,confirmed,...data}=review.parse(await request.json());
    await db.$transaction(async tx=>{
      const reviewer=await tx.trainerProfile.findFirst({where:{userId:user.id,approvalStatus:"APPROVED"},select:{id:true,cref:true}});
      if(!reviewer?.cref?.trim())throw new HttpError(403,"REVIEWER","A validação requer administrador com perfil de personal aprovado e CREF cadastrado.");
      const previous=await tx.exercise.findFirst({where:{id,isActive:true,updatedAt:new Date(updatedAt),classificationStatus:{not:"VALIDATED"},
        OR:[{trainerId:null,isCustom:false,organizationId:null},{isCustom:true,globalSubmissionStatus:"PENDING_REVIEW",trainerId:{not:reviewer.id}}]}});
      if(!previous)throw new HttpError(409,"STALE","Registro indisponível ou alterado. Recarregue a fila.");
      const result=await tx.exercise.updateMany({where:{id,updatedAt:previous.updatedAt},data:{
        ...data,classificationStatus:"VALIDATED",classificationValidatedBy:user.id,classificationValidatedAt:new Date(),
        ...(previous.isCustom?{globalSubmissionStatus:"REVIEWED_PRIVATE"}:{})
      }});
      if(result.count!==1)throw new HttpError(409,"STALE","Exercício alterado durante a revisão.");
      await tx.auditLog.create({data:{actorUserId:user.id,trainerId:reviewer.id,action:"EXERCISE_CLASSIFICATION_VALIDATED",
        entityType:"Exercise",entityId:id,metadata:{confirmed,previousStatus:previous.classificationStatus,...data}}});
    });
    return Response.json({ok:true});
  }catch(e){return handleApiError(e)}
}
