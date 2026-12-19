import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { requestAdditionalModality } from "@/modules/multiprofessional/service";
import { requireAuth } from "@/modules/tenant/guard";

const addSchema = z.object({
  modality: z.enum(["TRAINER", "NUTRITIONIST", "MERCHANT"]),
  cref: z.string().max(40).nullable().optional(),
  crn: z.string().max(40).nullable().optional(),
  brandName: z.string().max(120).nullable().optional(),
  clinicName: z.string().max(120).nullable().optional(),
  businessName: z.string().max(120).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = addSchema.parse(body);
    const result = await requestAdditionalModality({
      userId: user.id,
      ...parsed,
    });
    return NextResponse.json(result, { status: result.alreadyExists ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
