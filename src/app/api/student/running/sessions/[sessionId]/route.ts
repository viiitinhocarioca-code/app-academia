import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getStudentRunningDashboard,
  updateRunningSession,
} from "@/modules/running/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const patchSessionSchema = z.object({
  action: z.enum(["PAUSE", "RESUME", "FINISH", "CANCEL"]),
  distanceKm: z.number().min(0.05).max(200).optional(),
  durationSeconds: z.number().int().min(1).max(43200).optional(),
  notes: z.string().max(400).nullable().optional(),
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
    const body = await request.json();
    const parsed = patchSessionSchema.parse(body);

    const session = await updateRunningSession(
      studentId,
      sessionId,
      parsed.action,
      {
        distanceKm: parsed.distanceKm,
        durationSeconds: parsed.durationSeconds,
        notes: parsed.notes,
      },
    );
    const dashboard = await getStudentRunningDashboard(studentId);
    return NextResponse.json({ session, dashboard });
  } catch (error) {
    return handleApiError(error);
  }
}
