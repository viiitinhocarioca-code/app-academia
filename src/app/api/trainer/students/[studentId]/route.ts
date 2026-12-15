import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import {
  getTrainerStudentComprehensive,
  updateTrainerStudentAndLink,
} from "@/modules/trainer/service";

const patchStudentSchema = z.object({
  name: z.string().min(2).optional(),
  goal: z.string().max(200).nullable().optional(),
  heightCm: z.number().int().min(100).max(250).nullable().optional(),
  weightKg: z.number().min(25).max(350).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
  linkStatus: z.enum(["ACTIVE", "PAUSED", "ARCHIVED"]).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { studentId } = await context.params;

    const detail = await getTrainerStudentComprehensive({
      trainerId,
      studentId,
      actorUserId: user.id,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json(detail);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { studentId } = await context.params;
    const body = await request.json();
    const parsed = patchStudentSchema.parse(body);

    const updated = await updateTrainerStudentAndLink({
      trainerId,
      studentId,
      actorUserId: user.id,
      ...parsed,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
