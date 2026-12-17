import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendStudentInviteEmail } from "@/lib/mailer";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import { createStudentInvite } from "@/modules/workouts/service";

const createInviteSchema = z.object({
  email: z.string().email("Informe um e-mail válido."),
  studentName: z.string().min(2, "Informe o nome completo do aluno."),
  goal: z.string().max(200).optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);

    const invites = await db.studentInvite.findMany({
      where: { trainerId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        studentName: true,
        goal: true,
        expiresAt: true,
        acceptedAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ invites });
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
    const parsed = createInviteSchema.parse(body);

    const invite = await createStudentInvite({
      trainerId,
      actorUserId: user.id,
      email: parsed.email,
      studentName: parsed.studentName,
      goal: parsed.goal,
      ipAddress: meta.ipAddress,
    });

    const emailDelivery = await sendStudentInviteEmail({
      to: parsed.email.trim().toLowerCase(),
      studentName: parsed.studentName.trim(),
      trainerName: user.name,
      token: invite.rawToken,
    });

    return NextResponse.json(
      {
        invite,
        emailDelivery: {
          delivered: emailDelivery.delivered,
          provider: emailDelivery.provider,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
