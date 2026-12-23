import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { deleteStudentFavoriteMeal } from "@/modules/nutrition/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ favoriteId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { favoriteId } = await context.params;
    const res = await deleteStudentFavoriteMeal(studentId, favoriteId);
    return NextResponse.json(res);
  } catch (error) {
    return handleApiError(error);
  }
}
