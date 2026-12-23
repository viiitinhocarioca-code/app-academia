import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { validateRepeatOrFavorite } from "@/modules/nutrition/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  favoriteId: z.string().optional(),
  logId: z.string().optional(),
  targetMealPlanMealId: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const parsed = schema.parse(await request.json());
    const result = await validateRepeatOrFavorite(studentId, parsed);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
