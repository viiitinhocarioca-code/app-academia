import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getStudentHydrationDashboard,
  updateStudentHydrationGoalByTrainer,
} from "@/modules/hydration/service";
import {
  assertRole,
  assertTrainerOwnsStudent,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const goalSchema = z.object({
  dailyTargetMl: z.number().int().min(500).max(8000),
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
    await assertTrainerOwnsStudent(trainerId, studentId, user.id);

    const dashboard = await getStudentHydrationDashboard(studentId);
    return NextResponse.json({
      dailyTargetMl: dashboard.goal.dailyTargetMl,
      todayTotalMl: dashboard.todayTotalMl,
      todayPercent: dashboard.todayPercent,
      weeklyStats: dashboard.weeklyStats,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;
    const body = await request.json();
    const parsed = goalSchema.parse(body);

    const goal = await updateStudentHydrationGoalByTrainer(
      trainerId,
      studentId,
      user.id,
      parsed.dailyTargetMl,
    );
    return NextResponse.json({ goal });
  } catch (error) {
    return handleApiError(error);
  }
}
