import {db} from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createGymFacility,getStudentGymContext,
  GYM_ENVIRONMENT_TYPES,
  listGymsForUser,
} from "@/modules/gyms/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  name: z.string().min(2).max(120),
  unitName: z.string().max(80).nullable().optional(),
  environmentType: z.enum(GYM_ENVIRONMENT_TYPES).default("CONVENTIONAL"),
  photoUrls:z.array(z.url({protocol:/^https$/}).max(500)).max(5).optional(),
  city: z.string().max(80).nullable().optional(),
  state: z.string().max(40).nullable().optional(),
  address: z.string().max(200).nullable().optional(),
  organizationId: z.string().nullable().optional(),
  isPublic: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const studentId=request.nextUrl.searchParams.get("studentId");
    if(studentId){
      if(!user.trainerId||!await db.trainerStudent.findFirst({where:{studentId,trainerId:user.trainerId,status:"ACTIVE"}}))
        return NextResponse.json({error:"Vínculo ativo necessário."},{status:403});
      const ctx=await getStudentGymContext(studentId);
      return NextResponse.json({gyms:ctx.gyms.map(g=>({id:g.id,name:g.name,active:g.isActive,
        equipment:g.equipment.map(i=>[i.equipment.namePt,i.brand,i.modelName].filter(Boolean).join(" "))}))});
    }
    const envType = request.nextUrl.searchParams.get("environmentType") || null;
    const gyms = await listGymsForUser({
      userId: user.id,
      trainerId: user.trainerId ?? null,
      environmentType: envType,
    });
    const catalog=await db.equipment.findMany({select:{id:true,namePt:true},orderBy:{namePt:"asc"}});
    return NextResponse.json({ gyms:gyms.map(g=>({...g,owned:g.createdByUserId===user.id})),catalog });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN", "NUTRITIONIST", "STUDENT"]);
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const gym = await createGymFacility(user.id, {
      ...parsed,
      trainerId: user.trainerId ?? null,
      isPublic: user.role === "ADMIN" ? parsed.isPublic : false,
    });
    return NextResponse.json({ gym }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
