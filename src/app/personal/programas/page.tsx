import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getTrainerScopeId } from "@/modules/tenant/guard";
import Library from "./Library";

export default async function Programs() {
  await connection();
  const user = await getCurrentSessionUser();
  if (!user) redirect("/login");
  if (!user.trainerId || user.trainerApproved === false) redirect("/");
  const trainerId = getTrainerScopeId(user);
  const [catalog, links, memberships] = await Promise.all([
    db.exercise.findMany({ where:{trainerId:null,isActive:true}, select:{id:true,namePt:true}, orderBy:{namePt:"asc"} }),
    db.trainerStudent.findMany({where:{trainerId,status:"ACTIVE"},select:{student:{select:{
      id:true,user:{select:{name:true}},activeGymId:true,primaryGymId:true,
      anamnesis:{select:{trainerId:true,reportedLimitations:true}},
      gymLinks:{select:{gymId:true,gym:{select:{equipment:{select:{equipment:{select:{namePt:true}}}}}}}}
    }}}}),
    db.organizationMember.findMany({where:{userId:user.id},select:{organization:{select:{id:true,name:true}}}})
  ]);
  return <Library catalog={catalog} admin={user.role==="ADMIN"} organizations={memberships.map(m=>m.organization)}
    students={links.map(({student:s})=>({
      id:s.id,name:s.user.name,limitations:s.anamnesis?.trainerId===trainerId?s.anamnesis.reportedLimitations:null,
      equipment:s.gymLinks.find(g=>g.gymId===(s.activeGymId??s.primaryGymId))?.gym.equipment.map(e=>e.equipment.namePt)??[]
    }))}/>;
}