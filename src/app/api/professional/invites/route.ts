import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { createProfessionalStudentInvite } from "@/modules/multiprofessional/service";
import {
  getNutritionistScopeId,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const createInviteSchema = z.object({
  modality: z.enum(["TRAINER", "NUTRITIONIST"]),
  email: z.string().email().nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = createInviteSchema.parse(body);

    const trainerId = parsed.modality === "TRAINER" ? getTrainerScopeId(user) : null;
    const nutritionistId =
      parsed.modality === "NUTRITIONIST" ? getNutritionistScopeId(user) : null;

    const invite = await createProfessionalStudentInvite({
      actorUserId: user.id,
      modality: parsed.modality,
      trainerId,
      nutritionistId,
      email: parsed.email ?? null,
    });
    return NextResponse.json({ invite }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
