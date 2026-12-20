import {alternative} from "@/modules/biomechanics/prescription";
import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getSubstitutionsForExercise } from "@/modules/biomechanics/substitution";
import { db } from "@/lib/db";
import { HttpError, requireAuth } from "@/modules/tenant/guard";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const sp = request.nextUrl.searchParams;
    const exerciseId = sp.get("exerciseId")?.trim();
    if (!exerciseId) {
      throw new HttpError(400, "MISSING_EXERCISE_ID", "Informe exerciseId.");
    }
    const includeIncompatible = sp.get("includeIncompatible") === "true" && (user.role === "TRAINER" || user.role === "ADMIN");
    const requestedGymId = sp.get("gymId")?.trim() || null;

    let studentId: string | null = user.studentId ?? null;
    let gymId: string | null = requestedGymId;
    if (user.studentId && !gymId) {
      const spf = await db.studentProfile.findUnique({
        where: { id: user.studentId },
        select: { activeGymId: true, primaryGymId: true },
      });
      gymId = spf?.activeGymId ?? spf?.primaryGymId ?? null;
    }

    const workoutExerciseId = sp.get("workoutExerciseId")?.trim() || null;
    let allowSubstitution = true;
    let prescriptionUpdatedAt:Date|undefined;
    let trainerId=user.trainerId??null;
    let legacyAlternativeIds: string[] = [];
    let blockedAlternativeIds: string[] = [];
    let prescribedConfigs: Array<{ exerciseId: string; sets?: number; repsRange?: string; targetLoadKg?: number | null; restSeconds?: number; trainingMethod?: string }> = [];

    let sourceExerciseId = exerciseId;
    if (workoutExerciseId) {
      const we = await db.workoutExercise.findUnique({
        where: { id: workoutExerciseId },
        include: { day: { include: { plan: { select: { trainerId: true, studentId: true, status:true,isActive:true,updatedAt:true,startsAt:true,endsAt:true } } } } },
      });
      if(!we)throw new HttpError(404,"PLAN_ITEM_NOT_FOUND","Item não encontrado.");
      if (we) {
        const canView =
          user.role === "ADMIN" ||
          (user.trainerId && we.day.plan.trainerId === user.trainerId) ||
          (user.studentId && we.day.plan.studentId === user.studentId && we.day.plan.isActive && we.day.plan.status==="PUBLISHED" && we.day.plan.startsAt<=new Date() && (!we.day.plan.endsAt||we.day.plan.endsAt>=new Date()));
        if (!canView) {
          throw new HttpError(403, "FORBIDDEN_WORKOUT_EXERCISE", "Sem acesso a este exercício da ficha.");
        }
        // M-01: vincula sourceExerciseId ao exercício real da ficha
        sourceExerciseId = we.exerciseId;
        studentId = we.day.plan.studentId;
        trainerId=we.day.plan.trainerId;
        prescriptionUpdatedAt=we.day.plan.updatedAt;
        if(!await db.trainerStudent.findFirst({where:{studentId,trainerId,status:"ACTIVE"}}))throw new HttpError(403,"NO_LINK","Vínculo inativo.");
        allowSubstitution = we.allowSubstitution && we.trainingMethod==="TRADITIONAL";
        legacyAlternativeIds = we.alternativeExerciseIds;
        blockedAlternativeIds = we.blockedAlternativeIds;
        if (Array.isArray(we.alternativeConfigsJson)) {
          const parsed=alternative.array().safeParse(we.alternativeConfigsJson);
          if(parsed.success)prescribedConfigs=parsed.data.filter(a=>legacyAlternativeIds.includes(a.exerciseId));
        }
      }
    }

    // M-01: impede consultar inventário de academia privada de terceiros via gymId
    if (gymId) {
      const gym = await db.gymFacility.findUnique({ where: { id: gymId } });
      if (!gym) {
        throw new HttpError(404,"GYM_NOT_FOUND","Ambiente não encontrado.");
      } else if (!gym.isPublic && gym.createdByUserId !== user.id) {
        const allowedGym =
          user.role === "ADMIN" ||
          (user.trainerId && gym.trainerId === user.trainerId) ||
          (studentId
            ? Boolean(
                await db.studentGymLink.findUnique({
                  where: { studentId_gymId: { studentId, gymId: gym.id } },
                  select: { id: true },
                }),
              )
            : false);
        if (!allowedGym) {
          throw new HttpError(403, "FORBIDDEN_GYM", "Sem permissão para consultar equipamentos desta academia.");
        }
      }
    }

    const evaluations = await getSubstitutionsForExercise({
      sourceExerciseId,
      studentId,
      trainerId,prescriptionUpdatedAt,
      gymId,
      allowSubstitution,
      legacyAlternativeIds,
      blockedAlternativeIds,
      prescribedConfigs,
      includeIncompatible,
    });

    return NextResponse.json({ substitutions: user.role==="STUDENT"?evaluations.filter(e=>e.level==="AUTHORIZED_DIRECT"&&e.prescribedConfig):evaluations, gymId });
  } catch (error) {
    return handleApiError(error);
  }
}
