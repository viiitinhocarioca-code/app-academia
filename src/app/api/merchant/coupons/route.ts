import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createMerchantCoupon,
  listMerchantCoupons,
} from "@/modules/merchant/service";
import { getMerchantScopeId, requireAuth } from "@/modules/tenant/guard";

const createCouponSchema = z.object({
  campaignName: z.string().min(2).max(120),
  code: z.string().min(2).max(40),
  description: z.string().max(500).nullable().optional(),
  discountLabel: z.string().min(1).max(60),
  rules: z.string().max(500).nullable().optional(),
  productIds: z.array(z.string()).max(30).optional(),
  targetUrl: z.string().url().max(500).nullable().optional(),
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const merchantId = getMerchantScopeId(user);
    const items = await listMerchantCoupons(merchantId);
    return NextResponse.json({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const merchantId = getMerchantScopeId(user);
    const body = await request.json();
    const parsed = createCouponSchema.parse(body);
    const coupon = await createMerchantCoupon(merchantId, parsed);
    return NextResponse.json({ coupon }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
