import { recordAuditLog } from "@/lib/audit";
import { hashPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";

export async function createTrainerByAdmin(params: {
  actorUserId: string;
  name: string;
  email: string;
  password: string;
  cref?: string | null;
  bio?: string | null;
  brandName?: string | null;
  ipAddress?: string | null;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = await db.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new HttpError(
      409,
      "EMAIL_ALREADY_EXISTS",
      "Já existe um usuário cadastrado com este e-mail.",
    );
  }

  const passwordHash = await hashPassword(params.password);

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: params.name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: "TRAINER",
        isActive: true,
      },
    });

    const trainerProfile = await tx.trainerProfile.create({
      data: {
        userId: user.id,
        cref: params.cref?.trim() || null,
        bio: params.bio?.trim() || null,
        brandName: params.brandName?.trim() || "ApexFit Personal",
      },
    });

    return { user, trainerProfile };
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: created.trainerProfile.id,
    action: "ADMIN_TRAINER_CREATED",
    entityType: "TrainerProfile",
    entityId: created.trainerProfile.id,
    metadata: {
      email: created.user.email,
      cref: created.trainerProfile.cref,
    },
    ipAddress: params.ipAddress ?? null,
  });

  return {
    id: created.trainerProfile.id,
    userId: created.user.id,
    name: created.user.name,
    email: created.user.email,
    cref: created.trainerProfile.cref,
    brandName: created.trainerProfile.brandName,
  };
}
