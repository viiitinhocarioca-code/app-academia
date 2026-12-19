import {
  Prisma,
  type BillingCycle,
  type CommercialProfileType,
  type GatewayProvider,
  type InvoiceStatus,
  type PaymentMethodType,
  type SubscriptionStatus,
} from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { createNotification } from "@/modules/notifications/service";
import { assertOrgMemberAccess } from "@/modules/organizations/service";
import { HttpError } from "@/modules/tenant/guard";
import { getUserCommercialUsage } from "./entitlements";
import { getPaymentGatewayAdapter } from "./gateway";
import {
  calculateCheckoutPricing,
  calculateProrationCents,
  calculateSaaSRevenueMetrics,
  canTransitionSubscriptionStatus,
} from "./state-machine";

// ─── Catálogo de Planos (100% administrável, sem preços fixos no código) ─────

export async function listPublicCommercialPlans(profileType?: CommercialProfileType) {
  const now = new Date();
  return db.commercialPlan.findMany({
    where: {
      isActive: true,
      ...(profileType ? { profileType } : {}),
      AND: [
        { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
        { OR: [{ validUntil: null }, { validUntil: { gte: now } }] },
      ],
    },
    orderBy: [{ sortOrder: "asc" }, { monthlyPriceCents: "asc" }],
  });
}

export async function listAllCommercialPlansAdmin() {
  return db.commercialPlan.findMany({
    orderBy: [{ profileType: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    include: { _count: { select: { subscriptions: true } } },
  });
}

export async function upsertCommercialPlanAdmin(
  actorUserId: string,
  input: {
    id?: string;
    slug: string;
    name: string;
    description?: string | null;
    profileType: CommercialProfileType;
    monthlyPriceCents: number;
    yearlyPriceCents: number;
    maxActiveStudents?: number | null;
    maxActivePatients?: number | null;
    maxProfessionals?: number | null;
    maxUnits?: number | null;
    maxProducts?: number | null;
    maxCampaigns?: number | null;
    trialDays?: number;
    discountPercent?: number;
    multiModuleDiscountPct?: number;
    features?: string[];
    modules?: string[];
    termsText?: string | null;
    isPopular?: boolean;
    isActive?: boolean;
    sortOrder?: number;
  },
) {
  const data = {
    slug: input.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-"),
    name: input.name.trim().slice(0, 120),
    description: input.description?.trim() || null,
    profileType: input.profileType,
    monthlyPriceCents: Math.max(0, Math.round(input.monthlyPriceCents)),
    yearlyPriceCents: Math.max(0, Math.round(input.yearlyPriceCents)),
    maxActiveStudents: input.maxActiveStudents ?? null,
    maxActivePatients: input.maxActivePatients ?? null,
    maxProfessionals: input.maxProfessionals ?? null,
    maxUnits: input.maxUnits ?? null,
    maxProducts: input.maxProducts ?? null,
    maxCampaigns: input.maxCampaigns ?? null,
    trialDays: Math.max(0, Math.min(90, Math.round(input.trialDays ?? 0))),
    discountPercent: Math.max(0, Math.min(100, Math.round(input.discountPercent ?? 0))),
    multiModuleDiscountPct: Math.max(
      0,
      Math.min(50, Math.round(input.multiModuleDiscountPct ?? 0)),
    ),
    featuresJson: (input.features ?? []) as Prisma.InputJsonValue,
    modulesJson: (input.modules ?? []) as Prisma.InputJsonValue,
    termsText: input.termsText?.trim() || null,
    isPopular: Boolean(input.isPopular),
    isActive: input.isActive ?? true,
    sortOrder: input.sortOrder ?? 0,
  };

  const saved = input.id
    ? await db.commercialPlan.update({ where: { id: input.id }, data })
    : await db.commercialPlan.create({ data });

  await recordAuditLog({
    actorUserId,
    action: input.id ? "ADMIN_PLAN_UPDATED" : "ADMIN_PLAN_CREATED",
    entityType: "CommercialPlan",
    entityId: saved.id,
    metadata: {
      slug: saved.slug,
      monthlyPriceCents: saved.monthlyPriceCents,
      yearlyPriceCents: saved.yearlyPriceCents,
    },
  });
  return saved;
}

// ─── Campanhas da Plataforma ────────────────────────────────────

export async function listPlatformCampaignsAdmin() {
  return db.platformCampaign.findMany({ orderBy: { createdAt: "desc" } });
}

export async function upsertPlatformCampaignAdmin(
  actorUserId: string,
  input: {
    id?: string;
    code: string;
    name: string;
    description?: string | null;
    targetProfileType?: CommercialProfileType | null;
    applicablePlanIds?: string[];
    discountPercent?: number | null;
    discountAmountCents?: number | null;
    extraTrialDays?: number;
    maxRedemptions?: number | null;
    acquisitionSlug?: string | null;
    startsAt: string;
    endsAt: string;
    isActive?: boolean;
  },
) {
  const startsAt = new Date(input.startsAt);
  const endsAt = /^\d{4}-\d{2}-\d{2}$/.test(input.endsAt)
    ? new Date(`${input.endsAt}T23:59:59.999-03:00`)
    : new Date(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    throw new HttpError(400, "INVALID_DATES", "Período da campanha inválido.");
  }

  const data = {
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    description: input.description?.trim() || null,
    targetProfileType: input.targetProfileType ?? null,
    applicablePlanIds: input.applicablePlanIds ?? [],
    discountPercent: input.discountPercent ?? null,
    discountAmountCents: input.discountAmountCents ?? null,
    extraTrialDays: Math.max(0, Math.min(60, input.extraTrialDays ?? 0)),
    maxRedemptions: input.maxRedemptions ?? null,
    acquisitionSlug: input.acquisitionSlug?.trim() || null,
    startsAt,
    endsAt,
    isActive: input.isActive ?? true,
  };

  const saved = input.id
    ? await db.platformCampaign.update({ where: { id: input.id }, data })
    : await db.platformCampaign.create({ data });

  await recordAuditLog({
    actorUserId,
    action: input.id ? "ADMIN_PLATFORM_CAMPAIGN_UPDATED" : "ADMIN_PLATFORM_CAMPAIGN_CREATED",
    entityType: "PlatformCampaign",
    entityId: saved.id,
    metadata: { code: saved.code },
  });
  return saved;
}

// ─── Checkout & Ciclo de Vida da Assinatura ──────────────────────

async function findValidCampaign(
  campaignCode: string | null | undefined,
  plan: { id: string; profileType: CommercialProfileType },
) {
  if (!campaignCode?.trim()) return null;
  const now = new Date();
  const camp = await db.platformCampaign.findUnique({
    where: { code: campaignCode.trim().toUpperCase() },
  });
  if (!camp || !camp.isActive || camp.startsAt > now || camp.endsAt < now) {
    throw new HttpError(400, "CAMPAIGN_INVALID", "Cupom ou campanha inválida/expirada.");
  }
  if (camp.maxRedemptions !== null && camp.redeemedCount >= camp.maxRedemptions) {
    throw new HttpError(400, "CAMPAIGN_EXHAUSTED", "Limite de usos deste cupom atingido.");
  }
  if (camp.targetProfileType && camp.targetProfileType !== plan.profileType) {
    throw new HttpError(400, "CAMPAIGN_NOT_ELIGIBLE", "Cupom não aplicável a este tipo de plano.");
  }
  if (camp.applicablePlanIds.length > 0 && !camp.applicablePlanIds.includes(plan.id)) {
    throw new HttpError(400, "CAMPAIGN_NOT_ELIGIBLE", "Cupom não aplicável a este plano.");
  }
  return camp;
}

type DbOrTx = Prisma.TransactionClient | typeof db;

async function getAvailableReferralCreditCents(
  userId: string,
  client: DbOrTx = db,
): Promise<number> {
  const rewards = await client.referralAttribution.findMany({
    where: {
      referrerUserId: userId,
      status: "REWARDED",
      rewardType: "PROMO_CREDIT_CENTS",
    },
    select: { rewardValue: true },
  });
  const used = await client.subscription.aggregate({
    where: {
      userId,
      // Não prende créditos em checkouts PENDING_PAYMENT cancelados/expirados sem fatura paga
      OR: [
        { status: { notIn: ["CANCELLED", "EXPIRED"] } },
        { invoices: { some: { status: "PAID" } } },
      ],
    },
    _sum: { referralCreditCentsUsed: true },
  });
  const earned = rewards.reduce((acc, r) => acc + r.rewardValue, 0);
  return Math.max(0, earned - (used._sum.referralCreditCentsUsed ?? 0));
}

function getServerPlanModules(plan: {
  modulesJson: Prisma.JsonValue;
  profileType: CommercialProfileType;
}): string[] {
  if (Array.isArray(plan.modulesJson)) {
    const unique = Array.from(
      new Set(
        plan.modulesJson
          .map((m) => String(m).trim().toUpperCase())
          .filter(Boolean),
      ),
    );
    if (unique.length > 0) return unique;
  }
  return [plan.profileType];
}

export async function startSubscriptionCheckout(params: {
  userId: string;
  planSlug: string;
  billingCycle: BillingCycle;
  paymentMethod: PaymentMethodType;
  contractedModules?: string[];
  campaignCode?: string | null;
  cpfCnpj?: string | null;
  organizationId?: string | null;
  previewOnly?: boolean;
}) {
  const [user, plan] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: params.userId } }),
    db.commercialPlan.findUnique({ where: { slug: params.planSlug } }),
  ]);

  if (!plan || !plan.isActive) {
    throw new HttpError(404, "PLAN_NOT_FOUND", "Plano comercial não encontrado ou inativo.");
  }

  // H-07: valida pertencimento e papel gerencial na organização antes de prosseguir
  if (params.organizationId) {
    await assertOrgMemberAccess(params.userId, params.organizationId, true);
  }

  const campaign = await findValidCampaign(params.campaignCode, plan);
  // H-02: módulos derivados exclusivamente do plano no servidor (nunca do cliente)
  const modules = getServerPlanModules(plan);

  if (params.previewOnly) {
    const [availableCredit, priorTrial] = await Promise.all([
      getAvailableReferralCreditCents(params.userId),
      db.subscription.count({
        where: {
          userId: params.userId,
          trialEndsAt: { not: null },
        },
      }),
    ]);
    const pricing = calculateCheckoutPricing({
      monthlyPriceCents: plan.monthlyPriceCents,
      yearlyPriceCents: plan.yearlyPriceCents,
      billingCycle: params.billingCycle,
      planDiscountPercent: plan.discountPercent,
      multiModuleDiscountPct: plan.multiModuleDiscountPct,
      contractedModulesCount: modules.length,
      campaignDiscountPercent: campaign?.discountPercent ?? null,
      campaignDiscountAmountCents: campaign?.discountAmountCents ?? null,
      referralCreditCents: availableCredit,
    });
    const totalTrialDays =
      priorTrial === 0 ? plan.trialDays + (campaign?.extraTrialDays ?? 0) : 0;

    return {
      preview: true,
      plan: {
        id: plan.id,
        slug: plan.slug,
        name: plan.name,
        profileType: plan.profileType,
        termsText: plan.termsText,
      },
      billingCycle: params.billingCycle,
      contractedModules: modules,
      trialDaysEligible: totalTrialDays,
      pricing,
    };
  }

  const now = new Date();
  const gateway = getPaymentGatewayAdapter();
  const periodDays = params.billingCycle === "YEARLY" ? 365 : 30;
  const dueDateObj = new Date(now.getTime() + 2 * 86400_000);

  // H-04, H-09, M-03, M-07: transação serializável garante elegibilidade de trial,
  // uso único de cupom/campanha e saldo de créditos de indicação antes do gateway
  const created = await db.$transaction(
    async (tx) => {
      const [availableCredit, priorTrial, activeOrTrialCount] = await Promise.all([
        getAvailableReferralCreditCents(user.id, tx),
        tx.subscription.count({
          where: {
            userId: user.id,
            trialEndsAt: { not: null },
          },
        }),
        tx.subscription.count({
          where: {
            userId: user.id,
            status: { in: ["TRIALING", "ACTIVE", "RENEWAL_UPCOMING"] },
          },
        }),
      ]);

      const pricing = calculateCheckoutPricing({
        monthlyPriceCents: plan.monthlyPriceCents,
        yearlyPriceCents: plan.yearlyPriceCents,
        billingCycle: params.billingCycle,
        planDiscountPercent: plan.discountPercent,
        multiModuleDiscountPct: plan.multiModuleDiscountPct,
        contractedModulesCount: modules.length,
        campaignDiscountPercent: campaign?.discountPercent ?? null,
        campaignDiscountAmountCents: campaign?.discountAmountCents ?? null,
        referralCreditCents: availableCredit,
      });

      const eligibleForTrial = priorTrial === 0 && activeOrTrialCount === 0;
      const totalTrialDays = eligibleForTrial
        ? plan.trialDays + (campaign?.extraTrialDays ?? 0)
        : 0;

      const trialEndsAt =
        totalTrialDays > 0
          ? new Date(now.getTime() + totalTrialDays * 86400_000)
          : null;
      const periodEnd = trialEndsAt ?? new Date(now.getTime() + periodDays * 86400_000);

      const initialStatus: SubscriptionStatus =
        totalTrialDays > 0
          ? "TRIALING"
          : pricing.finalAmountCents === 0
            ? "ACTIVE"
            : "PENDING_PAYMENT";

      if (campaign) {
        const alreadyUsedByUser = await tx.subscription.count({
          where: { userId: user.id, appliedCampaignCode: campaign.code },
        });
        if (alreadyUsedByUser > 0) {
          throw new HttpError(
            400,
            "CAMPAIGN_ALREADY_USED",
            "Este cupom já foi utilizado por sua conta.",
          );
        }
        const claimedCampaign = await tx.platformCampaign.updateMany({
          where: {
            id: campaign.id,
            isActive: true,
            OR: [
              { maxRedemptions: null },
              { redeemedCount: { lt: campaign.maxRedemptions ?? 0 } },
            ],
          },
          data: { redeemedCount: { increment: 1 } },
        });
        if (claimedCampaign.count !== 1) {
          throw new HttpError(400, "CAMPAIGN_EXHAUSTED", "Limite de usos deste cupom atingido.");
        }
      }

      const sub = await tx.subscription.create({
        data: {
          userId: user.id,
          organizationId: params.organizationId ?? null,
          planId: plan.id,
          status: initialStatus,
          billingCycle: params.billingCycle,
          paymentMethod: params.paymentMethod,
          gatewayProvider: gateway.provider,
          contractedModules: modules,
          priceCentsSnapshot: pricing.finalAmountCents,
          discountCentsSnapshot: pricing.totalDiscountCents,
          appliedCampaignCode: campaign?.code ?? null,
          referralCreditCentsUsed: pricing.referralCreditAppliedCents,
          trialEndsAt,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
        include: { plan: true },
      });

      const invoice =
        initialStatus === "PENDING_PAYMENT"
          ? await tx.subscriptionInvoice.create({
              data: {
                subscriptionId: sub.id,
                gatewayProvider: gateway.provider,
                amountCents: pricing.basePriceCents,
                discountCents: pricing.totalDiscountCents,
                netAmountCents: pricing.finalAmountCents,
                isRecurring: true,
                status: "PENDING",
                paymentMethod: params.paymentMethod,
                dueDate: dueDateObj,
                fiscalDocumentNote:
                  "Comprovante de solicitação/pagamento — documento fiscal (NF-e) requer integração fiscal dedicada.",
                description: `${plan.name} (${params.billingCycle})`,
              },
            })
          : null;

      await tx.commercialFunnelEvent.create({
        data: {
          userId: user.id,
          eventType: initialStatus === "TRIALING" ? "TRIAL_STARTED" : "SUBSCRIPTION_STARTED",
          sourceSlug: plan.slug,
          metadata: {
            status: initialStatus,
            finalAmountCents: pricing.finalAmountCents,
            gateway: gateway.provider,
          },
        },
      });

      return { sub, invoice, pricing, initialStatus };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  let finalSub = created.sub;
  let finalInvoice = created.invoice;

  // M-07: chamada externa ao gateway ocorre após persistência local, com compensação em falha
  if (created.initialStatus === "PENDING_PAYMENT" && created.invoice) {
    let createdGatewaySubscriptionId: string | null = null;
    try {
      const cus = await gateway.createCustomer({
        userId: user.id,
        name: user.name,
        email: user.email,
        cpfCnpj: params.cpfCnpj ?? null,
      });
      const subRes = await gateway.createSubscription({
        customerId: cus.customerId,
        billingCycle: params.billingCycle,
        paymentMethod: params.paymentMethod,
        amountCents: created.pricing.finalAmountCents,
        description: `ApexFit — ${plan.name} (${params.billingCycle})`,
        nextDueDate: dueDateObj.toISOString().slice(0, 10),
        externalReference: created.sub.id,
      });
      createdGatewaySubscriptionId = subRes.gatewaySubscriptionId;

      const updatedTuple = await db.$transaction(async (tx) => {
        const updatedSub = await tx.subscription.update({
          where: { id: created.sub.id },
          data: {
            gatewayCustomerId: cus.customerId,
            gatewaySubscriptionId: subRes.gatewaySubscriptionId,
          },
          include: { plan: true },
        });
        const updatedInv = await tx.subscriptionInvoice.update({
          where: { id: created.invoice!.id },
          data: {
            gatewayInvoiceId: subRes.gatewayInvoiceId,
            receiptUrl: subRes.receiptUrl,
            sandboxPayloadJson: (subRes.sandboxPayload ?? undefined) as
              | Prisma.InputJsonValue
              | undefined,
          },
        });
        return { updatedSub, updatedInv };
      });
      finalSub = updatedTuple.updatedSub;
      finalInvoice = updatedTuple.updatedInv;
    } catch (err) {
      if (createdGatewaySubscriptionId) {
        await gateway.cancelSubscription(createdGatewaySubscriptionId).catch(() => {});
      }
      await db.subscription
        .update({
          where: { id: created.sub.id },
          data: {
            status: "CANCELLED",
            cancelledAt: new Date(),
            cancellationReason: "Falha ao registrar cobrança no gateway de pagamento.",
          },
        })
        .catch(() => {});
      throw err;
    }
  }

  await recordAuditLog({
    actorUserId: user.id,
    action: "SUBSCRIPTION_CHECKOUT_CREATED",
    entityType: "Subscription",
    entityId: finalSub.id,
    metadata: {
      planSlug: plan.slug,
      status: created.initialStatus,
      finalAmountCents: created.pricing.finalAmountCents,
      isSandbox: gateway.isSandbox,
    },
  });

  return {
    subscription: finalSub,
    invoice: finalInvoice,
    pricing: created.pricing,
    isSandbox: gateway.isSandbox,
  };
}

// ─── Webhooks Idempotentes & Reconciliação ──────────────────────

export async function processPaymentWebhook(params: {
  provider: GatewayProvider;
  headerToken: string | null;
  payload: Record<string, unknown>;
}) {
  const gateway = getPaymentGatewayAdapter();
  if (!gateway.verifyWebhookAuth(params.headerToken)) {
    throw new HttpError(401, "INVALID_WEBHOOK_SIGNATURE", "Token de autenticidade do webhook inválido.");
  }

  const normalized = gateway.normalizeWebhookEvent(params.payload);

  // Idempotência estrita via unique externalEventId (inclui captura de P2002 em corrida)
  const existingEvent = await db.paymentWebhookEvent.findUnique({
    where: { externalEventId: normalized.externalEventId },
  });
  if (existingEvent) {
    return { ok: true, duplicate: true, eventId: existingEvent.id };
  }

  let webhookRow;
  try {
    webhookRow = await db.paymentWebhookEvent.create({
      data: {
        provider: params.provider,
        externalEventId: normalized.externalEventId,
        eventType: normalized.eventType,
        payloadJson: params.payload as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const raceEvent = await db.paymentWebhookEvent.findUnique({
        where: { externalEventId: normalized.externalEventId },
        select: { id: true },
      });
      return { ok: true, duplicate: true, eventId: raceEvent?.id ?? normalized.externalEventId };
    }
    throw err;
  }

  try {
    await db.$transaction(async (tx) => {
      const invoice = normalized.gatewayInvoiceId
        ? await tx.subscriptionInvoice.findUnique({
            where: { gatewayInvoiceId: normalized.gatewayInvoiceId },
            include: { subscription: true },
          })
        : null;

      const subscription =
        invoice?.subscription ??
        (normalized.gatewaySubscriptionId
          ? await tx.subscription.findUnique({
              where: { gatewaySubscriptionId: normalized.gatewaySubscriptionId },
            })
          : null);

      let isOutOfOrder = false;
      let invoiceTransitioned = false;
      let pendingUpgrade: {
        pendingUpgradePlanId?: string;
        pendingUpgradeBillingCycle?: BillingCycle;
        pendingUpgradeNewPriceCents?: number;
      } | null = null;

      if (invoice && normalized.invoiceStatus) {
        // Proteção contra eventos fora de ordem:
        // nunca rebaixa uma fatura PAID/REFUNDED para PENDING/OVERDUE/FAILED/CANCELLED
        const lockedStatuses = new Set<InvoiceStatus>(["PAID", "REFUNDED"]);
        isOutOfOrder =
          (lockedStatuses.has(invoice.status) &&
            (normalized.invoiceStatus === "PENDING" ||
              normalized.invoiceStatus === "OVERDUE" ||
              normalized.invoiceStatus === "FAILED" ||
              normalized.invoiceStatus === "CANCELLED")) ||
          (invoice.status === "REFUNDED" && normalized.invoiceStatus === "PAID");

        if (!isOutOfOrder && invoice.status !== normalized.invoiceStatus) {
          const updatedInv = await tx.subscriptionInvoice.updateMany({
            where: { id: invoice.id, status: invoice.status },
            data: {
              status: normalized.invoiceStatus,
              ...(normalized.paidAt && !invoice.paidAt ? { paidAt: normalized.paidAt } : {}),
              ...(normalized.refundedAt ? { refundedAt: normalized.refundedAt } : {}),
            },
          });
          invoiceTransitioned = updatedInv.count === 1;
        }

        if (
          invoiceTransitioned &&
          normalized.invoiceStatus === "PAID" &&
          invoice.sandboxPayloadJson &&
          typeof invoice.sandboxPayloadJson === "object" &&
          !Array.isArray(invoice.sandboxPayloadJson)
        ) {
          const sp = invoice.sandboxPayloadJson as Record<string, unknown>;
          if (typeof sp.pendingUpgradePlanId === "string") {
            pendingUpgrade = {
              pendingUpgradePlanId: sp.pendingUpgradePlanId,
              pendingUpgradeBillingCycle:
                sp.pendingUpgradeBillingCycle === "YEARLY" ? "YEARLY" : "MONTHLY",
              pendingUpgradeNewPriceCents:
                typeof sp.pendingUpgradeNewPriceCents === "number"
                  ? sp.pendingUpgradeNewPriceCents
                  : undefined,
            };
          }
        }
      }

      // H-05: só atualiza status da assinatura quando não for fora de ordem e
      // houver transição real da fatura (ou evento sem fatura vinculada)
      const shouldEvaluateSubTransition =
        Boolean(subscription && normalized.invoiceStatus) &&
        !isOutOfOrder &&
        (!invoice || invoiceTransitioned);

      if (shouldEvaluateSubTransition && subscription && normalized.invoiceStatus) {
        let nextSubStatus: SubscriptionStatus | null = null;
        if (normalized.invoiceStatus === "PAID") nextSubStatus = "ACTIVE";
        else if (normalized.invoiceStatus === "OVERDUE" || normalized.invoiceStatus === "FAILED") {
          nextSubStatus =
            subscription.status === "ACTIVE" || subscription.status === "RENEWAL_UPCOMING"
              ? "GRACE_PERIOD"
              : "PAST_DUE";
        } else if (normalized.invoiceStatus === "REFUNDED") {
          nextSubStatus = "SUSPENDED";
        }

        if (pendingUpgrade?.pendingUpgradePlanId && normalized.invoiceStatus === "PAID") {
          await tx.subscription.updateMany({
            where: { id: subscription.id, status: subscription.status },
            data: {
              planId: pendingUpgrade.pendingUpgradePlanId,
              billingCycle: pendingUpgrade.pendingUpgradeBillingCycle ?? subscription.billingCycle,
              ...(pendingUpgrade.pendingUpgradeNewPriceCents !== undefined
                ? { priceCentsSnapshot: pendingUpgrade.pendingUpgradeNewPriceCents }
                : {}),
              discountCentsSnapshot: 0,
              status: "ACTIVE",
              gracePeriodEndsAt: null,
              suspendedAt: null,
            },
          });
        } else if (
          nextSubStatus &&
          canTransitionSubscriptionStatus(subscription.status, nextSubStatus)
        ) {
          const now = new Date();
          const periodDays = subscription.billingCycle === "YEARLY" ? 365 : 30;
          const updatedSub = await tx.subscription.updateMany({
            where: { id: subscription.id, status: subscription.status },
            data: {
              status: nextSubStatus,
              ...(nextSubStatus === "ACTIVE"
                ? {
                    currentPeriodStart: now,
                    currentPeriodEnd: new Date(now.getTime() + periodDays * 86400_000),
                    gracePeriodEndsAt: null,
                    suspendedAt: null,
                  }
                : {}),
              ...(nextSubStatus === "GRACE_PERIOD"
                ? { gracePeriodEndsAt: new Date(now.getTime() + 5 * 86400_000) }
                : {}),
              ...(nextSubStatus === "SUSPENDED" ? { suspendedAt: now } : {}),
            },
          });

          if (updatedSub.count === 1) {
            if (nextSubStatus === "ACTIVE") {
              await createNotification({
                userId: subscription.userId,
                type: "SUBSCRIPTION_ACTIVATED",
                title: "Assinatura confirmada",
                body: "Seu pagamento foi confirmado e todos os recursos do plano estão liberados.",
                linkUrl: "/financeiro",
                dedupeKey: `sub-activated:${normalized.externalEventId}`,
              }).catch(() => {});
            } else if (nextSubStatus === "GRACE_PERIOD" || nextSubStatus === "PAST_DUE") {
              await createNotification({
                userId: subscription.userId,
                type: "SUBSCRIPTION_PAYMENT_FAILED",
                title: "Pendência na assinatura",
                body: "Não identificamos a renovação. Regularize em /financeiro para manter os recursos comerciais ativos.",
                linkUrl: "/financeiro",
                dedupeKey: `sub-overdue:${normalized.externalEventId}`,
              }).catch(() => {});
            }
          }
        }
      }

      await tx.paymentWebhookEvent.update({
        where: { id: webhookRow.id },
        data: { processed: true, processedAt: new Date() },
      });
    });

    // Dispara motor de recompensas de indicação após confirmação/estorno
    if (
      normalized.gatewayInvoiceId &&
      (normalized.invoiceStatus === "PAID" || normalized.invoiceStatus === "REFUNDED")
    ) {
      try {
        const { evaluateReferralRewardsOnInvoiceStatus } = await import(
          "@/modules/referrals/service"
        );
        await evaluateReferralRewardsOnInvoiceStatus({
          gatewayInvoiceId: normalized.gatewayInvoiceId,
          status: normalized.invoiceStatus,
        });
      } catch (refErr) {
        const msg = refErr instanceof Error ? refErr.message : "Erro ao avaliar indicação.";
        console.error("[billing/webhook] referral evaluation failed:", refErr);
        await db.paymentWebhookEvent
          .update({
            where: { id: webhookRow.id },
            data: { errorMessage: `referral_error: ${msg}` },
          })
          .catch(() => {});
      }
    }

    return { ok: true, duplicate: false, eventId: webhookRow.id };
  } catch (err) {
    await db.paymentWebhookEvent.update({
      where: { id: webhookRow.id },
      data: {
        errorMessage: err instanceof Error ? err.message : "Erro ao processar webhook.",
      },
    });
    throw err;
  }
}

// ─── Upgrade, Downgrade, Cancelamento & Reativação ───────────────

export async function changeSubscriptionPlan(params: {
  userId: string;
  subscriptionId: string;
  targetPlanSlug: string;
  billingCycle: BillingCycle;
  previewOnly?: boolean;
}) {
  const [sub, targetPlan, usage] = await Promise.all([
    db.subscription.findUnique({
      where: { id: params.subscriptionId },
      include: { plan: true },
    }),
    db.commercialPlan.findUnique({ where: { slug: params.targetPlanSlug } }),
    getUserCommercialUsage(params.userId),
  ]);

  if (!sub || sub.userId !== params.userId) {
    throw new HttpError(403, "FORBIDDEN_SUBSCRIPTION", "Assinatura não encontrada.");
  }
  if (!targetPlan || !targetPlan.isActive) {
    throw new HttpError(404, "PLAN_NOT_FOUND", "Novo plano não encontrado.");
  }
  // H-03: exige assinatura ativa e compatibilidade de modalidade para troca de plano
  if (sub.status !== "ACTIVE" && sub.status !== "RENEWAL_UPCOMING") {
    throw new HttpError(
      400,
      "SUBSCRIPTION_NOT_ELIGIBLE_FOR_CHANGE",
      "Apenas assinaturas ativas podem trocar de plano diretamente.",
    );
  }
  if (
    sub.plan.profileType !== targetPlan.profileType &&
    targetPlan.profileType !== "MULTI"
  ) {
    throw new HttpError(
      400,
      "INCOMPATIBLE_PLAN_TYPE",
      "Troca entre modalidades incompatíveis requer novo checkout.",
    );
  }

  const newPriceCents =
    params.billingCycle === "YEARLY"
      ? targetPlan.yearlyPriceCents
      : targetPlan.monthlyPriceCents;

  const warnings: string[] = [];
  if (
    targetPlan.maxActiveStudents !== null &&
    usage.trainer &&
    usage.trainer.activeStudents > targetPlan.maxActiveStudents
  ) {
    warnings.push(
      `Você possui ${usage.trainer.activeStudents} alunos ativos acima do limite do novo plano (${targetPlan.maxActiveStudents}). Seus dados não serão excluídos, mas novos vínculos ficarão bloqueados até regularização.`,
    );
  }
  if (
    targetPlan.maxActivePatients !== null &&
    usage.nutritionist &&
    usage.nutritionist.activePatients > targetPlan.maxActivePatients
  ) {
    warnings.push(
      `Você possui ${usage.nutritionist.activePatients} pacientes ativos acima do novo limite (${targetPlan.maxActivePatients}).`,
    );
  }

  const proration =
    sub.currentPeriodStart && sub.currentPeriodEnd
      ? calculateProrationCents({
          currentPriceCents: sub.priceCentsSnapshot,
          newPriceCents,
          periodStart: sub.currentPeriodStart,
          periodEnd: sub.currentPeriodEnd,
        })
      : { proratedDeltaCents: 0, remainingDays: 0, totalDays: 30 };

  if (params.previewOnly) {
    return {
      preview: true,
      currentPlan: sub.plan.name,
      targetPlan: targetPlan.name,
      newPriceCents,
      proration,
      warnings,
      requiresPayment: proration.proratedDeltaCents > 0,
    };
  }

  // H-03: upgrade com diferença positiva gera fatura e mantém plano atual até pagamento confirmado
  if (proration.proratedDeltaCents > 0) {
    const gateway = getPaymentGatewayAdapter();
    const user = await db.user.findUniqueOrThrow({ where: { id: params.userId } });
    const now = new Date();
    const dueDate = new Date(now.getTime() + 2 * 86400_000);
    const cusId =
      sub.gatewayCustomerId ??
      (
        await gateway.createCustomer({
          userId: user.id,
          name: user.name,
          email: user.email,
        })
      ).customerId;
    const gwRes = await gateway.createSubscription({
      customerId: cusId,
      billingCycle: params.billingCycle,
      paymentMethod: sub.paymentMethod,
      amountCents: proration.proratedDeltaCents,
      description: `Upgrade para ${targetPlan.name} (${params.billingCycle})`,
      nextDueDate: dueDate.toISOString().slice(0, 10),
      externalReference: `${sub.id}:upgrade:${targetPlan.slug}`,
    });

    const upgradeInvoice = await db.subscriptionInvoice.create({
      data: {
        subscriptionId: sub.id,
        gatewayProvider: gateway.provider,
        gatewayInvoiceId: gwRes.gatewayInvoiceId,
        amountCents: proration.proratedDeltaCents,
        discountCents: 0,
        netAmountCents: proration.proratedDeltaCents,
        isRecurring: false,
        status: "PENDING",
        paymentMethod: sub.paymentMethod,
        dueDate,
        receiptUrl: gwRes.receiptUrl,
        sandboxPayloadJson: {
          ...(gwRes.sandboxPayload ?? {}),
          pendingUpgradePlanId: targetPlan.id,
          pendingUpgradeBillingCycle: params.billingCycle,
          pendingUpgradeNewPriceCents: newPriceCents,
        } as Prisma.InputJsonValue,
        fiscalDocumentNote:
          "Comprovante de upgrade proporcional — documento fiscal (NF-e) requer integração fiscal dedicada.",
        description: `Upgrade para ${targetPlan.name} (${params.billingCycle})`,
      },
    });

    await recordAuditLog({
      actorUserId: params.userId,
      action: "SUBSCRIPTION_UPGRADE_INVOICE_CREATED",
      entityType: "Subscription",
      entityId: sub.id,
      metadata: {
        fromPlan: sub.plan.slug,
        toPlan: targetPlan.slug,
        proratedDeltaCents: proration.proratedDeltaCents,
        upgradeInvoiceId: upgradeInvoice.id,
      },
    });

    return {
      subscription: sub,
      upgradeInvoice,
      requiresPayment: true,
      proration,
      warnings,
    };
  }

  const updated = await db.subscription.update({
    where: { id: sub.id },
    data: {
      planId: targetPlan.id,
      billingCycle: params.billingCycle,
      priceCentsSnapshot: newPriceCents,
      discountCentsSnapshot: 0,
    },
    include: { plan: true },
  });

  await recordAuditLog({
    actorUserId: params.userId,
    action: "SUBSCRIPTION_PLAN_CHANGED",
    entityType: "Subscription",
    entityId: sub.id,
    metadata: { fromPlan: sub.plan.slug, toPlan: targetPlan.slug, warnings },
  });

  return {
    subscription: updated,
    upgradeInvoice: null,
    requiresPayment: false,
    proration,
    warnings,
  };
}

export async function cancelSubscription(params: {
  userId: string;
  subscriptionId: string;
  reason?: string | null;
}) {
  const sub = await db.subscription.findUnique({
    where: { id: params.subscriptionId },
  });
  if (!sub || sub.userId !== params.userId) {
    throw new HttpError(403, "FORBIDDEN_SUBSCRIPTION", "Assinatura não encontrada.");
  }

  // H-08: cancela recorrência também no gateway antes de confirmar cancelamento local
  if (sub.gatewaySubscriptionId) {
    const gateway = getPaymentGatewayAdapter();
    try {
      await gateway.cancelSubscription(sub.gatewaySubscriptionId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (!msg.includes("404")) {
        throw err;
      }
    }
  }

  const updated = await db.subscription.update({
    where: { id: sub.id },
    data: {
      cancelAtPeriodEnd: false,
      cancelledAt: new Date(),
      cancellationReason: params.reason?.trim().slice(0, 400) || null,
      status: "CANCELLED",
    },
  });

  await recordAuditLog({
    actorUserId: params.userId,
    action: "SUBSCRIPTION_CANCELLED",
    entityType: "Subscription",
    entityId: sub.id,
    metadata: { reason: params.reason ?? null },
  });

  return updated;
}

export async function reactivateSubscription(params: {
  userId: string;
  subscriptionId: string;
}) {
  const sub = await db.subscription.findUnique({
    where: { id: params.subscriptionId },
    include: { plan: true },
  });
  if (!sub || sub.userId !== params.userId) {
    throw new HttpError(403, "FORBIDDEN_SUBSCRIPTION", "Assinatura não encontrada.");
  }
  if (!canTransitionSubscriptionStatus(sub.status, "PENDING_PAYMENT")) {
    throw new HttpError(400, "INVALID_TRANSITION", "Não é possível reativar esta assinatura.");
  }

  // H-08: recria cobrança real no gateway ao reativar assinatura paga
  let gatewayCustomerId = sub.gatewayCustomerId;
  let gatewaySubscriptionId: string | null = null;
  let gatewayInvoiceId: string | null = null;
  let receiptUrl: string | null = null;
  let sandboxPayload: Record<string, unknown> | null = null;
  const now = new Date();
  const dueDate = new Date(now.getTime() + 2 * 86400_000);

  if (sub.priceCentsSnapshot > 0) {
    const gateway = getPaymentGatewayAdapter();
    const user = await db.user.findUniqueOrThrow({ where: { id: params.userId } });
    if (!gatewayCustomerId) {
      const cus = await gateway.createCustomer({
        userId: user.id,
        name: user.name,
        email: user.email,
      });
      gatewayCustomerId = cus.customerId;
    }
    const subRes = await gateway.createSubscription({
      customerId: gatewayCustomerId,
      billingCycle: sub.billingCycle,
      paymentMethod: sub.paymentMethod,
      amountCents: sub.priceCentsSnapshot,
      description: `Reativação — ${sub.plan.name} (${sub.billingCycle})`,
      nextDueDate: dueDate.toISOString().slice(0, 10),
      externalReference: `${sub.id}:reactivate`,
    });
    gatewaySubscriptionId = subRes.gatewaySubscriptionId;
    gatewayInvoiceId = subRes.gatewayInvoiceId;
    receiptUrl = subRes.receiptUrl;
    sandboxPayload = subRes.sandboxPayload;
  }

  const { updated, invoice } = await db.$transaction(async (tx) => {
    const updatedSub = await tx.subscription.update({
      where: { id: sub.id },
      data: {
        status: "PENDING_PAYMENT",
        cancelAtPeriodEnd: false,
        cancelledAt: null,
        suspendedAt: null,
        gatewayCustomerId,
        ...(gatewaySubscriptionId ? { gatewaySubscriptionId } : {}),
      },
    });
    const inv =
      sub.priceCentsSnapshot > 0
        ? await tx.subscriptionInvoice.create({
            data: {
              subscriptionId: sub.id,
              gatewayProvider: sub.gatewayProvider,
              gatewayInvoiceId,
              amountCents: sub.priceCentsSnapshot,
              discountCents: 0,
              netAmountCents: sub.priceCentsSnapshot,
              isRecurring: true,
              status: "PENDING",
              paymentMethod: sub.paymentMethod,
              dueDate,
              receiptUrl,
              sandboxPayloadJson: (sandboxPayload ?? undefined) as
                | Prisma.InputJsonValue
                | undefined,
              fiscalDocumentNote:
                "Comprovante de reativação — documento fiscal (NF-e) requer integração fiscal dedicada.",
              description: `Reativação — ${sub.plan.name} (${sub.billingCycle})`,
            },
          })
        : null;
    return { updated: updatedSub, invoice: inv };
  });

  await recordAuditLog({
    actorUserId: params.userId,
    action: "SUBSCRIPTION_REACTIVATION_REQUESTED",
    entityType: "Subscription",
    entityId: sub.id,
    metadata: { invoiceId: invoice?.id ?? null },
  });
  return { ...updated, invoice };
}

export async function getProfessionalBillingOverview(userId: string) {
  const [subscriptions, usage, availableCreditCents] = await Promise.all([
    db.subscription.findMany({
      where: { userId },
      include: {
        plan: true,
        invoices: { orderBy: { dueDate: "desc" }, take: 20 },
      },
      orderBy: { createdAt: "desc" },
    }),
    getUserCommercialUsage(userId),
    getAvailableReferralCreditCents(userId),
  ]);

  return {
    subscriptions,
    usage,
    availableReferralCreditCents: availableCreditCents,
    fiscalNotice:
      "Os registros exibidos são comprovantes de pagamento/cobrança. Notas fiscais (NF-e/NFS-e) exigem integração fiscal dedicada.",
  };
}

// ─── Dashboard Financeiro Administrativo (MRR, ARR, Churn) ──────

export async function getAdminFinanceDashboard() {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400_000);

  const [subs, invoices, plans] = await Promise.all([
    db.subscription.findMany({
      include: {
        plan: true,
        user: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.subscriptionInvoice.findMany({
      include: {
        subscription: {
          include: {
            plan: { select: { name: true, profileType: true } },
            user: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.commercialPlan.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  const activeSubs = subs.filter(
    (s) => s.status === "ACTIVE" || s.status === "RENEWAL_UPCOMING",
  );
  const cancelledInPeriod = subs.filter(
    (s) => s.status === "CANCELLED" && s.cancelledAt && s.cancelledAt >= thirtyDaysAgo,
  ).length;
  const trialsStarted = subs.filter((s) => s.trialEndsAt !== null).length;
  const trialsConverted = subs.filter(
    (s) => s.trialEndsAt !== null && s.status === "ACTIVE",
  ).length;

  const core = calculateSaaSRevenueMetrics({
    activeSubscriptions: activeSubs,
    cancelledInPeriod,
    activeAtStartOfPeriod: activeSubs.length + cancelledInPeriod,
    trialsStarted,
    trialsConverted,
  });

  const receivedCents = invoices
    .filter((i) => i.status === "PAID")
    .reduce((acc, i) => acc + i.netAmountCents, 0);
  const pendingCents = invoices
    .filter((i) => i.status === "PENDING")
    .reduce((acc, i) => acc + i.netAmountCents, 0);
  const overdueCents = invoices
    .filter((i) => i.status === "OVERDUE" || i.status === "FAILED")
    .reduce((acc, i) => acc + i.netAmountCents, 0);

  const revenueByModality: Record<string, number> = {};
  const revenueByPlan: Record<string, number> = {};
  for (const s of activeSubs) {
    const monthly =
      s.billingCycle === "YEARLY"
        ? Math.round(s.priceCentsSnapshot / 12)
        : s.priceCentsSnapshot;
    revenueByModality[s.plan.profileType] =
      (revenueByModality[s.plan.profileType] ?? 0) + monthly;
    revenueByPlan[s.plan.name] = (revenueByPlan[s.plan.name] ?? 0) + monthly;
  }

  return {
    metrics: {
      ...core,
      receivedCents,
      pendingCents,
      overdueCents,
      newSubscriptions30d: subs.filter((s) => s.createdAt >= thirtyDaysAgo).length,
      cancelled30d: cancelledInPeriod,
      overdueCount: subs.filter((s) => s.status === "PAST_DUE" || s.status === "GRACE_PERIOD").length,
      totalPlans: plans.length,
    },
    revenueByModality,
    revenueByPlan,
    subscriptions: subs.slice(0, 50),
    invoices: invoices.slice(0, 100),
  };
}
