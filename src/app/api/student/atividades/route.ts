import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { createManualActivity, listActivities } from "@/modules/activities/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/** Lista de atividades do aluno (com resumo da semana). */
export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get("limit") ?? "20");
    return NextResponse.json(
      await listActivities(studentId, {
        cursor: url.searchParams.get("cursor") ?? undefined,
        from: url.searchParams.get("de") ?? undefined,
        to: url.searchParams.get("ate") ?? undefined,
        limit: Number.isFinite(limit) ? limit : 20,
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}

/** Registro manual de atividade. */
export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const result = await createManualActivity(studentId, await request.json());
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
