import type { Prisma, OrgMemberRole } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { isSubscriptionActiveAccess } from "@/modules/billing/state-machine";
import { HttpError } from "@/modules/tenant/guard";

type Change =
  | { resource:"units" }
  | { resource:"professionals"; userId:string; role:OrgMemberRole }
  | { resource:"patients"; studentId:string };

const professionals: OrgMemberRole[]=["TRAINER","NUTRITIONIST"];

export async function organizationCapacity(organizationId:string,tx:Prisma.TransactionClient=db) {
  const subscriptions=await tx.subscription.findMany({
    where:{organizationId,plan:{profileType:{in:["ORGANIZATION","MULTI"]}}},
    orderBy:[{createdAt:"desc"},{id:"desc"}],
    select:{status:true,contractedModules:true,plan:{select:{
      name:true,maxUnits:true,maxActivePatients:true,maxProfessionals:true,modulesJson:true,
    }}},
  });
  const sub=subscriptions.find(s=>isSubscriptionActiveAccess(s.status));
  const plan=sub?.plan;
  const modules=sub?.contractedModules.length?sub.contractedModules:
    Array.isArray(plan?.modulesJson)?plan.modulesJson.map(String):[];
  const units=await tx.organizationUnit.count({where:{organizationId}});
  const patients=await tx.organizationPatient.count({where:{organizationId,status:"ACTIVE"}});
  const seats=await tx.organizationMember.count({where:{organizationId,role:{in:professionals}}});
  return {
    planName:plan?.name??null,
    active:Boolean(sub),
    legacy:subscriptions.length===0,
    modules:modules.map(m=>m.trim().toUpperCase()).filter(Boolean),
    units:{used:units,limit:plan?.maxUnits??null},
    patients:{used:patients,limit:plan?.maxActivePatients??null},
    professionals:{used:seats,limit:plan?.maxProfessionals??null},
  };
}

// O bloqueio dura até o commit da inclusão e serializa somente a mesma organização.
export async function assertOrganizationCapacity(tx:Prisma.TransactionClient,organizationId:string,change:Change) {
  await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`;
  let modules:string[]=[];
  let increasing=true;
  if(change.resource==="patients"){
    const old=await tx.organizationPatient.findUnique({
      where:{organizationId_studentId:{organizationId,studentId:change.studentId}},select:{status:true}
    });
    if(old?.status==="ACTIVE")return;
    modules=["CLINIC","PATIENTS"];
  }
  if(change.resource==="professionals"){
    if(!professionals.includes(change.role))return;
    const old=await tx.organizationMember.findUnique({
      where:{organizationId_userId:{organizationId,userId:change.userId}},select:{role:true}
    });
    if(old?.role===change.role)return;
    increasing=!old || !professionals.includes(old.role);
    modules=change.role==="TRAINER"?["TRAINER","TRAINING","CLINIC"]:["NUTRITIONIST","NUTRITION","CLINIC"];
  }
  const usage=await organizationCapacity(organizationId,tx);
  if(usage.legacy)return;
  if(!usage.active)throw new HttpError(403,"ORG_SUBSCRIPTION_REQUIRED","A assinatura institucional não permite novas inclusões.");
  if(modules.length && usage.modules.length && !usage.modules.some(m=>["ORGANIZATION","MULTI",...modules].includes(m))){
    throw new HttpError(403,"ORG_MODULE_DISABLED","O módulo necessário não está disponível no plano institucional.");
  }
  const {used,limit}=usage[change.resource];
  if(increasing && limit!==null && used>=limit){
    throw new HttpError(409,"ORG_LIMIT_REACHED","Limite do plano atingido ("+used+"/"+limit+"). Consulte a gestão da organização.");
  }
}
