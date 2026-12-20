import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getClinicDashboard, updateClinicInstitutionalProfile } from "@/modules/clinic/service";
import { requireAuth } from "@/modules/tenant/guard";
import { z } from "zod";

const patchSchema = z.object({
  clinicType: z.enum(["GYM", "STUDIO", "CLINIC", "NUTRITION_CENTER", "HYBRID"]).optional(),
  businessDocument: z.string().max(40).nullable().optional(),
  openingHoursJson: z.record(z.string(), z.unknown()).nullable().optional(),
  servicesOffered: z.array(z.string().max(60)).max(25).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const data = await getClinicDashboard(user.id, orgId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    const org = await updateClinicInstitutionalProfile(user.id, orgId, parsed);
    return NextResponse.json({ organization: org });
  } catch (error) {
    return handleApiError(error);
  }
}
