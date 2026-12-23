import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { stravaAuthorizeUrl } from "@/modules/saude/devices";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/** Inicia o OAuth oficial do Strava (state assinado, escopo mínimo de leitura). */
export async function GET(request: Request) {
  try {
    const studentId = getStudentScopeId(await requireAuth());
    const origin = process.env.APP_BASE_URL ?? new URL(request.url).origin;
    return NextResponse.redirect(await stravaAuthorizeUrl(studentId, `${origin}/api/student/saude/strava/retorno`));
  } catch (error) {
    return handleApiError(error);
  }
}
