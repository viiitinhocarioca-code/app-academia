import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { BenefitType } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/api-utils";
import { getCurrentSessionUser } from "@/lib/auth";
import { createClubBenefit, listClubBenefits } from "@/modules/club/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  title: z.string().min(2).max(140),
  description: z.string().min(5).max(1000),
  benefitType: z.enum([
    "COUPON",
    "PARTNER_STORE",
    "PARTNER_GYM",
    "SPORT_EVENT",
    "SERVICE",
    "EXCLUSIVE_OFFER",
  ]),
  partnerName: z.string().min(2).max(120),
  couponCode: z.string().max(40).nullable().optional(),
  discountLabel: z.string().min(1).max(60),
  rules: z.string().max(600).nullable().optional(),
  category: z.string().max(60).nullable().optional(),
  city: z.string().max(80).nullable().optional(),
  neighborhood: z.string().max(80).nullable().optional(),
  externalUrl: z.string().url().max(400).nullable().optional(),
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
  maxRedemptions: z.number().int().min(1).nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const rawType = (sp.get("type") ?? "").toUpperCase();
    const valid = new Set([
      "COUPON",
      "PARTNER_STORE",
      "PARTNER_GYM",
      "SPORT_EVENT",
      "SERVICE",
      "EXCLUSIVE_OFFER",
    ]);
    const user = await getCurrentSessionUser();
    const benefits = await listClubBenefits({
      city: sp.get("city") ?? undefined,
      neighborhood: sp.get("neighborhood") ?? undefined,
      category: sp.get("category") ?? undefined,
      benefitType: valid.has(rawType) ? (rawType as BenefitType) : undefined,
    });
    // M-10: não expõe couponCode em texto puro para visitantes não autenticados
    const sanitized = user
      ? benefits
      : benefits.map((b) => ({ ...b, couponCode: null }));
    return NextResponse.json({ benefits: sanitized });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN", "MERCHANT", "TRAINER", "NUTRITIONIST"]);
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const benefit = await createClubBenefit(user.id, {
      ...parsed,
      merchantId: user.merchantId ?? null,
    });
    return NextResponse.json({ benefit }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
