import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { polarAuthorizeUrl } from "@/modules/activities/polar";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/** Inicia o OAuth oficial da Polar (state assinado, escopo accesslink.read_all). */
export async function GET(request: Request) {
  try {
    const studentId = getStudentScopeId(await requireAuth());
    const origin = process.env.APP_BASE_URL ?? new URL(request.url).origin;
    return NextResponse.redirect(await polarAuthorizeUrl(studentId, `${origin}/api/student/atividades/polar/retorno`));
  } catch (error) {
    return handleApiError(error);
  }
}
