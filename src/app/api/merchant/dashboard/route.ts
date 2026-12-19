import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getMerchantDashboardData } from "@/modules/merchant/service";
import { getMerchantScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    const merchantId = getMerchantScopeId(user);
    const data = await getMerchantDashboardData(merchantId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
