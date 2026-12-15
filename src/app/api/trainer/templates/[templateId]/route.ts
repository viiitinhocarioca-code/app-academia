import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { db } from "@/lib/db";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import {
  deleteTrainerTemplate,
  updateTrainerTemplate,
} from "@/modules/trainer/service";

const patchSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().nullable().optional(),
  goal: z.string().nullable().optional(),
  level: z.string().nullable().optional(),
  days: z
    .array(
      z.object({
        label: z.string().min(1),
        name: z.string().min(1),
        dayOfWeek: z.string().nullable().optional(),
        notes: z.string().nullable().optional(),
        exercises: z.array(
          z.object({
            exerciseId: z.string().min(1),
            sets: z.number().int().min(1).max(20),
            repsRange: z.string().min(1),
            targetLoadKg: z.number().nonnegative().nullable().optional(),
            restSeconds: z.number().int().min(10).max(600).optional(),
            rpeTarget: z.number().min(1).max(10).nullable().optional(),
            notes: z.string().nullable().optional(),
          }),
        ),
      }),
    )
    .optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const { templateId } = await context.params;
    const template = await db.workoutTemplate.findUnique({
      where: { id: templateId },
    });
    if (!template || template.trainerId !== trainerId) {
      return NextResponse.json({ error: "Modelo não encontrado." }, { status: 404 });
    }
    return NextResponse.json({ template });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { templateId } = await context.params;
    const body = await request.json();
    const parsed = patchSchema.parse(body);

    const template = await updateTrainerTemplate({
      trainerId,
      actorUserId: user.id,
      templateId,
      ...parsed,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ template });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { templateId } = await context.params;

    const result = await deleteTrainerTemplate({
      trainerId,
      actorUserId: user.id,
      templateId,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
