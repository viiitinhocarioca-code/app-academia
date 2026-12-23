import { NextResponse } from "next/server";
import { stravaExchange, stravaSync, verifyOAuthState } from "@/modules/saude/devices";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/** Retorno do OAuth: confere o state contra o aluno logado antes de gravar tokens (criptografados). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (status: string) => NextResponse.redirect(new URL(`/app/saude/dispositivos?strava=${status}`, url.origin));
  try {
    const studentId = getStudentScopeId(await requireAuth());
    if (url.searchParams.get("error")) return back("negado");
    const stateStudent = verifyOAuthState(url.searchParams.get("state") ?? "");
    if (stateStudent !== studentId) return back("invalido");
    const code = url.searchParams.get("code");
    if (!code) return back("invalido");
    await stravaExchange(studentId, code, url.searchParams.get("scope"));
    await stravaSync(studentId).catch(() => {});
    return back("ok");
  } catch {
    return back("erro");
  }
}
