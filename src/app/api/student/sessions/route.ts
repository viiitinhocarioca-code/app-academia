import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { db } from "@/lib/db";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";
import { startWorkoutSessionFromDay } from "@/modules/workouts/service";

const startSchema = z.object({
  dayId: z.string().min(1),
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
    const { dayId } = startSchema.parse(body);

    const session = await startWorkoutSessionFromDay({
      studentId,
      actorUserId: user.id,
      dayId,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ session }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
