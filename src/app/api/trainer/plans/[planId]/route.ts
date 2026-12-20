import {advancedFields} from "@/modules/biomechanics/prescription";
import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  assertTrainerOwnsPlan,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";
import { replaceTrainerPlanContent } from "@/modules/trainer/service";
import { updatePrescribedExercise } from "@/modules/workouts/service";

const cardioConfigSchema = z
  .object({
    enabled: z.boolean(),
    mode: z.enum(["RUNNING", "WALKING", "TREADMILL"]),
    targetKm: z.number().min(0.1).max(100).nullable().optional(),
    targetDurationMin: z.number().int().min(1).max(600).nullable().optional(),
    notes: z.string().max(300).nullable().optional(),
  })
  .nullable()
  .optional();

const replaceSchema = z.object({
  name: z.string().min(2).optional(),
  goal: z.string().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  publishNow: z.boolean().optional(),
  days: z
    .array(
      z.object({
        label: z.string().min(1),
        name: z.string().min(1),
        dayOfWeek: z.string().nullable().optional(),
        notes: z.string().nullable().optional(),
        cardioConfig: cardioConfigSchema,
        exercises: z.array(
          z.object({
            exerciseId: z.string().min(1),
            sets: z.number().int().min(1).max(20),
            repsRange: z.string().min(1),
            targetLoadKg: z.number().nonnegative().nullable().optional(),
            restSeconds: z.number().int().min(10).max(600).optional(),
            rpeTarget: z.number().min(1).max(10).nullable().optional(),
            notes: z.string().nullable().optional(),
            ...advancedFields,
      alternativeExerciseIds: z.array(z.string().min(1)).max(5).optional(),
          }),
        ),
      }),
    )
    .min(1),
});

const singleExercisePatchSchema = z.object({
  workoutExerciseId: z.string().min(1),
  sets: z.number().int().min(1).max(20).optional(),
  repsRange: z.string().min(1).optional(),
  targetLoadKg: z.number().nonnegative().nullable().optional(),
  restSeconds: z.number().int().min(10).max(600).optional(),
  notes: z.string().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ planId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { planId } = await context.params;

    await assertTrainerOwnsPlan(trainerId, planId, user.id, meta.ipAddress);

    const plan = await db.workoutPlan.findUniqueOrThrow({
      where: { id: planId },
      include: {
        student: { include: { user: { select: { name: true, email: true } } } },
        days: {
          orderBy: { orderIndex: "asc" },
          include: {
            exercises: {
              orderBy: { orderIndex: "asc" },
              include: {
                exercise: {
                  include: { primaryMuscle: true, equipment: true },
                },
              },
            },
          },
        },
      },
    });

    return NextResponse.json({ plan });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ planId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { planId } = await context.params;
    const body = await request.json();

    if ("days" in body) {
      const parsed = replaceSchema.parse(body);
      const plan = await replaceTrainerPlanContent({
        trainerId,
        actorUserId: user.id,
        planId,
        name: parsed.name,
        goal: parsed.goal,
        endsAt:
          parsed.endsAt !== undefined
            ? parsed.endsAt
              ? new Date(parsed.endsAt)
              : null
            : undefined,
        days: parsed.days,
        publishNow: parsed.publishNow,
        ipAddress: meta.ipAddress,
      });
      return NextResponse.json({ plan });
    }

    const parsed = singleExercisePatchSchema.parse(body);
    const updated = await updatePrescribedExercise({
      trainerId,
      actorUserId: user.id,
      planId,
      ...parsed,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ planId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { planId } = await context.params;

    await assertTrainerOwnsPlan(trainerId, planId, user.id, meta.ipAddress);

    await db.workoutPlan.update({
      where: { id: planId },
      data: { status: "ARCHIVED", isActive: false },
    });

    return NextResponse.json({ archived: true });
  } catch (error) {
    return handleApiError(error);
  }
}
