import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  ensureReferralConfig,
  updateReferralConfigAdmin,
} from "@/modules/referrals/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const patchSchema = z.object({
  isActive: z.boolean().optional(),
  rewardType: z.enum(["DISCOUNT_PERCENT", "PROMO_CREDIT_CENTS", "EXTRA_DAYS"]).optional(),
  rewardValue: z.number().int().min(0).max(500_000).optional(),
  eligibilityDays: z.number().int().min(0).max(90).optional(),
  maxRewardsPerReferrer: z.number().int().min(1).max(1000).optional(),
  description: z.string().max(400).nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const config = await ensureReferralConfig();
    return NextResponse.json({ config });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    const config = await updateReferralConfigAdmin(user.id, parsed);
    return NextResponse.json({ config });
  } catch (error) {
    return handleApiError(error);
  }
}
