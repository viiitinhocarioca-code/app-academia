import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentEvolution } from "@/modules/student/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { searchParams } = new URL(request.url);
    const exerciseKey = searchParams.get("exerciseKey") ?? undefined;
    const periodParam = Number(searchParams.get("periodDays") ?? "90");
    const periodDays = Number.isFinite(periodParam)
      ? Math.min(3650, Math.max(0, Math.round(periodParam)))
      : 90;

    const data = await getStudentEvolution({
      studentId,
      exerciseKey,
      periodDays,
    });

    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
