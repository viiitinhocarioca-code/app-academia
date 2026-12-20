import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { createConsultingContract, listConsultingContracts } from "@/modules/consulting/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  invoiceCount:z.number().int().min(1).max(24).optional(),
  renewalReminderDays:z.number().int().min(0).max(30).optional(),
  startsOn:z.iso.date().optional(),
  reminderDays:z.array(z.number().int().min(-30).max(30)).max(5).optional(),
  planId: z.string().min(1),
  studentUserId: z.string().min(1),
  dueDayOfMonth: z.number().int().min(1).max(28).optional(),
  amountCents: z.number().int().min(0).optional(),
  notes: z.string().max(400).nullable().optional(),
  generateFirstInvoice: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "NUTRITIONIST", "ADMIN"]);
    const contracts = await listConsultingContracts(user.id);
    return NextResponse.json({ contracts });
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
    const contract = await createConsultingContract(user.id, parsed);
    return NextResponse.json({ contract }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
