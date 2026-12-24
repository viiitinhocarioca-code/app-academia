import { NextResponse } from "next/server";
import { polarExchange, polarSync } from "@/modules/activities/polar";
import { verifyOAuthState } from "@/modules/saude/devices";
import { HttpError, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/** Retorno do OAuth da Polar: confere o state contra o aluno logado antes de gravar o token. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (status: string) => NextResponse.redirect(new URL(`/app/saude/dispositivos?polar=${status}`, url.origin));
  try {
    const studentId = getStudentScopeId(await requireAuth());
    if (url.searchParams.get("error")) return back("negado");
    const stateStudent = verifyOAuthState(url.searchParams.get("state") ?? "");
    if (stateStudent !== studentId) return back("invalido");
    const code = url.searchParams.get("code");
    if (!code) return back("invalido");
    const origin = process.env.APP_BASE_URL ?? url.origin;
    await polarExchange(studentId, code, `${origin}/api/student/atividades/polar/retorno`);
    // Importa os últimos 30 dias; falha aqui não desfaz a conexão
    await polarSync(studentId).catch(() => {});
    return back("ok");
  } catch (error) {
    if (error instanceof HttpError && error.code === "POLAR_CONSENT_REQUIRED") return back("consentimento");
    return back("erro");
  }
}
