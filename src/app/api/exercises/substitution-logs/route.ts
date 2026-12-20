import { NextResponse } from "next/server";

import { handleApiError } from "@/lib/api-utils";
import {
  listSubstitutionLogsForTrainer,

} from "@/modules/biomechanics/substitution";

import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const logs = await listSubstitutionLogsForTrainer(trainerId);
    return NextResponse.json({ logs });
  } catch (error) {
    return handleApiError(error);
  }
}

