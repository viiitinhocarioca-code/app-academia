import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { deleteStudentMealLog, updateStudentMealLog } from "@/modules/nutrition/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const updateSchema = z.object({
  status: z.enum(["PENDING", "BUILDING", "PARTIAL", "COMPLETED", "SKIPPED"]).optional(),
  items: z
    .array(
      z.object({
        foodItemId: z.string().optional(),
        groupId: z.string().optional(),
        groupLabel: z.string().optional(),
        name: z.string().min(1),
        unit: z.string().max(30).optional(),
        preparationState: z.string().max(30).nullable().optional(),
        grams: z.number().min(0).max(5000),
        prescribedGrams: z.number().min(0).max(5000).optional(),
        plannedGrams: z.number().min(0).max(5000).optional(),
        consumedGrams: z.number().min(0).max(5000).optional(),
        proportionPct: z.number().min(0).max(100).optional(),
        substitutedFrom: z.string().max(120).nullable().optional(),
        energyKcalPer100g: z.number().min(0).optional(),
        carbsPer100g: z.number().min(0).optional(),
        proteinPer100g: z.number().min(0).optional(),
        fatPer100g: z.number().min(0).optional(),
        fiberPer100g: z.number().min(0).optional(),
      }),
    )
    .optional(),
  notes: z.string().max(400).nullable().optional(),
  reason: z.string().max(200).nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ logId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { logId } = await context.params;
    const parsed = updateSchema.parse(await request.json());
    const log = await updateStudentMealLog(studentId, logId, parsed);
    return NextResponse.json({ log });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ logId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { logId } = await context.params;
    const res = await deleteStudentMealLog(studentId, logId);
    return NextResponse.json(res);
  } catch (error) {
    return handleApiError(error);
  }
}
