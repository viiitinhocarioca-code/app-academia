import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { GYM_ENVIRONMENT_TYPES, setStudentTravelMode } from "@/modules/gyms/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  active: z.boolean(),
  environmentType: z.enum(GYM_ENVIRONMENT_TYPES).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = schema.parse(body);
    const result = await setStudentTravelMode({
      studentId,
      active: parsed.active,
      environmentType: parsed.environmentType,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
