import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  deleteHydrationLog,
  getStudentHydrationDashboard,
  updateHydrationLog,
} from "@/modules/hydration/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const updateLogSchema = z.object({
  volumeMl: z.number().int().min(10).max(5000).optional(),
  containerLabel: z.string().min(1).max(60).optional(),
  notes: z.string().max(200).nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ logId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { logId } = await context.params;
    const body = await request.json();
    const parsed = updateLogSchema.parse(body);

    const log = await updateHydrationLog(studentId, logId, parsed);
    const dashboard = await getStudentHydrationDashboard(studentId, log.localDate);
    return NextResponse.json({ log, dashboard });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ logId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { logId } = await context.params;

    const deleted = await deleteHydrationLog(studentId, logId);
    const dashboard = await getStudentHydrationDashboard(studentId);
    return NextResponse.json({ ...deleted, dashboard });
  } catch (error) {
    return handleApiError(error);
  }
}
