import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import type { EvolutionPeriodFilter } from "@/modules/body-evolution/contracts";
import { buildBodyEvolutionReport } from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format") ?? "pdf";
    const period = (searchParams.get("period") as EvolutionPeriodFilter) || "all";

    const report = await buildBodyEvolutionReport(user, studentId, {
      period,
      baselineId: searchParams.get("baselineId"),
      currentId: searchParams.get("currentId"),
    });

    if (format === "json") {
      return NextResponse.json(report.json);
    }

    return new NextResponse(new Uint8Array(report.pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="relatorio-evolucao-corporal.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
