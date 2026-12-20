import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { createProfessionalNote, editClinicNote } from "@/modules/clinic/service";
import { requireAuth } from "@/modules/tenant/guard";

const noteSchema = z.object({
  studentId: z.string().min(1),
  category: z.enum(["TRAINING", "NUTRITION", "CLINICAL", "ADMINISTRATIVE", "GENERAL"]),
  visibility: z.enum(["PRIVATE", "SELECTED_PROFESSIONALS", "PATIENT", "ADMINISTRATIVE"]),
  title: z.string().max(120).nullable().optional(),
  body: z.string().min(2).max(3000),
  purpose: z.string().max(200).nullable().optional(),
  recipientUserIds: z.array(z.string()).max(20).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const body = await request.json();
    const parsed = noteSchema.parse(body);
    const note = await createProfessionalNote(user.id, orgId, parsed);
    return NextResponse.json({ note }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, context:{params:Promise<{orgId:string}>}){
  try{
    const user=await requireAuth();
    const {orgId}=await context.params;
    const input=z.object({noteId:z.string().min(1),body:z.string().trim().min(2).max(3000),updatedAt:z.iso.datetime()}).strict().parse(await request.json());
    return NextResponse.json(await editClinicNote(user.id,orgId,input));
  }catch(error){return handleApiError(error)}
}
