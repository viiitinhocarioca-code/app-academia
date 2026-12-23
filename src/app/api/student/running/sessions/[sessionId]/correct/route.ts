import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { correctRunningSessionAnomaly } from "@/modules/running/pro-service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  distanceKm: z.number().min(0.05).max(250),
  durationSeconds: z.number().int().min(10).max(43200),
  reason: z.string().max(300).nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { sessionId } = await context.params;
    const body = schema.parse(await request.json());
    const session = await correctRunningSessionAnomaly(
      user.id,
      { studentId },
      sessionId,
      body,
    );
    return NextResponse.json({ session });
  } catch (error) {
    return handleApiError(error);
  }
}
