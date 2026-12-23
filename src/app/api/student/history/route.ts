import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentHistoryReport } from "@/modules/student/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { searchParams } = new URL(request.url);

    const rawWeek = searchParams.get("week");
    const parsedWeek = rawWeek ? Number(rawWeek) : null;

    const report = await getStudentHistoryReport(studentId, {
      planId: searchParams.get("planId") || null,
      dayLabel: searchParams.get("dayLabel") || null,
      exerciseId: searchParams.get("exerciseId") || null,
      exerciseKey: searchParams.get("exerciseKey") || null,
      week:
        parsedWeek && Number.isInteger(parsedWeek) && parsedWeek > 0
          ? parsedWeek
          : null,
      from: searchParams.get("from") || null,
      to: searchParams.get("to") || null,
    });

    return NextResponse.json(report);
  } catch (error) {
    return handleApiError(error);
  }
}
