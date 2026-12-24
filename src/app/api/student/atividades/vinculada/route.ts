import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getLinkedWatchData } from "@/modules/activities/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/** Dados do relógio vinculados a uma musculação (?workoutSessionId=) ou corrida (?runningSessionId=). */
export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const url = new URL(request.url);
    const activity = await getLinkedWatchData(getStudentScopeId(user), {
      workoutSessionId: url.searchParams.get("workoutSessionId") ?? undefined,
      runningSessionId: url.searchParams.get("runningSessionId") ?? undefined,
    });
    return NextResponse.json({ activity });
  } catch (error) {
    return handleApiError(error);
  }
}
