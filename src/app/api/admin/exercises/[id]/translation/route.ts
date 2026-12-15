import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { assertRole, requireAuth } from "@/modules/tenant/guard";
import { reviewExerciseTranslation } from "@/modules/exercises/service";

const reviewSchema = z.object({
  namePt: z.string().min(2).optional(),
  description: z.string().max(500).optional(),
  instructions: z.string().optional(),
  instructionStepsPt: z.array(z.string().min(1)).optional(),
  aliases: z.array(z.string()).optional(),
  tips: z.string().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const meta = await getRequestMeta();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = reviewSchema.parse(body);

    const exercise = await reviewExerciseTranslation({
      exerciseId: id,
      adminUserId: user.id,
      ...parsed,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ exercise });
  } catch (error) {
    return handleApiError(error);
  }
}
