import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { buildBodyEvolutionReport } from "@/modules/body-evolution/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET(
  req: Request,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    getNutritionistScopeId(user);
    const { studentId } = await context.params;
    const { searchParams } = new URL(req.url);
    const report = await buildBodyEvolutionReport(user, studentId, {
      baselineId: searchParams.get("baselineId"),
      currentId: searchParams.get("currentId"),
    });
    if (searchParams.get("format") === "json") {
      return NextResponse.json(report.json);
    }
    return new NextResponse(new Uint8Array(report.pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="relatorio-evolucao-corporal-paciente.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
