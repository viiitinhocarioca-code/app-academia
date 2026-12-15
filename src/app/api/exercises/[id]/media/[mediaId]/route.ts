import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { requireAuth } from "@/modules/tenant/guard";
import { removeExerciseMedia } from "@/modules/exercises/media";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; mediaId: string }> },
) {
  try {
    const user = await requireAuth();
    const meta = await getRequestMeta();
    const { id, mediaId } = await context.params;

    const result = await removeExerciseMedia({
      exerciseId: id,
      mediaId,
      actorUserId: user.id,
      actorRole: user.role,
      trainerId: user.trainerId,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
