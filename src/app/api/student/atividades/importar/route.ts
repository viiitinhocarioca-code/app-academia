import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { importActivityFile } from "@/modules/activities/file-import";
import { HttpError, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/** Importa arquivo .FIT/.GPX/.TCX exportado do app do relógio (campo "arquivo"). */
export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    if (!checkRateLimit(`atividades:importar:${studentId}`, 20, 10 * 60 * 1000).allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Muitas importações seguidas. Tente de novo em alguns minutos.");
    }
    const form = await request.formData();
    const file = form.get("arquivo");
    if (!(file instanceof File)) {
      throw new HttpError(400, "FILE_REQUIRED", "Envie o arquivo do treino (.fit, .gpx ou .tcx).");
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await importActivityFile(studentId, file.name, bytes);
    return NextResponse.json(result, { status: result.outcome === "CREATED" ? 201 : 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
