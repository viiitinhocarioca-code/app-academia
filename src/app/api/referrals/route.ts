import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  attributeReferralOnSignup,
  getOrCreateReferralDashboard,
} from "@/modules/referrals/service";
import { requireAuth } from "@/modules/tenant/guard";

const applySchema = z.object({
  referralCode: z.string().min(4).max(40),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const data = await getOrCreateReferralDashboard(user.id);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const { referralCode } = applySchema.parse(body);
    const attribution = await attributeReferralOnSignup({
      referralCode,
      referredUserId: user.id,
    });
    return NextResponse.json({ attribution }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
