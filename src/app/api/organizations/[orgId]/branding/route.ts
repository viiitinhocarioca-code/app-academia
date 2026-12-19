import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { updateOrganizationBranding } from "@/modules/organizations/service";
import { requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  name: z.string().min(2).max(120).optional(),
  logoUrl: z.string().max(500).nullable().optional(),
  heroImageUrl: z.string().max(500).nullable().optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  contactEmail: z.string().email().nullable().optional(),
  contactPhone: z.string().max(40).nullable().optional(),
  customDomain: z.string().max(120).nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const body = await request.json();
    const parsed = schema.parse(body);
    const organization = await updateOrganizationBranding(user.id, orgId, parsed);
    return NextResponse.json({ organization });
  } catch (error) {
    return handleApiError(error);
  }
}
