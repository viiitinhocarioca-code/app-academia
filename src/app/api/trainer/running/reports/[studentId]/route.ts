import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getTrainerPeriodReport } from "@/modules/running/pro-service";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

const RANGE_TYPES = new Set([
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "ANNUAL",
  "CUSTOM",
  "CYCLE",
]);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;
    const sp = request.nextUrl.searchParams;
    const rawRange = (sp.get("rangeType") ?? "MONTHLY").toUpperCase();
    const rangeType = (
      RANGE_TYPES.has(rawRange) ? rawRange : "MONTHLY"
    ) as Parameters<typeof getTrainerPeriodReport>[3]["rangeType"];

    const report = await getTrainerPeriodReport(trainerId, studentId, user.id, {
      rangeType,
      startDate: sp.get("startDate") ?? undefined,
      endDate: sp.get("endDate") ?? undefined,
      cycleName: sp.get("cycleName") ?? undefined,
    });
    return NextResponse.json(report);
  } catch (error) {
    return handleApiError(error);
  }
}
