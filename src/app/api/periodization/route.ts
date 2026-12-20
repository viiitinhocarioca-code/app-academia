import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createPeriodizationPlan,
  listPeriodizationPlans,
  scheduleWorkoutPlanPublication,
} from "@/modules/periodization/service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  replacesId: z.string().min(1).optional(),
  studentId: z.string().min(1),
  name: z.string().min(2).max(140),
  goal: z.string().max(200).nullable().optional(),
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
  notes: z.string().max(1000).nullable().optional(),
  blocks: z
    .array(
      z.object({
        title: z.string().min(2).max(120),
        phaseType: z.enum(["ADAPTATION", "DEVELOPMENT", "RECOVERY", "ASSESSMENT", "CUSTOM"]),
        startsAt: z.string().min(8),
        endsAt: z.string().min(8),
        daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
        workoutPlanId: z.string().nullable().optional(),
        goal: z.string().nullable().optional(),
        notes: z.string().nullable().optional(),
      }),
    )
    .max(52).optional(),
});

const scheduleSchema = z.object({
  planId: z.string().min(1),
  scheduledPublishAt: z.string().min(8),
  approvedForScheduledPublish: z.boolean(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const studentId = request.nextUrl.searchParams.get("studentId") || undefined;
    const plans = await listPeriodizationPlans(trainerId, studentId);
    return NextResponse.json({ plans });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const plan = await createPeriodizationPlan(trainerId, user.id, parsed);
    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const body = await request.json();
    const parsed = scheduleSchema.parse(body);
    const plan = await scheduleWorkoutPlanPublication({ trainerId, ...parsed });
    return NextResponse.json({ plan });
  } catch (error) {
    return handleApiError(error);
  }
}