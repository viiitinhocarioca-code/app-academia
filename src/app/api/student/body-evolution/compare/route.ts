import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import {
  compareBodyAssessments,
  compareByNutritionPlan,
  compareByWorkoutProtocol,
} from "@/modules/body-evolution/service";
import { getStudentScopeId, HttpError, requireAuth } from "@/modules/tenant/guard";

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { searchParams } = new URL(req.url);

    const workoutPlanId = searchParams.get("workoutPlanId");
    if (workoutPlanId) {
      const data = await compareByWorkoutProtocol(studentId, workoutPlanId);
      return NextResponse.json(data);
    }

    const mealPlanId = searchParams.get("mealPlanId");
    if (mealPlanId) {
      const data = await compareByNutritionPlan(studentId, mealPlanId);
      return NextResponse.json(data);
    }

    const baselineId = searchParams.get("baselineId");
    const currentId = searchParams.get("currentId");
    if (!baselineId || !currentId) {
      throw new HttpError(
        400,
        "MISSING_COMPARE_PARAMS",
        "Informe baselineId e currentId, workoutPlanId ou mealPlanId.",
      );
    }

    const comparison = await compareBodyAssessments(studentId, baselineId, currentId);
    return NextResponse.json({ comparison });
  } catch (error) {
    return handleApiError(error);
  }
}
