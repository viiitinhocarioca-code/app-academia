import crypto from "node:crypto";
import { Prisma, type BenefitType } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { buildPassportCodeSvgData } from "@/lib/qr-svg";
import { HttpError } from "@/modules/tenant/guard";

export async function listClubBenefits(params: {
  city?: string;
  neighborhood?: string;
  category?: string;
  benefitType?: BenefitType;
}) {
  const now = new Date();
  const where: Prisma.ClubBenefitWhereInput = {
    isActive: true,
    startsAt: { lte: now },
    endsAt: { gte: now },
    ...(params.city ? { city: { contains: params.city.trim(), mode: "insensitive" } } : {}),
    ...(params.neighborhood
      ? { neighborhood: { contains: params.neighborhood.trim(), mode: "insensitive" } }
      : {}),
    ...(params.category
      ? { category: { contains: params.category.trim(), mode: "insensitive" } }
      : {}),
    ...(params.benefitType ? { benefitType: params.benefitType } : {}),
  };

  return db.clubBenefit.findMany({
    where,
    orderBy: { endsAt: "asc" },
    take: 60,
  });
}

export async function createClubBenefit(
  actorUserId: string,
  input: {
    title: string;
    description: string;
    benefitType: BenefitType;
    partnerName: string;
    merchantId?: string | null;
    organizationId?: string | null;
    couponCode?: string | null;
    discountLabel: string;
    rules?: string | null;
    category?: string | null;
    city?: string | null;
    neighborhood?: string | null;
    externalUrl?: string | null;
    startsAt: string;
    endsAt: string;
    maxRedemptions?: number | null;
  },
) {
  if (input.externalUrl) {
    try {
      const u = new URL(input.externalUrl);
      if (u.protocol !== "https:") throw new Error("invalid");
    } catch {
      throw new HttpError(400, "INVALID_URL", "Use uma URL HTTPS válida para o benefício.");
    }
  }
  const startsAt = new Date(input.startsAt);
  const endsAt = /^\d{4}-\d{2}-\d{2}$/.test(input.endsAt)
    ? new Date(`${input.endsAt}T23:59:59.999-03:00`)
    : new Date(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    throw new HttpError(400, "INVALID_DATES", "Período de validade inválido.");
  }

  return db.clubBenefit.create({
    data: {
      title: input.title.trim().slice(0, 140),
      description: input.description.trim().slice(0, 1000),
      benefitType: input.benefitType,
      partnerName: input.partnerName.trim().slice(0, 120),
      merchantId: input.merchantId ?? null,
      organizationId: input.organizationId ?? null,
      createdByUserId: actorUserId,
      couponCode: input.couponCode?.trim().toUpperCase() || null,
      discountLabel: input.discountLabel.trim().slice(0, 60),
      rules: input.rules?.trim() || null,
      category: input.category?.trim() || null,
      city: input.city?.trim() || null,
      neighborhood: input.neighborhood?.trim() || null,
      externalUrl: input.externalUrl?.trim() || null,
      startsAt,
      endsAt,
      maxRedemptions: input.maxRedemptions ?? null,
      isActive: true,
    },
  });
}

/**
 * Passaporte Digital do Clube de Benefícios.
 * GARANTIA LGPD: NÃO inclui peso, gordura, lesões, anamnese, dieta ou qualquer dado de saúde.
 */
