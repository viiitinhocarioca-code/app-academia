import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getCurrentSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getAdminFunnelMetrics, recordFunnelEvent } from "@/modules/referrals/service";
import { assertRole, HttpError, requireAuth } from "@/modules/tenant/guard";

const eventSchema = z.object({
  eventType: z.enum([
    "LANDING_VIEW",
    "PLANS_VIEW",
    "CHECKOUT_VIEW",
    "TRIAL_STARTED",
    "SUBSCRIPTION_STARTED",
    "MARKETPLACE_VIEW",
    "LEAD_SUBMITTED",
    "BENEFIT_VIEW",
  ]),
  sourceSlug: z.string().max(80).nullable().optional(),
  sessionKey: z.string().max(80).nullable().optional(),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const metrics = await getAdminFunnelMetrics();
    return NextResponse.json(metrics);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
    const rl = checkRateLimit(`funnel:${ip}`, 60, 60_000);
    if (!rl.allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Muitos eventos registrados.");
    }
    const user = await getCurrentSessionUser();
    const body = await request.json();
    const parsed = eventSchema.parse(body);
    const event = await recordFunnelEvent({
      userId: user?.id ?? null,
      ...parsed,
    });
    return NextResponse.json({ recorded: true, id: event.id }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
