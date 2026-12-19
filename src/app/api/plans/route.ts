import { NextRequest, NextResponse } from "next/server";
import type { CommercialProfileType } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/api-utils";
import { listPublicCommercialPlans } from "@/modules/billing/service";

const VALID_TYPES = new Set(["TRAINER", "NUTRITIONIST", "MERCHANT", "ORGANIZATION", "MULTI"]);

export async function GET(request: NextRequest) {
  try {
    const rawType = (request.nextUrl.searchParams.get("profileType") ?? "").toUpperCase();
    const profileType = VALID_TYPES.has(rawType)
      ? (rawType as CommercialProfileType)
      : undefined;
    const plans = await listPublicCommercialPlans(profileType);
    return NextResponse.json({
      plans: plans.map((p) => ({
        ...p,
        features: Array.isArray(p.featuresJson) ? p.featuresJson : [],
        modules: Array.isArray(p.modulesJson) ? p.modulesJson : [],
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
