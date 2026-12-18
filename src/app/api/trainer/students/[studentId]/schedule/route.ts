import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createRoutineScheduledItem,
  getTrainerStudentScheduleItems,
} from "@/modules/routine/service";
import {
  assertRole,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const createScheduleSchema = z.object({
  type: z.enum([
    "PHYSICAL_ASSESSMENT",
    "REASSESSMENT",
    "CONSULTATION",
    "HABIT",
  ]),
  title: z.string().min(2).max(120),
  description: z.string().max(400).nullable().optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  scheduledTime: z.string().max(10).nullable().optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;
    const items = await getTrainerStudentScheduleItems(
      trainerId,
      studentId,
      user.id,
    );
    return NextResponse.json({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;
    const body = await request.json();
    const parsed = createScheduleSchema.parse(body);

    const created = await createRoutineScheduledItem(
      trainerId,
      studentId,
      parsed,
      user.id,
    );
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
