import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createAndDispatchCommercialCampaign,
  listMerchantCampaigns,
} from "@/modules/merchant/service";
import { getMerchantScopeId, requireAuth } from "@/modules/tenant/guard";

const PRODUCT_CATEGORIES = [
  "SPORTS_APPAREL",
  "GYM_ACCESSORIES",
  "EQUIPMENT",
  "RUNNING_GEAR",
  "BOTTLES_SQUEEZES",
  "SPORTS_NUTRITION",
  "OTHER",
] as const;

const createCampaignSchema = z.object({
  title: z.string().min(3).max(120),
  description: z.string().min(5).max(600),
  productId: z.string().nullable().optional(),
  couponId: z.string().nullable().optional(),
  imageUrl: z.string().max(500).nullable().optional(),
  targetCategories: z.array(z.enum(PRODUCT_CATEGORIES)).min(1).max(7),
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
  dispatchNow: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const merchantId = getMerchantScopeId(user);
    const items = await listMerchantCampaigns(merchantId);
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
    const parsed = createCampaignSchema.parse(body);
    const result = await createAndDispatchCommercialCampaign(
      merchantId,
      user.id,
      parsed,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
