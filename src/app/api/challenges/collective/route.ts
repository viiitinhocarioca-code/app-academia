import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { db } from "@/lib/db";
import {
  createCollectiveChallenge,
  listCollectiveChallengesForStudent,
} from "@/modules/events/service";
import { assertRole, getStudentScopeId, HttpError, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  code: z.string().min(2).max(40),
  title: z.string().min(3).max(120),
  description: z.string().min(5).max(600),
  period: z.enum(["WEEKLY", "MONTHLY"]),
  metricType: z.enum(["WORKOUTS", "RUNNING_KM", "HYDRATION_DAYS", "ROUTINE_DAYS"]),
  targetValue: z.number().positive(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  studentIds: z.array(z.string().min(1)).min(1),
  organizationId: z.string().nullable().optional(),
  showRanking: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const challenges = await listCollectiveChallengesForStudent(studentId);
    return NextResponse.json({ challenges });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const uniqueStudentIds = Array.from(new Set(parsed.studentIds));

    // H-07: personal só pode atribuir desafios coletivos aos seus próprios alunos ativos
    if (user.role !== "ADMIN") {
      if (!user.trainerId) {
        throw new HttpError(403, "TRAINER_PROFILE_REQUIRED", "Perfil de personal obrigatório.");
      }
      const ownedCount = await db.trainerStudent.count({
        where: {
          trainerId: user.trainerId,
          studentId: { in: uniqueStudentIds },
          status: "ACTIVE",
        },
      });
      if (ownedCount !== uniqueStudentIds.length) {
        throw new HttpError(
          403,
          "FORBIDDEN_STUDENT",
          "Você só pode atribuir desafios a alunos ativos vinculados a você.",
        );
      }
    }

    const challenges = await createCollectiveChallenge(user.id, uniqueStudentIds, {
      ...parsed,
      trainerId: user.trainerId,
    });
    return NextResponse.json({ challenges }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
