import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";
import {
  AUTO_CLOSE_ANSWERS,
  reviewAutoClosedSession,
} from "@/modules/workouts/auto-close";

const bodySchema = z.object({ answer: z.enum(AUTO_CLOSE_ANSWERS) });

/** Resposta do aluno a "o treino foi concluído?" para treino encerrado automaticamente. */
export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { sessionId } = await context.params;
    const { answer } = bodySchema.parse(await request.json());
    const result = await reviewAutoClosedSession(studentId, sessionId, answer);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
