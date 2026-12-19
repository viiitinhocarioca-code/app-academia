import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  deleteMerchantProduct,
  updateMerchantProduct,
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

const updateProductSchema = z.object({
  name: z.string().min(2).max(140).optional(),
  description: z.string().min(5).max(2000).optional(),
  category: z.enum(PRODUCT_CATEGORIES).optional(),
  brand: z.string().max(100).nullable().optional(),
  imageUrls: z.array(z.string().max(500)).max(8).optional(),
  originalPriceCents: z.number().int().min(0).max(100_000_000).optional(),
  promoPriceCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
  isAvailable: z.boolean().optional(),
  offerValidUntil: z.string().nullable().optional(),
  purchaseUrl: z.string().url().max(500).optional(),
  supportUrl: z.string().url().max(500).nullable().optional(),
  additionalInfo: z.string().max(1000).nullable().optional(),
  moderationStatus: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ productId: string }> },
) {
  try {
    const user = await requireAuth();
    const merchantId = getMerchantScopeId(user);
    const { productId } = await context.params;
    const body = await request.json();
    const parsed = updateProductSchema.parse(body);
    const product = await updateMerchantProduct(
      merchantId,
      productId,
      user.id,
      parsed,
    );
    return NextResponse.json({ product });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ productId: string }> },
) {
  try {
    const user = await requireAuth();
    const merchantId = getMerchantScopeId(user);
    const { productId } = await context.params;
    const result = await deleteMerchantProduct(merchantId, productId, user.id);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
