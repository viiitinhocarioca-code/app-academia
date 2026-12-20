import {advancedFields} from "@/modules/biomechanics/prescription";
import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { db } from "@/lib/db";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import { createTrainerPlan } from "@/modules/trainer/service";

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

const daySchema = z.object({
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
});

const createPlanSchema = z.object({
  studentId: z.string().min(1),
  templateId: z.string().nullable().optional(),
  name: z.string().min(2),
  goal: z.string().nullable().optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
  endsAt: z.string().datetime().nullable().optional(),
  days: z.array(daySchema).min(1),
});

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get("studentId") ?? undefined;

    const plans = await db.workoutPlan.findMany({
      where: {
        trainerId,
        ...(studentId ? { studentId } : {}),
      },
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

    const plan = await createTrainerPlan({
      trainerId,
      actorUserId: user.id,
      studentId: parsed.studentId,
      templateId: parsed.templateId,
      name: parsed.name,
      goal: parsed.goal,
      status: parsed.status,
      endsAt: parsed.endsAt ? new Date(parsed.endsAt) : null,
      days: parsed.days,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
