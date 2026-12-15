import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import { applyTemplateToStudent } from "@/modules/trainer/service";

const applySchema = z.object({
  studentId: z.string().min(1),
  planName: z.string().min(2).optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const { templateId } = await context.params;
    const body = await request.json();
    const parsed = applySchema.parse(body);

    const plan = await applyTemplateToStudent({
      trainerId,
      actorUserId: user.id,
      templateId,
      studentId: parsed.studentId,
      planName: parsed.planName,
      status: parsed.status,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
