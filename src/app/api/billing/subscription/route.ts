import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  cancelSubscription,
  changeSubscriptionPlan,
  getProfessionalBillingOverview,
  reactivateSubscription,
} from "@/modules/billing/service";
import { requireAuth } from "@/modules/tenant/guard";

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CHANGE_PLAN"),
    subscriptionId: z.string().min(1),
    targetPlanSlug: z.string().min(1),
    billingCycle: z.enum(["MONTHLY", "YEARLY"]),
    previewOnly: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("REACTIVATE"),
    subscriptionId: z.string().min(1),
  }),
]);

const cancelSchema = z.object({
  subscriptionId: z.string().min(1),
  reason: z.string().max(400).nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const data = await getProfessionalBillingOverview(user.id);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    if (parsed.action === "REACTIVATE") {
      const subscription = await reactivateSubscription({
        userId: user.id,
        subscriptionId: parsed.subscriptionId,
      });
      return NextResponse.json({ subscription });
    }
    const result = await changeSubscriptionPlan({
      userId: user.id,
      subscriptionId: parsed.subscriptionId,
      targetPlanSlug: parsed.targetPlanSlug,
      billingCycle: parsed.billingCycle,
      previewOnly: parsed.previewOnly,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = cancelSchema.parse(body);
    const subscription = await cancelSubscription({
      userId: user.id,
      subscriptionId: parsed.subscriptionId,
      reason: parsed.reason,
    });
    return NextResponse.json({ subscription });
  } catch (error) {
    return handleApiError(error);
  }
}