export async function getStudentClubPassport(userId: string) {
  const [user, redemptions] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, name: true, createdAt: true },
    }),
    db.benefitRedemption.findMany({
      where: { userId },
      include: {
        benefit: {
          select: { title: true, partnerName: true, discountLabel: true, benefitType: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  const memberCode = `APX-${sha256(user.id).slice(0, 8).toUpperCase()}`;
  const qrPaths = buildPassportCodeSvgData(memberCode, 21);

  return {
    member: {
      name: user.name,
      memberCode,
      memberSince: user.createdAt.toISOString().slice(0, 10),
      qrSvgPaths: qrPaths,
      qrSize: 21,
    },
    redemptions: redemptions.map((r) => ({
      id: r.id,
      tokenCode: r.tokenCode,
      benefitTitle: r.benefit.title,
      partnerName: r.benefit.partnerName,
      discountLabel: r.benefit.discountLabel,
      expiresAt: r.expiresAt.toISOString(),
      redeemedAt: r.redeemedAt?.toISOString() ?? null,
      status: r.redeemedAt
        ? "REDEEMED"
        : r.expiresAt.getTime() < Date.now()
          ? "EXPIRED"
          : "READY",
      qrSvgPaths: buildPassportCodeSvgData(r.tokenCode, 21),
    })),
    privacyNotice: "Este passaporte contém apenas identificação do clube — zero dados clínicos ou de treino.",
  };
}

export async function generateBenefitRedemptionToken(userId: string, benefitId: string) {
  const now = new Date();
  const benefit = await db.clubBenefit.findUnique({ where: { id: benefitId } });
  if (!benefit || !benefit.isActive || benefit.startsAt > now || benefit.endsAt < now) {
    throw new HttpError(404, "BENEFIT_UNAVAILABLE", "Benefício não encontrado ou fora da validade.");
  }
  if (benefit.maxRedemptions !== null) {
    const redeemedCount = await db.benefitRedemption.count({
      where: { benefitId, redeemedAt: { not: null } },
    });
    if (redeemedCount >= benefit.maxRedemptions) {
      throw new HttpError(400, "BENEFIT_EXHAUSTED", "Limite de resgates deste benefício foi atingido.");
    }
  }

  // L-05: reaproveita token ativo e ainda não utilizado para evitar spam no banco
  const existingActive = await db.benefitRedemption.findFirst({
    where: {
      benefitId,
      userId,
      redeemedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { expiresAt: "desc" },
  });
  if (existingActive) {
    return {
      id: existingActive.id,
      tokenCode: existingActive.tokenCode,
      expiresAt: existingActive.expiresAt.toISOString(),
      qrSvgPaths: buildPassportCodeSvgData(existingActive.tokenCode, 21),
      qrSize: 21,
    };
  }

  // M-05: entropia aumentada para 64 bits (16 hex chars)
  const rawCode = `BEN-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;
  const expiresAt = new Date(Math.min(benefit.endsAt.getTime(), now.getTime() + 24 * 3600_000));

  const created = await db.benefitRedemption.create({
    data: {
      benefitId,
      userId,
      tokenCode: rawCode,
      tokenHash: sha256(rawCode),
      expiresAt,
    },
  });

  return {
    id: created.id,
    tokenCode: created.tokenCode,
    expiresAt: created.expiresAt.toISOString(),
    qrSvgPaths: buildPassportCodeSvgData(created.tokenCode, 21),
    qrSize: 21,
  };
}

/**
 * Validação atômica de uso único pelo parceiro autorizado.
 * Zero acesso a dados clínicos ou histórico de treino do usuário.
 */
export async function validateBenefitRedemptionByPartner(params: {
  actorUserId: string;
  actorRole: string;
  merchantId: string | null;
  tokenCode: string;
  validationNote?: string | null;
}) {
  const code = params.tokenCode.trim().toUpperCase();
  const codeHash = sha256(code);
  const now = new Date();

  // M-05, L-04: consulta por tokenHash + transação serializável verificando validade e maxRedemptions
  const result = await db.$transaction(
    async (tx) => {
      const redemption = await tx.benefitRedemption.findFirst({
        where: { tokenHash: codeHash },
        include: {
          benefit: {
            select: {
              id: true,
              title: true,
              partnerName: true,
              discountLabel: true,
              merchantId: true,
              createdByUserId: true,
              isActive: true,
              endsAt: true,
              maxRedemptions: true,
            },
          },
          user: { select: { name: true } },
        },
      });

      if (!redemption) {
        throw new HttpError(404, "TOKEN_NOT_FOUND", "Código de benefício inválido.");
      }

      const isAllowedPartner =
        params.actorRole === "ADMIN" ||
        (params.merchantId && redemption.benefit.merchantId === params.merchantId) ||
        redemption.benefit.createdByUserId === params.actorUserId;
      if (!isAllowedPartner) {
        throw new HttpError(403, "FORBIDDEN_PARTNER", "Você não tem autorização para validar este benefício.");
      }

      if (redemption.redeemedAt) {
        throw new HttpError(409, "TOKEN_ALREADY_USED", "Este código de benefício já foi utilizado anteriormente.");
      }
      if (
        redemption.expiresAt.getTime() < now.getTime() ||
        redemption.benefit.endsAt.getTime() < now.getTime() ||
        !redemption.benefit.isActive
      ) {
        throw new HttpError(410, "TOKEN_EXPIRED", "Este código de benefício expirou.");
      }

      if (redemption.benefit.maxRedemptions !== null) {
        const redeemedCount = await tx.benefitRedemption.count({
          where: { benefitId: redemption.benefit.id, redeemedAt: { not: null } },
        });
        if (redeemedCount >= redemption.benefit.maxRedemptions) {
          throw new HttpError(400, "BENEFIT_EXHAUSTED", "Limite de resgates deste benefício foi atingido.");
        }
      }

      // Reivindicação atômica contra uso duplo simultâneo e expiração
      const updated = await tx.benefitRedemption.updateMany({
        where: { id: redemption.id, redeemedAt: null, expiresAt: { gt: now } },
        data: {
          redeemedAt: now,
          validatedById: params.actorUserId,
          validationNote: params.validationNote?.trim().slice(0, 200) || null,
        },
      });
      if (updated.count !== 1) {
        throw new HttpError(409, "TOKEN_ALREADY_USED", "Este código já foi validado ou expirou.");
      }

      return redemption;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  // L-04: não grava o tokenCode em texto puro no AuditLog
  await recordAuditLog({
    actorUserId: params.actorUserId,
    action: "BENEFIT_REDEEMED",
    entityType: "BenefitRedemption",
    entityId: result.id,
    metadata: { benefitId: result.benefit.id, redemptionId: result.id },
  });

  return {
    validated: true,
    benefitTitle: result.benefit.title,
    partnerName: result.benefit.partnerName,
    discountLabel: result.benefit.discountLabel,
    participantFirstName: result.user.name.split(" ")[0] ?? "Participante",
  };
}
