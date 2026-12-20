import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { listClinicPatients, registerClinicPatient } from "@/modules/clinic/service";
import { requireAuth } from "@/modules/tenant/guard";

const postSchema = z.object({
  studentId: z.string().min(1),
  tags: z.array(z.string().max(40)).max(10).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const data = await listClinicPatients(user.id, orgId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const body = await request.json();
    const parsed = postSchema.parse(body);
    const patient = await registerClinicPatient(user.id, orgId, parsed);
    return NextResponse.json({ patient }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
