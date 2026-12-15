import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import { updatePrescribedExercise } from "@/modules/workouts/service";

const patchSchema = z.object({
  workoutExerciseId: z.string().min(1),
  sets: z.number().int().min(1).max(20).optional(),
  repsRange: z.string().min(1).optional(),
  targetLoadKg: z.number().nonnegative().nullable().optional(),
  restSeconds: z.number().int().min(10).max(600).optional(),
  notes: z.string().optional(),
});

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
    const parsed = patchSchema.parse(body);

    const updated = await updatePrescribedExercise({
      trainerId,
      actorUserId: user.id,
      planId,
      workoutExerciseId: parsed.workoutExerciseId,
      sets: parsed.sets,
      repsRange: parsed.repsRange,
      targetLoadKg: parsed.targetLoadKg,
      restSeconds: parsed.restSeconds,
      notes: parsed.notes,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
