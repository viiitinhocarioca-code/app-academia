import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { db } from "@/lib/db";
import { submitRunningFeedback } from "@/modules/running/pro-service";
import { serializeFeedback } from "@/modules/running/service";
import { assertRole, getStudentScopeId, HttpError, requireAuth } from "@/modules/tenant/guard";

const feedbackSchema = z.object({
  difficultyLevel: z.enum(["VERY_EASY", "EASY", "MODERATE", "HARD", "VERY_HARD"]),
  rpe: z.number().int().min(0).max(10).nullable().optional(),
  completedAsPlanned: z.boolean().nullable().optional(),
  neededExtraWalk: z.boolean().nullable().optional(),
  paceDifficulty: z.boolean().nullable().optional(),
  feltDiscomfort: z.boolean().nullable().optional(),
  wantsTrainerContact: z.boolean().nullable().optional(),
  comment: z.string().max(1000).nullable().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { sessionId } = await context.params;
    const session = await db.runningSession.findUnique({
      where: { id: sessionId },
      include: { runningFeedback: true },
    });
    if (!session || session.studentId !== studentId) {
      throw new HttpError(404, "RUNNING_SESSION_NOT_FOUND", "Sessão não encontrada.");
    }
    return NextResponse.json({
      feedback: session.runningFeedback ? serializeFeedback(session.runningFeedback) : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { sessionId } = await context.params;
    const body = feedbackSchema.parse(await request.json());
    const result = await submitRunningFeedback(studentId, sessionId, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
