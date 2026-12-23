import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { handleRaioXAction } from "@/modules/raio-x/http";
import { getRaioX, updateRaioXGoals, type RaioXViewer } from "@/modules/raio-x/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

type Context = { params: Promise<{ studentId: string }> };

async function getViewer(): Promise<RaioXViewer> {
  const user = await requireAuth();
  return { role: "NUTRITIONIST", professionalId: getNutritionistScopeId(user), userId: user.id };
}

export async function GET(_req: Request, context: Context) {
  try {
    const viewer = await getViewer();
    const { studentId } = await context.params;
    return NextResponse.json(await getRaioX(viewer, studentId));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request, context: Context) {
  try {
    const viewer = await getViewer();
    const { studentId } = await context.params;
    return await handleRaioXAction(viewer, studentId, await req.json());
  } catch (error) {
    return handleApiError(error);
  }
}

const goalsSchema = z.object({
  proteinGrams: z.number().min(20).max(400).nullable(),
  maxWeeklyLossPct: z.number().min(0.1).max(3).nullable(),
});

export async function PUT(req: Request, context: Context) {
  try {
    const viewer = await getViewer();
    const { studentId } = await context.params;
    await updateRaioXGoals(viewer, studentId, goalsSchema.parse(await req.json()));
    return NextResponse.json({
      message: "Metas salvas.",
      raioX: await getRaioX(viewer, studentId),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
