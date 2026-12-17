import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { listReviewableMediaForAdmin } from "@/modules/admin/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const { searchParams } = new URL(request.url);
    const limitParam = Number(searchParams.get("limit") ?? "80");
    const limit = Number.isFinite(limitParam) ? limitParam : 80;
    const media = await listReviewableMediaForAdmin(limit);
    return NextResponse.json({ media });
  } catch (error) {
    return handleApiError(error);
  }
}
