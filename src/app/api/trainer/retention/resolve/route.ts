import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getTrainerRetentionDashboard,
  resolveRetentionAlert,
} from "@/modules/retention/service";
import {
  assertRole,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const resolveSchema = z.object({
  studentId: z.string().min(1),
  category: z.enum([
    "NO_RECENT_ACCESS",
    "NO_RECENT_WORKOUT_LOG",
    "LOW_WEEKLY_FREQUENCY",
    "PLAN_EXPIRING",
    "PLAN_EXPIRED",
    "ASSESSMENT_OVERDUE",
    "REASSESSMENT_UPCOMING",
    "CONSULTATION_NO_RETURN",
    "GOAL_NOT_MET",
    "STUDENT_RETURNED",
  ]),
  eventKey: z.string().min(1).max(140),
  note: z.string().max(300).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const body = await request.json();
    const parsed = resolveSchema.parse(body);

    const resolution = await resolveRetentionAlert(
      trainerId,
      parsed.studentId,
      user.id,
      {
        category: parsed.category,
        eventKey: parsed.eventKey,
        note: parsed.note ?? null,
      },
    );
    const dashboard = await getTrainerRetentionDashboard(trainerId, user.id);
    return NextResponse.json({ resolution, dashboard });
  } catch (error) {
    return handleApiError(error);
  }
}
