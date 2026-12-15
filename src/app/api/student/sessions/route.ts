import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { db } from "@/lib/db";
import { startOrResumeStudentSession } from "@/modules/student/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const startSchema = z.object({
  dayId: z.string().min(1),
  clientSessionUuid: z.string().min(4).max(120).optional(),
  forceNew: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);

    const sessions = await db.workoutSession.findMany({
      where: { studentId },
      orderBy: { startedAt: "desc" },
      include: {
        exercises: {
          orderBy: { orderIndex: "asc" },
          include: { sets: { orderBy: { setNumber: "asc" } } },
        },
        feedback: true,
      },
      take: 30,
    });

    return NextResponse.json({ sessions });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const meta = await getRequestMeta();
    const body = await request.json();
    const parsed = startSchema.parse(body);

    const result = await startOrResumeStudentSession({
      studentId,
      actorUserId: user.id,
      dayId: parsed.dayId,
      clientSessionUuid: parsed.clientSessionUuid,
      forceNew: parsed.forceNew,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json(result, { status: result.resumed ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
