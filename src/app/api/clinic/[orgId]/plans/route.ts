import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createMultidisciplinaryPlan,
  updateMultidisciplinaryTaskStatus,
} from "@/modules/clinic/service";
import { requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  studentId: z.string().min(1),
  title: z.string().min(3).max(140),
  sharedObjective: z.string().min(5).max(1000),
  targetDate: z.string().nullable().optional(),
  tasks: z
    .array(
      z.object({
        domain: z.enum(["TRAINING", "RUNNING", "NUTRITION", "RECEPTION", "GENERAL"]),
        title: z.string().min(2).max(140),
        description: z.string().max(400).nullable().optional(),
        assigneeUserId: z.string().nullable().optional(),
        dueDate: z.string().nullable().optional(),
      }),
    )
    .optional(),
});

const patchTaskSchema = z.object({
  taskId: z.string().min(1),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const plan = await createMultidisciplinaryPlan(user.id, orgId, parsed);
    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const body = await request.json();
    const parsed = patchTaskSchema.parse(body);
    const task = await updateMultidisciplinaryTaskStatus(user.id, orgId, parsed.taskId, parsed.status);
    return NextResponse.json({ task });
  } catch (error) {
    return handleApiError(error);
  }
}
