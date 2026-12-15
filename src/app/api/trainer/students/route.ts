import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import { listTrainerStudents } from "@/modules/workouts/service";

export async function GET() {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const students = await listTrainerStudents(trainerId);
    return NextResponse.json({ students });
  } catch (error) {
    return handleApiError(error);
  }
}
