import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listAllCommercialPlansAdmin,
  upsertCommercialPlanAdmin,
} from "@/modules/billing/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const planSchema = z.object({
  id: z.string().optional(),
  slug: z.string().min(2).max(80),
  name: z.string().min(2).max(120),
  description: z.string().max(600).nullable().optional(),
  profileType: z.enum(["TRAINER", "NUTRITIONIST", "MERCHANT", "ORGANIZATION", "MULTI"]),
  monthlyPriceCents: z.number().int().min(0).max(50_000_000),
  yearlyPriceCents: z.number().int().min(0).max(500_000_000),
  maxActiveStudents: z.number().int().min(0).nullable().optional(),
  maxActivePatients: z.number().int().min(0).nullable().optional(),
  maxProfessionals: z.number().int().min(0).nullable().optional(),
  maxUnits: z.number().int().min(0).nullable().optional(),
  maxProducts: z.number().int().min(0).nullable().optional(),
  maxCampaigns: z.number().int().min(0).nullable().optional(),
  trialDays: z.number().int().min(0).max(90).optional(),
  discountPercent: z.number().int().min(0).max(100).optional(),
  multiModuleDiscountPct: z.number().int().min(0).max(50).optional(),
  features: z.array(z.string().max(120)).max(30).optional(),
  modules: z.array(z.string().max(40)).max(10).optional(),
  termsText: z.string().max(1000).nullable().optional(),
  isPopular: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const plans = await listAllCommercialPlansAdmin();
    return NextResponse.json({ plans });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const body = await request.json();
    const parsed = planSchema.parse(body);
    const plan = await upsertCommercialPlanAdmin(user.id, parsed);
    return NextResponse.json({ plan }, { status: parsed.id ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const body = await request.json();
    const parsed = planSchema.parse(body);
    const plan = await upsertCommercialPlanAdmin(user.id, parsed);
    return NextResponse.json({ plan });
  } catch (error) {
    return handleApiError(error);
  }
}
