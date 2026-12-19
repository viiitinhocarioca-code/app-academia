import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { addOrganizationMember } from "@/modules/organizations/service";
import { requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  email: z.string().email(),
  role: z.enum(["OWNER", "MANAGER", "TRAINER", "NUTRITIONIST", "STAFF"]),
  unitId: z.string().nullable().optional(),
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
    const member = await addOrganizationMember(user.id, orgId, parsed);
    return NextResponse.json({ member }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
