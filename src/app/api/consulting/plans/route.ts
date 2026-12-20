import {db} from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { createConsultingPlan, listConsultingPlans } from "@/modules/consulting/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(600).nullable().optional(),
  modality: z.enum(["ONLINE_TRAINING", "NUTRITION", "IN_PERSON", "COMBINED"]).default("ONLINE_TRAINING"),
  amountCents: z.number().int().min(0),
  billingCycle: z.enum(["MONTHLY", "QUARTERLY", "SEMIANNUAL", "ANNUAL", "SINGLE"]).default("MONTHLY"),
  sessionsCount: z.number().int().min(1).max(200).nullable().optional(),
  renewalTerms: z.string().max(400).nullable().optional(),
  pixKey: z.string().max(140).nullable().optional(),
  paymentUrl: z.string().max(400).nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "NUTRITIONIST", "ADMIN"]);
    const plans = await listConsultingPlans(user.id);
    const profile=await db.user.findUniqueOrThrow({where:{id:user.id},select:{
      trainerProfile:{select:{whatsappNumber:true,whatsappEnabled:true}},
      nutritionistProfile:{select:{whatsappNumber:true,whatsappEnabled:true}}
    }});
    const students=await db.studentProfile.findMany({where:{user:{isActive:true},OR:[
      {trainerLinks:{some:{status:"ACTIVE",trainer:{userId:user.id}}}},
      {nutritionistLinks:{some:{status:"ACTIVE",nutritionist:{userId:user.id}}}}
    ]},select:{user:{select:{id:true,name:true}}}});
    return NextResponse.json({ plans,students:students.map(s=>s.user),contact:user.role==="TRAINER"?profile.trainerProfile:profile.nutritionistProfile });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "NUTRITIONIST", "ADMIN"]);
    const body = await request.json();
    const parsed = schema.parse(body);
    const plan = await createConsultingPlan(user.id, parsed);
    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request:NextRequest){
  try{
    const user=await requireAuth();
    assertRole(user,["TRAINER","NUTRITIONIST"]);
    const data=z.object({whatsappNumber:z.string().regex(/^\d{10,15}$/).nullable(),whatsappEnabled:z.boolean()}).refine(v=>!v.whatsappEnabled||!!v.whatsappNumber).parse(await request.json());
    const where={userId:user.id};
    if(user.role==="TRAINER")await db.trainerProfile.update({where,data});
    else await db.nutritionistProfile.update({where,data});
    return NextResponse.json({ok:true});
  }catch(e){return handleApiError(e)}
}
