import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listProfessionalLeads,
  updateLeadStatus,
} from "@/modules/marketplace/service";
import { requireAuth } from "@/modules/tenant/guard";

const patchSchema = z.object({
  leadId: z.string().min(1),
  status: z.enum([
    "NEW",
    "IN_CONTACT",
    "PROPOSAL_SENT",
    "AWAITING_RESPONSE",
    "CONVERTED",
    "NOT_CONVERTED",
  ]),
  notes: z.string().max(1000).nullable().optional(),
  followUpDate: z.string().max(20).nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const modality = request.nextUrl.searchParams.get("modality") ?? undefined;
    const leads = await listProfessionalLeads(user.id, modality);
    return NextResponse.json({ leads });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    const lead = await updateLeadStatus({
      professionalUserId: user.id,
      ...parsed,
    });
    return NextResponse.json({ lead });
  } catch (error) {
    return handleApiError(error);
  }
}
