import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getCurrentSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { trackCommercialMetric } from "@/modules/merchant/service";
import { HttpError } from "@/modules/tenant/guard";

const eventSchema = z.object({
  merchantId: z.string().min(1),
  productId: z.string().nullable().optional(),
  couponId: z.string().nullable().optional(),
  campaignId: z.string().nullable().optional(),
  eventType: z.enum(["VIEW", "CLICK", "COUPON_COPY", "FAVORITE"]),
});

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentSessionUser();
    const body = await request.json();
    const parsed = eventSchema.parse(body);
    const actorId =
      user?.id ??
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "anonymous";
    const rl = checkRateLimit(`storefront-event:${actorId}`, 60, 60_000);
    if (!rl.allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Muitos eventos registrados em sequência.");
    }
    const result = await trackCommercialMetric({
      ...parsed,
      actorId,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
