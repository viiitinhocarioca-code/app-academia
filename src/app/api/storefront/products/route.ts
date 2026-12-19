import { NextRequest, NextResponse } from "next/server";
import type { ProductCategory } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/api-utils";
import { getCurrentSessionUser } from "@/lib/auth";
import { searchStorefrontProducts } from "@/modules/merchant/service";

const VALID_CATEGORIES = new Set<string>([
  "SPORTS_APPAREL",
  "GYM_ACCESSORIES",
  "EQUIPMENT",
  "RUNNING_GEAR",
  "BOTTLES_SQUEEZES",
  "SPORTS_NUTRITION",
  "OTHER",
]);

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentSessionUser();
    const { searchParams } = new URL(request.url);
    const categoryRaw = searchParams.get("category") ?? "";
    const category = VALID_CATEGORIES.has(categoryRaw)
      ? (categoryRaw as ProductCategory)
      : undefined;
    const maxPriceRaw = searchParams.get("maxPriceCents");
    const maxPriceCents =
      maxPriceRaw && Number.isFinite(Number(maxPriceRaw))
        ? Math.max(0, Number(maxPriceRaw))
        : undefined;

    const result = await searchStorefrontProducts({
      userId: user?.id ?? null,
      query: searchParams.get("q") ?? undefined,
      category,
      brand: searchParams.get("brand") ?? undefined,
      city: searchParams.get("city") ?? undefined,
      promoOnly: searchParams.get("promoOnly") === "true",
      maxPriceCents,
      page: Number(searchParams.get("page") ?? "1") || 1,
      pageSize: Number(searchParams.get("pageSize") ?? "24") || 24,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
