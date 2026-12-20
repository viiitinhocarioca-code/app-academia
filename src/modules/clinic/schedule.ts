import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";
import { assertOrgMemberAccess } from "@/modules/organizations/service";

type ScheduleReader = Pick<Prisma.TransactionClient, "nutritionAppointment" | "clinicAppointment">;
type Window = { startsAt: Date; endsAt: Date };

function overlaps(a: Window, b: Window) {
  return a.startsAt < b.endsAt && a.endsAt > b.startsAt;
}

// As consultas existentes usam data e hora civil no fuso de Brasília.
export function nutritionWindow(day: string, time: string, minutes: number) {
  const startsAt = new Date(day + "T" + time + "-03:00");
  if (!Number.isFinite(+startsAt) || !Number.isInteger(minutes) || minutes <= 0)
    throw new HttpError(400, "INVALID_INTERVAL", "Revise a data, a hora e a duração da consulta.");
  return { startsAt, endsAt: new Date(+startsAt + minutes * 60000) };
}

async function nutritionWindows(tx: ScheduleReader, userId: string, studentId: string | undefined, range: Window, exceptId?: string) {
  const rows = await tx.nutritionAppointment.findMany({
    where: {
      id: exceptId ? {not:exceptId} : undefined,
      OR: [{ nutritionist:{userId} }, ...(studentId ? [{studentId}] : [])],
      status: {in:["SCHEDULED","RESCHEDULED"]},
      scheduledDate: {
        gte: new Date(+range.startsAt - 86400000).toISOString().slice(0,10),
        lte: range.endsAt.toISOString().slice(0,10),
      },
    },
    select: { scheduledDate:true, scheduledTime:true, durationMin:true },
  });
  return rows.map(r=>nutritionWindow(r.scheduledDate,r.scheduledTime,r.durationMin))
    .filter(slot=>overlaps(slot,range));
}

export async function assertNoNutritionConflict(tx:ScheduleReader, userId:string, studentId:string, startsAt:Date, endsAt:Date, exceptId?:string) {
  if ((await nutritionWindows(tx,userId,studentId,{startsAt,endsAt},exceptId)).length)
    throw new HttpError(409,"SCHEDULE_CONFLICT","Horário indisponível para o profissional ou paciente.");
}

export async function assertNutritionBooking(tx:Prisma.TransactionClient, nutritionistId:string, studentId:string, day:string, time:string, duration:number, exceptId?:string) {
  const {userId}=await tx.nutritionistProfile.findUniqueOrThrow({where:{id:nutritionistId},select:{userId:true}});
  const {startsAt,endsAt}=nutritionWindow(day,time,duration);
  const booked=await tx.clinicAppointment.findFirst({
    where:{OR:[{professionalUserId:userId},{studentId}],status:{in:["SCHEDULED","CONFIRMED"]},startsAt:{lt:endsAt},endsAt:{gt:startsAt}},
    select:{id:true},
  });
  if(booked) throw new HttpError(409,"SCHEDULE_CONFLICT","Horário indisponível para o profissional ou paciente.");
  await assertNoNutritionConflict(tx,userId,studentId,startsAt,endsAt,exceptId);
}

export async function clinicAvailability(actorUserId:string, organizationId:string, userId:string, from:Date, to:Date, duration:number) {
  const member=await assertOrgMemberAccess(actorUserId,organizationId);
  if(member.role==="STAFF") throw new HttpError(403,"STAFF_FORBIDDEN","Sem acesso à agenda.");
  const professional=await db.organizationMember.findFirst({
    where:{organizationId,userId,user:{isActive:true},OR:[
      {role:"TRAINER",user:{trainerProfile:{approvalStatus:"APPROVED"}}},
      {role:"NUTRITIONIST",user:{nutritionistProfile:{approvalStatus:"APPROVED"}}},
    ]},select:{id:true},
  });
  if(!professional)throw new HttpError(403,"INVALID_PROFESSIONAL","Profissional indisponível nesta clínica.");
  if(!(to>from) || +to-+from>86400000 || !Number.isInteger(duration) || duration<15 || duration>180)
    throw new HttpError(400,"INVALID_INTERVAL","Selecione até 24 horas e duração de 15 a 180 minutos.");
  const [appointments,consultations]=await Promise.all([
    db.clinicAppointment.findMany({
      where:{professionalUserId:userId,status:{in:["SCHEDULED","CONFIRMED"]},startsAt:{lt:to},endsAt:{gt:from}},
      select:{startsAt:true,endsAt:true},
    }),
    nutritionWindows(db,userId,undefined,{startsAt:from,endsAt:to}),
  ]);
  const slots:Window[]=[];
  const busy=[...appointments,...consultations];
  const size=duration*60000;
  for(let time=+from; time+size<=+to; time+=size){
    const slot={startsAt:new Date(time),endsAt:new Date(time+size)};
    if(!busy.some(b=>overlaps(b,slot)))slots.push(slot);
  }
  return slots;
}
