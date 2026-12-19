import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { db } from "@/lib/db";
import { updateMerchantProfile } from "@/modules/merchant/service";
import { getMerchantScopeId, requireAuth } from "@/modules/tenant/guard";

const updateProfileSchema = z.object({
  businessName: z.string().min(2).max(120).optional(),
  legalName: z.string().max(160).nullable().optional(),
  documentNumber: z.string().max(32).nullable().optional(),
  logoUrl: z.string().max(500).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  category: z.string().max(80).nullable().optional(),
  address: z.string().max(240).nullable().optional(),
  city: z.string().max(100).nullable().optional(),
  state: z.string().max(40).nullable().optional(),
  openingHours: z.string().max(200).nullable().optional(),
  whatsapp: z.string().max(40).nullable().optional(),
  websiteUrl: z.string().max(400).nullable().optional(),
  instagramUrl: z.string().max(400).nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const merchantId = getMerchantScopeId(user);
    const merchant = await db.merchantProfile.findUniqueOrThrow({
      where: { id: merchantId },
    });
    return NextResponse.json({ merchant });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const merchantId = getMerchantScopeId(user);
    const body = await request.json();
    const parsed = updateProfileSchema.parse(body);
    const merchant = await updateMerchantProfile(merchantId, user.id, parsed);
    return NextResponse.json({ merchant });
  } catch (error) {
    return handleApiError(error);
  }
}
