import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentHistoryReport } from "@/modules/student/service";
import { HttpError, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/**
 * Detalhe de uma sessão do histórico. O aluno vem sempre da sessão autenticada;
 * o ID recebido só filtra dentro dos registros do próprio aluno.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { sessionId } = await context.params;

    const report = await getStudentHistoryReport(studentId, { sessionId });
    const session = report.sessions[0];
    if (!session) {
      throw new HttpError(404, "SESSION_NOT_FOUND", "Sessão não encontrada.");
    }
    const protocol =
      report.protocols.find(
        (p) => p.id === (session.planId ?? `snapshot::${session.planName}::v${session.planVersion}`),
      ) ?? null;
    return NextResponse.json({
      timeZone: report.timeZone,
      session,
      protocolTotalWeeks: protocol?.totalWeeks ?? null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
