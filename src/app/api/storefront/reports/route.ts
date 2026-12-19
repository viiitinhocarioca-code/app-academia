import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { createProductReport } from "@/modules/merchant/service";
import { requireAuth } from "@/modules/tenant/guard";

const reportSchema = z.object({
  productId: z.string().min(1),
  reason: z.string().min(3).max(100),
  details: z.string().max(600).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = reportSchema.parse(body);
    const report = await createProductReport({
      productId: parsed.productId,
      reporterId: user.id,
      reason: parsed.reason,
      details: parsed.details,
    });
    return NextResponse.json({ report }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
