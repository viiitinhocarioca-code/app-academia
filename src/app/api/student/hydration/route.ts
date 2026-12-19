import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getStudentHydrationDashboard,
  logHydrationIntake,
  syncHydrationBatch,
  updateHydrationGoal,
} from "@/modules/hydration/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const logSchema = z.object({
  volumeMl: z.number().int().min(10).max(5000),
  containerLabel: z.string().min(1).max(60),
  loggedAt: z.string().optional(),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  clientMutationId: z.string().min(1).max(120).optional(),
  notes: z.string().max(200).nullable().optional(),
});

const batchMutationSchema = z.discriminatedUnion("action", [
  z.object({
    clientMutationId: z.string().min(1).max(120),
    action: z.literal("CREATE"),
    queuedAt: z.string(),
    payload: z.object({
      volumeMl: z.number().int().min(10).max(5000),
      containerLabel: z.string().min(1).max(60),
      loggedAt: z.string(),
      localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      notes: z.string().max(200).nullable().optional(),
    }),
  }),
  z.object({
    clientMutationId: z.string().min(1).max(120),
    action: z.literal("UPDATE"),
    queuedAt: z.string(),
    payload: z.object({
      logId: z.string().min(1),
      volumeMl: z.number().int().min(10).max(5000).optional(),
      containerLabel: z.string().min(1).max(60).optional(),
      notes: z.string().max(200).nullable().optional(),
    }),
  }),
  z.object({
    clientMutationId: z.string().min(1).max(120),
    action: z.literal("DELETE"),
    queuedAt: z.string(),
    payload: z.object({
      logId: z.string().min(1),
    }),
  }),
]);

const batchSchema = z.object({
  batch: z.array(batchMutationSchema).min(1).max(100),
});

const updateGoalSchema = z.object({
  dailyTargetMl: z.number().int().min(500).max(8000).optional(),
  reminderEnabled: z.boolean().optional(),
  reminderIntervalMin: z.number().int().min(15).max(480).optional(),
  reminderStartTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).optional(),
  reminderEndTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).optional(),
  reminderDaysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  suspendWhenGoalMet: z.boolean().optional(),
  quietStartHour: z.number().int().min(0).max(23).optional(),
  quietEndHour: z.number().int().min(0).max(23).optional(),
  timezone: z.string().min(2).max(80).optional(),
  containers: z
    .array(
      z.object({
        id: z.string().min(1).max(48),
        label: z.string().min(1).max(60),
        volumeMl: z.number().int().min(50).max(5000),
        kind: z.enum(["cup", "bottle", "custom"]),
      }),
    )
    .min(1)
    .max(12)
    .optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const dateParam = request.nextUrl.searchParams.get("date") ?? undefined;
    const dashboard = await getStudentHydrationDashboard(studentId, dateParam);
    return NextResponse.json(dashboard);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();

    if (body && Array.isArray(body.batch)) {
      const parsed = batchSchema.parse(body);
      const result = await syncHydrationBatch(studentId, parsed.batch);
      return NextResponse.json(result, { status: 201 });
    }

    const parsed = logSchema.parse(body);
    const log = await logHydrationIntake(studentId, parsed);
    const dashboard = await getStudentHydrationDashboard(studentId, log.localDate);
    return NextResponse.json({ log, dashboard }, { status: 201 });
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
    const parsed = updateGoalSchema.parse(body);
    const goal = await updateHydrationGoal(studentId, parsed);
    const dashboard = await getStudentHydrationDashboard(studentId);
    return NextResponse.json({ goal, dashboard });
  } catch (error) {
    return handleApiError(error);
  }
}
