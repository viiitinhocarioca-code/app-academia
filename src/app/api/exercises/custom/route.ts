import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { db } from "@/lib/db";
import { assertOrgMemberAccess } from "@/modules/organizations/service";
import { assertRole, getTrainerScopeId, HttpError, requireAuth } from "@/modules/tenant/guard";

const customExSchema = z.object({
  namePt: z.string().min(2).max(120),
  nameEn: z.string().max(120).optional(),
  primaryMuscleId: z.string().min(1),
  equipmentId: z.string().min(1),
  muscleRegion: z.string().max(80).nullable().optional(),
  movementPattern: z.string().max(80).nullable().optional(),
  description: z.string().max(1500).nullable().optional(),
  instructions: z.string().max(2500).nullable().optional(),
  tips: z.string().max(600).nullable().optional(),
  organizationId: z.string().nullable().optional(),
  submitForGlobalReview: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = user.trainerId ?? null;
    const exercises = await db.exercise.findMany({
      where: {
        isCustom: true,
        ...(user.role === "ADMIN"
          ? {}
          : {
              OR: [
                ...(trainerId ? [{ trainerId }] : []),
                { organization: { isActive:true,members: { some: { userId: user.id,role:{in:["OWNER","MANAGER","TRAINER"]} } } } },
              ],
            }),
      },
      include: {
        primaryMuscle: { select: { namePt: true } },
        equipment: { select: { namePt: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ exercises });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const body = await request.json();
    const parsed = customExSchema.parse(body);

    if (parsed.organizationId) {
      const member=await assertOrgMemberAccess(user.id,parsed.organizationId,false);
      if(!["OWNER","MANAGER","TRAINER"].includes(member.role))throw new HttpError(403,"FORBIDDEN_ORGANIZATION","Vínculo sem permissão para publicar na equipe.");
    }

    const [muscle, eq] = await Promise.all([
      db.muscleGroup.findUnique({ where: { id: parsed.primaryMuscleId } }),
      db.equipment.findUnique({ where: { id: parsed.equipmentId } }),
    ]);
    if (!muscle || !eq) {
      throw new HttpError(400, "INVALID_CATALOG_REF", "Grupo muscular ou equipamento inválido.");
    }

    const slug = `custom-${crypto.randomBytes(6).toString("hex")}`;
    const created = await db.exercise.create({
      data: {
        slug,
        trainerId,
        organizationId: parsed.organizationId ?? null,
        namePt: parsed.namePt.trim(),
        nameEn: parsed.nameEn?.trim() || parsed.namePt.trim(),
        primaryMuscleId: muscle.id,
        equipmentId: eq.id,
        muscleRegion: parsed.muscleRegion?.trim() || null,
        movementPattern: parsed.movementPattern?.trim() || null,
        description: parsed.description?.trim() || null,
        instructions: parsed.instructions?.trim() || null,
        tips: parsed.tips?.trim() || null,
        isCustom: true,
        // H-06: exercícios personalizados permanecem UNCLASSIFIED até revisão profissional
        classificationStatus: "UNCLASSIFIED",
        globalSubmissionStatus: parsed.submitForGlobalReview ? "PENDING_REVIEW" : null,
      },
    });
    return NextResponse.json({ exercise: created, label: "Exercício personalizado pelo profissional" }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
