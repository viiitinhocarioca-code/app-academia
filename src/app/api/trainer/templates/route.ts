import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import {
  createTrainerTemplate,
  listTrainerTemplates,
} from "@/modules/trainer/service";

const createTemplateSchema = z.object({
  name: z.string().min(2),
  description: z.string().nullable().optional(),
  goal: z.string().nullable().optional(),
  level: z.string().nullable().optional(),
  days: z
    .array(
      z.object({
        label: z.string().min(1),
        name: z.string().min(1),
        dayOfWeek: z.string().nullable().optional(),
        notes: z.string().nullable().optional(),
        exercises: z.array(
          z.object({
            exerciseId: z.string().min(1),
            sets: z.number().int().min(1).max(20),
            repsRange: z.string().min(1),
            targetLoadKg: z.number().nonnegative().nullable().optional(),
            restSeconds: z.number().int().min(10).max(600).optional(),
            rpeTarget: z.number().min(1).max(10).nullable().optional(),
            notes: z.string().nullable().optional(),
          }),
        ),
      }),
    )
    .min(1),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const templates = await listTrainerTemplates(trainerId);
    return NextResponse.json({ templates });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const body = await request.json();
    const parsed = createTemplateSchema.parse(body);

    const template = await createTrainerTemplate({
      trainerId,
      actorUserId: user.id,
      ...parsed,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
