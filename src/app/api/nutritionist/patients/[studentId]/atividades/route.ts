import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getNutritionistPatientActivities } from "@/modules/activities/professional";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

/** Atividades do paciente vinculado (calorias e resumo; sem rota nem observações). */
export async function GET(request: Request, context: { params: Promise<{ studentId: string }> }) {
  try {
    const user = await requireAuth();
    const meta = await getRequestMeta();
    const { studentId } = await context.params;
    const days = Number(new URL(request.url).searchParams.get("dias") ?? "28");
    return NextResponse.json(
      await getNutritionistPatientActivities(
        { nutritionistId: getNutritionistScopeId(user), userId: user.id, ipAddress: meta.ipAddress },
        studentId,
        { days: Number.isFinite(days) ? days : 28 },
      ),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
