import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getTrainerStudentActivities } from "@/modules/activities/professional";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

/** Atividades livres do aluno vinculado (últimos 28 dias por padrão). */
export async function GET(request: Request, context: { params: Promise<{ studentId: string }> }) {
  try {
    const user = await requireAuth();
    const meta = await getRequestMeta();
    const { studentId } = await context.params;
    const days = Number(new URL(request.url).searchParams.get("dias") ?? "28");
    return NextResponse.json(
      await getTrainerStudentActivities(
        { trainerId: getTrainerScopeId(user), userId: user.id, ipAddress: meta.ipAddress },
        studentId,
        { days: Number.isFinite(days) ? days : 28 },
      ),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
