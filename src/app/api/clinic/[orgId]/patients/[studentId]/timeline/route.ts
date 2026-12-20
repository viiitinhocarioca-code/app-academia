import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getClinicPatientTimeline } from "@/modules/clinic/service";
import { requireAuth } from "@/modules/tenant/guard";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string; studentId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId, studentId } = await context.params;
    const timeline = await getClinicPatientTimeline(user.id, orgId, studentId);
    return NextResponse.json({ timeline });
  } catch (error) {
    return handleApiError(error);
  }
}
