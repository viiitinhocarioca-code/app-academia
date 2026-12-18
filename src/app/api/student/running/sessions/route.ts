import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getStudentRunningDashboard,
  recordManualRunningSession,
  startRunningSession,
} from "@/modules/running/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const createRunningSessionSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("TIMER"),
    environment: z.enum(["STREET", "TREADMILL"]),
    clientSessionUuid: z.string().min(1).max(120).optional(),
    notes: z.string().max(400).nullable().optional(),
  }),
  z.object({
    mode: z.literal("MANUAL"),
    environment: z.enum(["STREET", "TREADMILL"]),
    localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    distanceKm: z.number().min(0.05).max(200),
    durationSeconds: z.number().int().min(10).max(43200),
    clientSessionUuid: z.string().min(1).max(120).optional(),
    notes: z.string().max(400).nullable().optional(),
  }),
]);

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = createRunningSessionSchema.parse(body);

    const session =
      parsed.mode === "TIMER"
        ? await startRunningSession(studentId, {
            environment: parsed.environment,
            clientSessionUuid: parsed.clientSessionUuid,
            notes: parsed.notes,
          })
        : await recordManualRunningSession(studentId, {
            environment: parsed.environment,
            localDate: parsed.localDate,
            distanceKm: parsed.distanceKm,
            durationSeconds: parsed.durationSeconds,
            clientSessionUuid: parsed.clientSessionUuid,
            notes: parsed.notes,
          });

    const dashboard = await getStudentRunningDashboard(studentId);
    return NextResponse.json({ session, dashboard }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
