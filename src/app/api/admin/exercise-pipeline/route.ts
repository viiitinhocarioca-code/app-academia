import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { getExerciseMediaPipelineDashboard } from "@/modules/admin/fase3-service";
import { assertRole, HttpError, requireAuth } from "@/modules/tenant/guard";

const patchSchema = z.object({
  exerciseId: z.string().min(1),
  mediaPriority: z.number().int().min(1).max(1000).optional(),
  mediaId: z.string().optional(),
  reviewStatus: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const { searchParams } = new URL(request.url);
    const data = await getExerciseMediaPipelineDashboard(
      searchParams.get("q") ?? undefined,
    );
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    const results: Record<string, unknown> = {};
    if (parsed.mediaPriority !== undefined) {
      results.exercise = await db.exercise.update({
        where: { id: parsed.exerciseId },
        data: { mediaPriority: parsed.mediaPriority },
      });
      await recordAuditLog({
        actorUserId: user.id,
        action: "ADMIN_EXERCISE_PRIORITY_UPDATED",
        entityType: "Exercise",
        entityId: parsed.exerciseId,
        metadata: { mediaPriority: parsed.mediaPriority },
      });
    }
    if (parsed.mediaId && parsed.reviewStatus) {
      const media = await db.exerciseMedia.findUnique({
        where: { id: parsed.mediaId },
      });
      if (!media || media.exerciseId !== parsed.exerciseId) {
        throw new HttpError(404, "MEDIA_NOT_FOUND", "Mídia não encontrada para este exercício.");
      }
      if (
        parsed.reviewStatus === "APPROVED" &&
        media.licenseStatus !== "LICENSED" &&
        media.licenseStatus !== "ORIGINAL_AI"
      ) {
        throw new HttpError(
          400,
          "UNAUTHORIZED_LICENSE",
          "Somente mídias LICENSED ou ORIGINAL_AI podem ser aprovadas.",
        );
      }
      results.media = await db.exerciseMedia.update({
        where: { id: parsed.mediaId },
        data: {
          reviewStatus: parsed.reviewStatus,
          isDistributable: parsed.reviewStatus === "APPROVED",
        },
      });
      await recordAuditLog({
        actorUserId: user.id,
        action: "ADMIN_EXERCISE_MEDIA_REVIEWED",
        entityType: "ExerciseMedia",
        entityId: parsed.mediaId,
        metadata: { exerciseId: parsed.exerciseId, reviewStatus: parsed.reviewStatus },
      });
    }
    return NextResponse.json(results);
  } catch (error) {
    return handleApiError(error);
  }
}
