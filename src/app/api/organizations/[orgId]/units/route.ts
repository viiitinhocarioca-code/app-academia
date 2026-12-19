import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { createOrganizationUnit } from "@/modules/organizations/service";
import { requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  name: z.string().min(2).max(120),
  city: z.string().max(80).nullable().optional(),
  state: z.string().max(40).nullable().optional(),
  address: z.string().max(240).nullable().optional(),
  phone: z.string().max(40).nullable().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const body = await request.json();
    const parsed = schema.parse(body);
    const unit = await createOrganizationUnit(user.id, orgId, parsed);
    return NextResponse.json({ unit }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
