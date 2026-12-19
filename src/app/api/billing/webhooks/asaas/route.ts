import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getPaymentGatewayAdapter } from "@/modules/billing/gateway";
import { processPaymentWebhook } from "@/modules/billing/service";

export async function POST(request: NextRequest) {
  try {
    const headerToken = request.headers.get("asaas-access-token");
    const payload = (await request.json()) as Record<string, unknown>;
    const gateway = getPaymentGatewayAdapter();

    const result = await processPaymentWebhook({
      provider: gateway.provider,
      headerToken,
      payload,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
