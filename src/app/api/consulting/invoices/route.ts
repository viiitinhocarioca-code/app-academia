import {db} from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  attachConsultingProof,
  updateConsultingInvoiceStatus,
} from "@/modules/consulting/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const proPatchSchema = z.object({
  invoiceId: z.string().min(1),
  status: z.enum(["UPCOMING", "PENDING", "PAID", "OVERDUE", "CANCELLED", "PARTIALLY_PAID"]),
  notifyStudent:z.boolean().optional(),
  paidAmountCents: z.number().int().min(0).optional(),
  paymentSource: z.literal("MANUAL").optional(),
  notes: z.string().max(400).nullable().optional(),
});

const studentProofSchema = z.object({
  invoiceId: z.string().min(1),
  proofUrl: z.string().url().max(400),
});

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "NUTRITIONIST", "ADMIN"]);
    const body = await request.json();
    const parsed = proPatchSchema.parse(body);
    const invoice = await updateConsultingInvoiceStatus(user.id, parsed);
    return NextResponse.json({ invoice });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const body = await request.json();
    const parsed = studentProofSchema.parse(body);
    const invoice = await attachConsultingProof(user.id, parsed.invoiceId, parsed.proofUrl);
    return NextResponse.json({ invoice });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET(){
  try{
    const user=await requireAuth();
    assertRole(user,["STUDENT"]);
    const invoices=await db.consultingInvoice.findMany({where:{contract:{studentUserId:user.id}},
      orderBy:{dueDate:"desc"},select:{id:true,dueDate:true,status:true,amountCents:true,paidAmountCents:true,contract:{select:{plan:{select:{name:true,pixKey:true,paymentUrl:true}}}}}});
    return NextResponse.json({invoices});
  }catch(e){return handleApiError(e)}
}
