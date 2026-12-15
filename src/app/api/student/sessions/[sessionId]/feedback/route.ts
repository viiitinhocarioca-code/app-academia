import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { saveStudentWorkoutFeedback } from "@/modules/student/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const feedbackSchema = z.object({
  difficultyRating: z.enum(["TOO_EASY", "ADEQUATE", "TOO_HARD"]),
  painReported: z.boolean().optional(),
  comment: z.string().max(800).optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const meta = await getRequestMeta();
    const { sessionId } = await context.params;

    const body = await request.json();
    const parsed = feedbackSchema.parse(body);

    const feedback = await saveStudentWorkoutFeedback({
      studentId,
      sessionId,
      actorUserId: user.id,
      difficultyRating: parsed.difficultyRating,
      painReported: parsed.painReported,
      comment: parsed.comment,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ feedback }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
