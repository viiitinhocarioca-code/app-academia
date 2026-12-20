import {db} from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createImportPreviewJob,
  IMPORT_TEMPLATES,
  listImportJobs,
} from "@/modules/imports/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const previewSchema = z.object({
  professionalRole:z.enum(["TRAINER","NUTRITIONIST"]).optional(),
  fileName: z.string().min(1).max(120),
  fileFormat: z.enum(["CSV", "XLSX", "PDF"]),
  targetType: z.enum(["STUDENTS", "WORKOUTS", "ASSESSMENTS", "MEAL_PLANS"]),
  contentBase64: z.string().min(4).max(6_990_508),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "NUTRITIONIST", "ADMIN"]);
    const jobId=request.nextUrl.searchParams.get("job");
    if(jobId){
      const job=await db.dataImportJob.findFirst({where:{id:jobId,createdByUserId:user.id},include:{rows:{orderBy:{rowIndex:"asc"}}}});
      if(!job)return NextResponse.json({error:"Importação não encontrada."},{status:404});
      return NextResponse.json({job});
    }
    if(request.nextUrl.searchParams.get("catalog")==="exercises"){
      assertRole(user,["TRAINER"]);
      const catalog=await db.exercise.findMany({where:{trainerId:null,organizationId:null,isActive:true,isCustom:false},select:{id:true,namePt:true,equipment:{select:{namePt:true}}},orderBy:{namePt:"asc"}});
      return NextResponse.json({catalog});
    }
    const templateType = request.nextUrl.searchParams.get("template");
    if (templateType && IMPORT_TEMPLATES[templateType]) {
      const tpl = IMPORT_TEMPLATES[templateType];
      return new NextResponse(tpl.csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${tpl.fileName}"`,
        },
      });
    }
    const jobs = await listImportJobs(user.id);
    return NextResponse.json({ jobs, availableTemplates: Object.keys(IMPORT_TEMPLATES) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "NUTRITIONIST", "ADMIN"]);
    if(Number(request.headers.get("content-length"))>7_010_000)return NextResponse.json({error:"Arquivo acima de 5 MB."},{status:413});
    const body = await request.json();
    const parsed = previewSchema.parse(body);
    if(!parsed.fileName.toLowerCase().endsWith("."+parsed.fileFormat.toLowerCase())||!/^[A-Za-z0-9+/]+={0,2}$/.test(parsed.contentBase64))return NextResponse.json({error:"Arquivo inválido."},{status:400});
    if((parsed.targetType==="MEAL_PLANS"&&!user.nutritionistId)||(["ASSESSMENTS","WORKOUTS"].includes(parsed.targetType)&&!user.trainerId))return NextResponse.json({error:"Modalidade não autorizada."},{status:403});
    if(parsed.professionalRole)assertRole(user,[parsed.professionalRole]);
    const job = await createImportPreviewJob({
      actorUserId: user.id,
      ...parsed,
    });
    return NextResponse.json({ job }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
