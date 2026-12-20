import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { commitImportJob } from "@/modules/imports/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ jobId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "NUTRITIONIST", "ADMIN"]);
    const { jobId } = await context.params;
    const job = await commitImportJob({
      actorUserId: user.id,
      trainerId: user.trainerId ?? null,
      jobId,
    });
    return NextResponse.json({ job });
  } catch (error) {
    return handleApiError(error);
  }
}
