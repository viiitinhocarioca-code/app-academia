import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { fetchFromDevices } from "@/modules/activities/service";
import { HttpError, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/** Botão "Buscar do relógio". */
export async function POST() {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    if (!checkRateLimit(`atividades:buscar:${studentId}`, 6, 60 * 1000).allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Aguarde um minuto antes de buscar de novo.");
    }
    return NextResponse.json(await fetchFromDevices(studentId));
  } catch (error) {
    return handleApiError(error);
  }
}
