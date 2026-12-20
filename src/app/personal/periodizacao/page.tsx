import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getTrainerScopeId } from "@/modules/tenant/guard";
import {TrainerShell} from "@/components/layout/TrainerShell";
import Calendar from "./Calendar";

export default async function PeriodizationPage(){
  await connection();
  const user = await getCurrentSessionUser();
  if (!user) redirect("/login");
  if (!user.trainerId || user.trainerApproved === false) redirect("/");
  const trainerId = getTrainerScopeId(user);
  const rows = await db.trainerStudent.findMany({where:{trainerId,status:"ACTIVE"},select:{
    student:{select:{id:true,user:{select:{name:true}},workoutPlans:{
      where:{trainerId,status:{in:["DRAFT","PUBLISHED"]}},
      select:{id:true,name:true,status:true,scheduledPublishAt:true,approvedForScheduledPublish:true}
    }}}
  }});
  return <TrainerShell title="Periodização" subtitle="Planejamento e revisão das fichas">
    <Calendar students={rows.map(({student:s})=>({id:s.id,name:s.user.name,plans:s.workoutPlans.map(p=>({...p,scheduledPublishAt:p.scheduledPublishAt?.toISOString()??null}))}))}/>
  </TrainerShell>
}