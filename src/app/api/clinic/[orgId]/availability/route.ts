import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { requireAuth } from "@/modules/tenant/guard";
import { clinicAvailability } from "@/modules/clinic/schedule";

export async function GET(request:Request,context:{params:Promise<{orgId:string}>}){
  try{
    const user=await requireAuth();
    const {orgId}=await context.params;
    const {professional,from,to,duration}=z.object({
      professional:z.string().min(1),from:z.iso.datetime(),to:z.iso.datetime(),duration:z.coerce.number().int(),
    }).parse(Object.fromEntries(new URL(request.url).searchParams));
    return Response.json({slots:await clinicAvailability(user.id,orgId,professional,new Date(from),new Date(to),duration)});
  }catch(error){return handleApiError(error)}
}
