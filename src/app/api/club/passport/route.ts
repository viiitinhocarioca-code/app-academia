import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  generateBenefitRedemptionToken,
  getStudentClubPassport,
} from "@/modules/club/service";
import { requireAuth } from "@/modules/tenant/guard";

const tokenSchema = z.object({
  benefitId: z.string().min(1),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const passport = await getStudentClubPassport(user.id);
    return NextResponse.json(passport);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const { benefitId } = tokenSchema.parse(body);
    const token = await generateBenefitRedemptionToken(user.id, benefitId);
    return NextResponse.json({ token }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
