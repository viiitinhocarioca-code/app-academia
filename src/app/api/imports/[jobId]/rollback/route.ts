import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { rollbackImportJob } from "@/modules/imports/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ jobId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "NUTRITIONIST", "ADMIN"]);
    const { jobId } = await context.params;
    const result = await rollbackImportJob(user.id, jobId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
