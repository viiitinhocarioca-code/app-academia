import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import {
  createTrainerStudentDirect,
  listTrainerStudentsFull,
} from "@/modules/trainer/service";

const createStudentSchema = z.object({
  name: z.string().min(2, "Informe o nome do aluno."),
  email: z.string().email("Informe um e-mail válido."),
  goal: z.string().max(200).optional(),
  heightCm: z.number().int().min(100).max(250).nullable().optional(),
  weightKg: z.number().min(25).max(350).nullable().optional(),
  notes: z.string().max(500).optional(),
  initialPassword: z.string().min(6).optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? undefined;
    const statusParam = searchParams.get("status");
    const status =
      statusParam === "ACTIVE" ||
      statusParam === "PAUSED" ||
      statusParam === "ARCHIVED"
        ? statusParam
        : "ALL";

    const students = await listTrainerStudentsFull({ trainerId, q, status });
    return NextResponse.json({ students });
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
    const parsed = createStudentSchema.parse(body);

    const created = await createTrainerStudentDirect({
      trainerId,
      actorUserId: user.id,
      ...parsed,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ student: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
