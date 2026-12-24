import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { deleteActivity, getActivity, updateActivity } from "@/modules/activities/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    return NextResponse.json({ activity: await getActivity(getStudentScopeId(user), id) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    return NextResponse.json({ activity: await updateActivity(getStudentScopeId(user), id, await request.json()) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    return NextResponse.json(await deleteActivity(getStudentScopeId(user), id));
  } catch (error) {
    return handleApiError(error);
  }
}
