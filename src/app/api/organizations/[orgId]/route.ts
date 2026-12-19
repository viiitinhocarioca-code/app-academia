import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getOrganizationDetail } from "@/modules/organizations/service";
import { requireAuth } from "@/modules/tenant/guard";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const data = await getOrganizationDetail(user.id, orgId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
