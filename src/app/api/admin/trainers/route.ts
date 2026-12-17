import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { createTrainerByAdmin, listTrainersForAdmin } from "@/modules/admin/service";
import { assertRole, HttpError, requireAuth } from "@/modules/tenant/guard";

const createTrainerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(100),
  cref: z.string().max(40).optional().nullable(),
  bio: z.string().max(500).optional().nullable(),
  brandName: z.string().max(120).optional().nullable(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const trainers = await listTrainersForAdmin();
    return NextResponse.json({ trainers });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const meta = await getRequestMeta();

    const rate = checkRateLimit(`admin:create-trainer:${user.id}`, 20, 60_000);
    if (!rate.allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Muitas solicitações. Aguarde um instante.");
    }

    const body = await request.json();
    const parsed = createTrainerSchema.parse(body);

    const trainer = await createTrainerByAdmin({
      actorUserId: user.id,
      ...parsed,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ trainer }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
