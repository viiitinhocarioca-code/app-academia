import crypto from "node:crypto";
import { Prisma, type InvoiceStatus, type ReferralRewardType } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { createNotification } from "@/modules/notifications/service";
import { HttpError } from "@/modules/tenant/guard";

export async function ensureReferralConfig() {
  const existing = await db.referralProgramConfig.findFirst();
  if (existing) return existing;
  return db.referralProgramConfig.create({
    data: {
      isActive: true,
      rewardType: "PROMO_CREDIT_CENTS",
      rewardValue: 3000,
      eligibilityDays: 7,
      maxRewardsPerReferrer: 50,
      description: "Crédito promocional em assinatura após confirmação do primeiro pagamento.",
    },
  });
}

export async function updateReferralConfigAdmin(
  actorUserId: string,
  input: {
    isActive?: boolean;
    rewardType?: ReferralRewardType;
    rewardValue?: number;
    eligibilityDays?: number;
    maxRewardsPerReferrer?: number;
    description?: string | null;
  },
) {
  const current = await ensureReferralConfig();
  const updated = await db.referralProgramConfig.update({
    where: { id: current.id },
    data: {
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.rewardType ? { rewardType: input.rewardType } : {}),
      ...(input.rewardValue !== undefined ? { rewardValue: Math.max(0, Math.round(input.rewardValue)) } : {}),
      ...(input.eligibilityDays !== undefined
        ? { eligibilityDays: Math.max(0, Math.min(90, Math.round(input.eligibilityDays))) }
        : {}),
      ...(input.maxRewardsPerReferrer !== undefined
        ? { maxRewardsPerReferrer: Math.max(1, Math.min(1000, Math.round(input.maxRewardsPerReferrer))) }
        : {}),
      ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
    },
  });
  await recordAuditLog({
    actorUserId,
    action: "ADMIN_REFERRAL_CONFIG_UPDATED",
    entityType: "ReferralProgramConfig",
    entityId: updated.id,
  });
  return updated;
}

