import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { publishDueScheduledPlans } from "@/modules/periodization/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

export async function POST() {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const result = await publishDueScheduledPlans(
      user.role === "ADMIN" ? undefined : (user.trainerId ?? undefined),
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
