import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listPlatformCampaignsAdmin,
  upsertPlatformCampaignAdmin,
} from "@/modules/billing/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const campaignSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  description: z.string().max(600).nullable().optional(),
  targetProfileType: z
    .enum(["TRAINER", "NUTRITIONIST", "MERCHANT", "ORGANIZATION", "MULTI"])
    .nullable()
    .optional(),
  applicablePlanIds: z.array(z.string()).optional(),
  discountPercent: z.number().int().min(1).max(100).nullable().optional(),
  discountAmountCents: z.number().int().min(0).nullable().optional(),
  extraTrialDays: z.number().int().min(0).max(60).optional(),
  maxRedemptions: z.number().int().min(1).nullable().optional(),
  acquisitionSlug: z.string().max(80).nullable().optional(),
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const campaigns = await listPlatformCampaignsAdmin();
    return NextResponse.json({ campaigns });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const body = await request.json();
    const parsed = campaignSchema.parse(body);
    const campaign = await upsertPlatformCampaignAdmin(user.id, parsed);
    return NextResponse.json({ campaign }, { status: parsed.id ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
