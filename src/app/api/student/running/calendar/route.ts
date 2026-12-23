import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getStudentRunningCalendar,
  rescheduleStudentWorkout,
} from "@/modules/running/pro-service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const sp = request.nextUrl.searchParams;
    const data = await getStudentRunningCalendar(studentId, {
      startDate: sp.get("startDate") ?? undefined,
      endDate: sp.get("endDate") ?? undefined,
      anchorDate: sp.get("anchorDate") ?? undefined,
    });
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

const rescheduleSchema = z.object({
  workoutId: z.string().min(1),
  newDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = rescheduleSchema.parse(await request.json());
    const workout = await rescheduleStudentWorkout(
      studentId,
      body.workoutId,
      body.newDate,
    );
    return NextResponse.json({ workout });
  } catch (error) {
    return handleApiError(error);
  }
}
