import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { startSubscriptionCheckout } from "@/modules/billing/service";
import { requireAuth } from "@/modules/tenant/guard";

const checkoutSchema = z.object({
  planSlug: z.string().min(1).max(100),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
  paymentMethod: z.enum(["PIX", "CREDIT_CARD", "BOLETO"]).default("PIX"),
  campaignCode: z.string().max(40).nullable().optional(),
  cpfCnpj: z.string().max(20).nullable().optional(),
  organizationId: z.string().nullable().optional(),
  previewOnly: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = checkoutSchema.parse(body);
    const result = await startSubscriptionCheckout({
      userId: user.id,
      ...parsed,
    });
    return NextResponse.json(result, { status: parsed.previewOnly ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
