import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { db } from "@/lib/db";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import { createWorkoutPlan } from "@/modules/workouts/service";

const createPlanSchema = z.object({
  studentId: z.string().min(1),
  name: z.string().min(2),
  goal: z.string().optional(),
  days: z
    .array(
      z.object({
        label: z.string().min(1),
        name: z.string().min(1),
        dayOfWeek: z.string().optional(),
        notes: z.string().optional(),
        exercises: z.array(
          z.object({
            exerciseId: z.string().min(1),
            sets: z.number().int().min(1).max(20),
            repsRange: z.string().min(1),
            targetLoadKg: z.number().nonnegative().nullable().optional(),
            restSeconds: z.number().int().min(10).max(600).optional(),
            rpeTarget: z.number().min(1).max(10).nullable().optional(),
            notes: z.string().optional(),
          }),
        ),
      }),
    )
    .min(1),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);

    const plans = await db.workoutPlan.findMany({
      where: { trainerId },
      include: {
        student: { include: { user: { select: { name: true, email: true } } } },
        days: {
          orderBy: { orderIndex: "asc" },
          include: {
            exercises: {
              orderBy: { orderIndex: "asc" },
              include: { exercise: true },
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return NextResponse.json({ plans });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const body = await request.json();
    const parsed = createPlanSchema.parse(body);

    const plan = await createWorkoutPlan({
      trainerId,
      actorUserId: user.id,
      studentId: parsed.studentId,
      name: parsed.name,
      goal: parsed.goal,
      days: parsed.days,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
