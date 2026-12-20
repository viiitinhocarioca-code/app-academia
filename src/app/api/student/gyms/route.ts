import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getStudentGymContext, linkStudentToGym } from "@/modules/gyms/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const linkSchema = z.object({
  gymId: z.string().min(1),
  isPrimary: z.boolean().optional(),
  setActive: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const ctx = await getStudentGymContext(studentId);
    return NextResponse.json(ctx);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = linkSchema.parse(body);
    const ctx = await linkStudentToGym({
      studentId,
      gymId: parsed.gymId,
      isPrimary: parsed.isPrimary,
      setActive: parsed.setActive ?? true,
    });
    return NextResponse.json(ctx);
  } catch (error) {
    return handleApiError(error);
  }
}
