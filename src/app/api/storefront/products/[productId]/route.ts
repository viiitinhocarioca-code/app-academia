import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getCurrentSessionUser } from "@/lib/auth";
import { getStorefrontProductDetail } from "@/modules/merchant/service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ productId: string }> },
) {
  try {
    const user = await getCurrentSessionUser();
    const { productId } = await context.params;
    const result = await getStorefrontProductDetail(productId, user?.id ?? null);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
