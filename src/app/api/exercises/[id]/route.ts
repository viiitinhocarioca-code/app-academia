import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getCurrentSessionUser, getRequestMeta } from "@/lib/auth";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import {
  deleteCustomExercise,
  getExerciseDetail,
  updateCustomExercise,
} from "@/modules/exercises/service";

const updateSchema = z.object({
  namePt: z.string().min(2).optional(),
  nameEn: z.string().optional(),
  description: z.string().max(500).optional(),
  primaryMuscleId: z.string().min(1).optional(),
  equipmentId: z.string().min(1).optional(),
  instructions: z.string().min(5).optional(),
  tips: z.string().optional(),
  aliases: z.array(z.string()).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentSessionUser();
    const meta = await getRequestMeta();
    const { id } = await context.params;

    const exercise = await getExerciseDetail({
      exerciseId: id,
      viewerRole: user?.role ?? "STUDENT",
      viewerTrainerId: user?.trainerId ?? null,
      actorUserId: user?.id,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ exercise });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateSchema.parse(body);

    const exercise = await updateCustomExercise({
      exerciseId: id,
      trainerId,
      actorUserId: user.id,
      ...parsed,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ exercise });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { id } = await context.params;

    const result = await deleteCustomExercise({
      exerciseId: id,
      trainerId,
      actorUserId: user.id,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
