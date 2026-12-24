import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import type { ExecutionCommand } from "@/modules/execution/contracts";
import { toSmartwatchSnapshot } from "@/modules/execution/engine";
import {
  applyServerExecutionBatch,
  getStudentExecutionSession,
} from "@/modules/student/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const baseCmd = {
  clientMutationId: z.string().min(3).max(160),
  nowMs: z.number().int().positive().optional(),
};

const executionCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("START_SESSION"), ...baseCmd }),
  z.object({
    type: z.literal("COMPLETE_SET"),
    ...baseCmd,
    exerciseSessionId: z.string().min(1),
    reps: z.number().min(1).max(500),
    loadKg: z.number().min(0).max(2000),
    restSecondsOverride: z.number().int().min(0).max(600).optional().nullable(),
    notes: z.string().max(300).optional().nullable(),
  }),
  z.object({
    type: z.literal("UNDO_LAST_SET"),
    ...baseCmd,
    exerciseSessionId: z.string().min(1),
  }),
  z.object({
    type: z.literal("UPDATE_SET"),
    ...baseCmd,
    exerciseSessionId: z.string().min(1),
    setNumber: z.number().int().min(1).max(100),
    reps: z.number().min(1).max(500),
    loadKg: z.number().min(0).max(2000),
    restSecondsOverride: z.number().int().min(0).max(600).optional().nullable(),
    notes: z.string().max(300).optional().nullable(),
  }),
  z.object({ type: z.literal("PAUSE_REST"), ...baseCmd }),
  z.object({ type: z.literal("RESUME_REST"), ...baseCmd }),
  z.object({
    type: z.literal("ADJUST_REST"),
    ...baseCmd,
    deltaSeconds: z.number().int().min(-300).max(300),
  }),
  z.object({ type: z.literal("SKIP_REST"), ...baseCmd }),
  z.object({ type: z.literal("FINISH_REST_ELAPSED"), ...baseCmd }),
  z.object({
    type: z.literal("NEXT_EXERCISE"),
    ...baseCmd,
    fromExerciseSessionId: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal("FINISH_EXERCISE_EARLY"),
    ...baseCmd,
    exerciseSessionId: z.string().min(1),
    reason: z.string().max(300).optional().nullable(),
  }),
  z.object({
    type: z.literal("SELECT_EXERCISE"),
    ...baseCmd,
    exerciseIndex: z.number().int().min(0).max(100),
  }),
  z.object({
    type: z.literal("SKIP_EXERCISE"),
    ...baseCmd,
    exerciseSessionId: z.string().min(1),
    reason: z.string().max(300).optional().nullable(),
  }),
  z.object({
    type: z.literal("DEFER_BUSY_EXERCISE"),
    ...baseCmd,
    exerciseSessionId: z.string().min(1),
  }),
  z.object({
    type: z.literal("SUBSTITUTE_WITH_ALTERNATIVE"),
    ...baseCmd,
    exerciseSessionId: z.string().min(1),
    alternativeExerciseId: z.string().min(1),
    reason: z.string().max(300).optional().nullable(),
  }),
  z.object({ type: z.literal("PAUSE_WORKOUT"), ...baseCmd }),
  z.object({ type: z.literal("RESUME_WORKOUT"), ...baseCmd }),
  z.object({
    type: z.literal("FINISH_WORKOUT"),
    ...baseCmd,
    mode: z.enum(["AUTO", "PARTIAL"]).optional(),
    notes: z.string().max(800).optional().nullable(),
  }),
]);

const batchBodySchema = z.union([
  z.object({
    commands: z.array(executionCommandSchema).min(1).max(100),
  }),
  z.object({
    command: executionCommandSchema,
  }),
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const meta = await getRequestMeta();
    const { sessionId } = await context.params;

    const data = await getStudentExecutionSession({
      studentId,
      sessionId,
      actorUserId: user.id,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({
      executionState: data.executionState,
      summary: data.summary,
      smartwatchSnapshot: toSmartwatchSnapshot(data.executionState),
      feedback: data.session.feedback,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const meta = await getRequestMeta();
    const { sessionId } = await context.params;

    const raw = await request.json();
    const parsed = batchBodySchema.parse(raw);
    const commands = (
      "commands" in parsed ? parsed.commands : [parsed.command]
    ) as ExecutionCommand[];

    const result = await applyServerExecutionBatch({
      studentId,
      sessionId,
      actorUserId: user.id,
      commands,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({
      ...result,
      smartwatchSnapshot: toSmartwatchSnapshot(result.executionState),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
