import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { toggleProductFavorite } from "@/modules/merchant/service";
import { requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  productId: z.string().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const { productId } = schema.parse(body);
    const result = await toggleProductFavorite(user.id, productId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
