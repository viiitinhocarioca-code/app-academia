import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { buildMedicalReport } from "@/modules/forca/report";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const studentId = getStudentScopeId(await requireAuth());
    const pdf = await buildMedicalReport(studentId);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="acompanhamento-para-consulta.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
