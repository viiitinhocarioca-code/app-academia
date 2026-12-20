import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  grantCrossProfessionalShare,
  revokeCrossProfessionalShare,
} from "@/modules/clinic/service";
import { requireAuth } from "@/modules/tenant/guard";

const grantSchema = z.object({
  studentId: z.string().min(1),
  granteeUserId: z.string().min(1),
  categories: z
    .array(z.enum(["TRAINING", "RUNNING", "ASSESSMENTS", "NUTRITION", "HYDRATION", "CHECKINS"]))
    .min(1),
  purpose: z.string().min(5).max(300),
  expiresAt: z.string().nullable().optional(),
});

const revokeSchema = z.object({
  grantId: z.string().min(1),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const body = await request.json();
    const parsed = grantSchema.parse(body);
    const grant = await grantCrossProfessionalShare(user.id, orgId, parsed);
    return NextResponse.json({ grant }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = revokeSchema.parse(body);
    const grant = await revokeCrossProfessionalShare(user.id, parsed.grantId);
    return NextResponse.json({ grant });
  } catch (error) {
    return handleApiError(error);
  }
}
