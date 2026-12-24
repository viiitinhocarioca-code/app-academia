import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { unlinkActivity } from "@/modules/activities/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/** Desfaz vínculo com musculação/corrida ou deduplicação errada. */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    return NextResponse.json({ activity: await unlinkActivity(getStudentScopeId(user), id) });
  } catch (error) {
    return handleApiError(error);
  }
}
