import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { handleProForcaAction } from "@/modules/forca/http";
import { getProForca } from "@/modules/forca/service";
import type { RaioXViewer } from "@/modules/raio-x/service";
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
    return NextResponse.json(await getProForca(viewer, studentId));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request, context: Context) {
  try {
    const viewer = await getViewer();
    const { studentId } = await context.params;
    return await handleProForcaAction(viewer, studentId, await req.json());
  } catch (error) {
    return handleApiError(error);
  }
}
