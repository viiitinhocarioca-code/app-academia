import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createMerchantProduct,
  listMerchantProducts,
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

const createProductSchema = z.object({
  name: z.string().min(2).max(140),
  description: z.string().min(5).max(2000),
  category: z.enum(PRODUCT_CATEGORIES),
  brand: z.string().max(100).nullable().optional(),
  imageUrls: z.array(z.string().max(500)).max(8).optional(),
  originalPriceCents: z.number().int().min(0).max(100_000_000),
  promoPriceCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
  isAvailable: z.boolean().optional(),
  offerValidUntil: z.string().nullable().optional(),
  purchaseUrl: z.string().url().max(500),
  supportUrl: z.string().url().max(500).nullable().optional(),
  additionalInfo: z.string().max(1000).nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const merchantId = getMerchantScopeId(user);
    const items = await listMerchantProducts(merchantId);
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
    const parsed = createProductSchema.parse(body);
    const product = await createMerchantProduct(merchantId, user.id, parsed);
    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
