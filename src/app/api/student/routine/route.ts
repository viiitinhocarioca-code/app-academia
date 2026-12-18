import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getStudentRoutine,
  updateRoutineItemStatus,
} from "@/modules/routine/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const toggleItemSchema = z.object({
  itemId: z.string().min(1),
  status: z.enum(["PENDING", "COMPLETED", "MISSED", "CANCELLED"]),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const dateParam = request.nextUrl.searchParams.get("date") ?? undefined;
    const routine = await getStudentRoutine(studentId, dateParam);
    return NextResponse.json(routine);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = toggleItemSchema.parse(body);

    const updated = await updateRoutineItemStatus(
      studentId,
      parsed.itemId,
      parsed.status,
    );
    const routine = await getStudentRoutine(studentId, updated.scheduledDate);
    return NextResponse.json({ updated, routine });
  } catch (error) {
    return handleApiError(error);
  }
}
