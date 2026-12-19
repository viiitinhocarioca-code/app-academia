import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createOrganization,
  listUserOrganizations,
} from "@/modules/organizations/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z.string().max(60).optional(),
  description: z.string().max(600).nullable().optional(),
  contactEmail: z.string().email().nullable().optional(),
  contactPhone: z.string().max(40).nullable().optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const organizations = await listUserOrganizations(user.id);
    return NextResponse.json({ organizations });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN", "TRAINER", "NUTRITIONIST", "MERCHANT"]);
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const organization = await createOrganization(user.id, parsed);
    return NextResponse.json({ organization }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