export async function getOrCreateReferralDashboard(userId: string) {
  const [config, existingCode, attributions] = await Promise.all([
    ensureReferralConfig(),
    db.referralCode.findFirst({ where: { userId } }),
    db.referralAttribution.findMany({
      where: { referrerUserId: userId },
      include: { referred: { select: { name: true, createdAt: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const codeRow =
    existingCode ??
    (await db.referralCode.create({
      data: {
        userId,
        code: `IND-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      },
    }));

  const rewardedTotalValue = attributions
    .filter((a) => a.status === "REWARDED")
    .reduce((acc, a) => acc + a.rewardValue, 0);

  return {
    config,
    referralCode: codeRow.code,
    shareUrl: `/cadastro-profissional?ref=${codeRow.code}`,
    summary: {
      totalReferred: attributions.length,
      rewardedCount: attributions.filter((a) => a.status === "REWARDED").length,
      pendingCount: attributions.filter(
        (a) => a.status === "PENDING_SIGNUP" || a.status === "AWAITING_FIRST_PAYMENT" || a.status === "ELIGIBILITY_PERIOD",
      ).length,
      rewardedTotalValue,
    },
    history: attributions.map((a) => ({
      id: a.id,
      referredName: a.referred.name,
      status: a.status,
      rewardType: a.rewardType,
      rewardValue: a.rewardValue,
      justification: a.justification,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}

/**
 * Atribui indicação com proteção estrita contra autoindicação e duplicidade.
 */
export async function attributeReferralOnSignup(params: {
  referralCode: string;
  referredUserId: string;
}) {
  const code = params.referralCode.trim().toUpperCase();
  const refRow = await db.referralCode.findUnique({
    where: { code },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!refRow) {
    throw new HttpError(404, "REFERRAL_CODE_INVALID", "Código de indicação inválido.");
  }

  const referred = await db.user.findUnique({
    where: { id: params.referredUserId },
    select: { id: true, email: true },
  });
  if (!referred) {
    throw new HttpError(404, "USER_NOT_FOUND", "Usuário indicado não encontrado.");
  }

  // Bloqueia autoindicação
  if (
    refRow.userId === referred.id ||
    refRow.user.email.toLowerCase() === referred.email.toLowerCase()
  ) {
    throw new HttpError(400, "SELF_REFERRAL_BLOCKED", "Autoindicação não é permitida.");
  }

  // M-04: bloqueia atribuição tardia após já existir fatura paga
  const paidInvoiceCount = await db.subscriptionInvoice.count({
    where: {
      subscription: { userId: referred.id },
      status: "PAID",
    },
  });
  if (paidInvoiceCount > 0) {
    throw new HttpError(
      400,
      "REFERRAL_AFTER_PAYMENT_FORBIDDEN",
      "Código de indicação não pode ser aplicado após a primeira assinatura paga.",
    );
  }

  const existing = await db.referralAttribution.findUnique({
    where: { referredUserId: referred.id },
  });
  if (existing) {
    return existing;
  }

  return db.referralAttribution.create({
    data: {
      referralCodeId: refRow.id,
      referrerUserId: refRow.userId,
      referredUserId: referred.id,
      status: "AWAITING_FIRST_PAYMENT",
      justification: "Cadastro concluído via link de indicação.",
    },
  });
}

/**
 * Libera ou estorna recompensas de indicação a partir de confirmação real de fatura.
 */
export async function evaluateReferralRewardsOnInvoiceStatus(params: {
  gatewayInvoiceId: string;
  status: InvoiceStatus;
}) {
  const invoice = await db.subscriptionInvoice.findUnique({
    where: { gatewayInvoiceId: params.gatewayInvoiceId },
    include: { subscription: { select: { userId: true } } },
  });
  if (!invoice) return;

  const attribution = await db.referralAttribution.findUnique({
    where: { referredUserId: invoice.subscription.userId },
  });
  if (!attribution) return;

  if (params.status === "REFUNDED" && attribution.status === "REWARDED") {
    // M-04: só estorna a recompensa se o estorno for da fatura que originou o prêmio
    if (attribution.triggerInvoiceId !== invoice.id) return;
    await db.referralAttribution.updateMany({
      where: {
        id: attribution.id,
        status: "REWARDED",
        triggerInvoiceId: invoice.id,
      },
      data: {
        status: "REVERSED",
        reversedAt: new Date(),
        justification: `Recompensa estornada devido ao estorno da fatura ${invoice.id}.`,
      },
    });
    return;
  }

  if (params.status === "PAID" && attribution.status === "AWAITING_FIRST_PAYMENT") {
    if (invoice.netAmountCents <= 0) return;
    const config = await ensureReferralConfig();
    if (!config.isActive) return;

    const claimed = await db.$transaction(
      async (tx) => {
        const alreadyRewarded = await tx.referralAttribution.count({
          where: { referrerUserId: attribution.referrerUserId, status: "REWARDED" },
        });
        if (alreadyRewarded >= config.maxRewardsPerReferrer) {
          return { count: 0 };
        }
        return tx.referralAttribution.updateMany({
          where: { id: attribution.id, status: "AWAITING_FIRST_PAYMENT" },
          data: {
            status: "REWARDED",
            rewardType: config.rewardType,
            rewardValue: config.rewardValue,
            rewardGrantedAt: new Date(),
            triggerInvoiceId: invoice.id,
            justification: `Primeira assinatura confirmada (fatura ${invoice.id}).`,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    if (claimed.count === 1) {
      await createNotification({
        userId: attribution.referrerUserId,
        type: "REFERRAL_REWARD_EARNED",
        title: "Você ganhou uma recompensa de indicação!",
        body: "Um profissional indicado teve a primeira assinatura confirmada.",
        linkUrl: "/indicacoes",
        dedupeKey: `ref-reward:${attribution.id}`,
      }).catch(() => {});
    }
  }
}

// ─── Funil Comercial & Onboarding ──────────────────────────────

export async function recordFunnelEvent(params: {
  userId?: string | null;
  sessionKey?: string | null;
  eventType: string;
  sourceSlug?: string | null;
  metadata?: Record<string, unknown>;
}) {
  return db.commercialFunnelEvent.create({
    data: {
      userId: params.userId ?? null,
      sessionKey: params.sessionKey ?? null,
      eventType: params.eventType.trim().slice(0, 60).toUpperCase(),
      sourceSlug: params.sourceSlug?.trim().slice(0, 80) || null,
      metadata: (params.metadata ?? {}) as Record<string, string | number | boolean>,
    },
  });
}

export async function getAdminFunnelMetrics() {
  const grouped = await db.commercialFunnelEvent.groupBy({
    by: ["eventType"],
    _count: { id: true },
  });
  const counts: Record<string, number> = {};
  for (const row of grouped) counts[row.eventType] = row._count.id;
  return { counts };
}

export const DEFAULT_ONBOARDING_STEPS: Record<string, Array<{ key: string; label: string; href: string }>> = {
  TRAINER: [
    { key: "profile", label: "Complete seu perfil público no Marketplace", href: "/personal/leads" },
    { key: "first_student", label: "Convide ou cadastre seu primeiro aluno", href: "/personal/alunos" },
    { key: "first_plan", label: "Crie sua primeira ficha de treino", href: "/personal/fichas/nova" },
  ],
  NUTRITIONIST: [
    { key: "profile", label: "Complete seu perfil profissional", href: "/nutri/leads" },
    { key: "first_patient", label: "Cadastre ou convide seu primeiro paciente", href: "/nutri/pacientes" },
    { key: "first_meal_plan", label: "Monte seu primeiro plano alimentar", href: "/nutri/planos/novo" },
  ],
  MERCHANT: [
    { key: "store_profile", label: "Complete o perfil comercial da loja", href: "/lojista/perfil" },
    { key: "first_product", label: "Cadastre seu primeiro produto real", href: "/lojista/produtos" },
    { key: "first_coupon", label: "Crie seu primeiro cupom ou oferta", href: "/lojista/cupons" },
  ],
  ORGANIZATION: [
    { key: "create_unit", label: "Configure sua primeira unidade", href: "/academia" },
    { key: "branding", label: "Personalize logotipo e cores (White Label)", href: "/academia" },
    { key: "invite_team", label: "Adicione profissionais à equipe", href: "/academia" },
  ],
};

export async function getOnboardingProgress(userId: string, roleKey: string) {
  const safeKey = DEFAULT_ONBOARDING_STEPS[roleKey] ? roleKey : "TRAINER";
  const rows = await db.onboardingProgress.findMany({
    where: { userId, roleKey: safeKey },
  });
  const doneSet = new Set(rows.filter((r) => r.completed).map((r) => r.stepKey));
  const steps = DEFAULT_ONBOARDING_STEPS[safeKey].map((s) => ({
    ...s,
    completed: doneSet.has(s.key),
  }));
  const completedCount = steps.filter((s) => s.completed).length;
  return {
    roleKey: safeKey,
    completedCount,
    totalCount: steps.length,
    percent: steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0,
    steps,
  };
}

export async function completeOnboardingStep(
  userId: string,
  roleKey: string,
  stepKey: string,
  completed: boolean,
) {
  return db.onboardingProgress.upsert({
    where: { userId_roleKey_stepKey: { userId, roleKey, stepKey } },
    update: { completed, completedAt: completed ? new Date() : null },
    create: {
      userId,
      roleKey,
      stepKey,
      completed,
      completedAt: completed ? new Date() : null,
    },
  });
}
