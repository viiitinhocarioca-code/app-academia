import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import {
  cancelSubscription,
  changeSubscriptionPlan,
  getAdminFinanceDashboard,
  processPaymentWebhook,
  reactivateSubscription,
  startSubscriptionCheckout,
  upsertCommercialPlanAdmin,
  upsertPlatformCampaignAdmin,
} from "../src/modules/billing/service";
import {
  calculateCheckoutPricing,
  calculateSaaSRevenueMetrics,
  canTransitionSubscriptionStatus,
} from "../src/modules/billing/state-machine";
import { assertCanAddActiveStudent } from "../src/modules/billing/entitlements";
import {
  attributeReferralOnSignup,
  getOrCreateReferralDashboard,
} from "../src/modules/referrals/service";
import { HttpError } from "../src/modules/tenant/guard";

const tag = crypto.randomBytes(4).toString("hex");
const createdUserIds: string[] = [];
const createdPlanIds: string[] = [];
const createdCampaignIds: string[] = [];

after(async () => {
  if (createdUserIds.length > 0) {
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  if (createdCampaignIds.length > 0) {
    await db.platformCampaign.deleteMany({ where: { id: { in: createdCampaignIds } } });
  }
  if (createdPlanIds.length > 0) {
    await db.commercialPlan.deleteMany({ where: { id: { in: createdPlanIds } } });
  }
  await db.$disconnect();
});

describe("Fase 4 — Billing, Asaas Webhook Idempotente, Limites, Indicações & MRR", () => {
  it("calcula precificação determinística, descontos multi-módulo, MRR/ARR e transições válidas", () => {
    const pricing = calculateCheckoutPricing({
      monthlyPriceCents: 10000,
      yearlyPriceCents: 120000,
      billingCycle: "MONTHLY",
      planDiscountPercent: 10,
      multiModuleDiscountPct: 20,
      contractedModulesCount: 2,
      campaignDiscountPercent: 10,
      referralCreditCents: 500,
    });
    // 10000 -> -10% = 9000 -> -20% = 7200 -> -10% = 6480 -> -500 = 5980
    assert.equal(pricing.finalAmountCents, 5980);

    const rev = calculateSaaSRevenueMetrics({
      activeSubscriptions: [
        { priceCentsSnapshot: 10000, billingCycle: "MONTHLY" },
        { priceCentsSnapshot: 120000, billingCycle: "YEARLY" },
      ],
      cancelledInPeriod: 1,
      activeAtStartOfPeriod: 10,
      trialsStarted: 4,
      trialsConverted: 2,
    });
    assert.equal(rev.mrrCents, 20000);
    assert.equal(rev.arrCents, 240000);
    assert.equal(rev.churnRatePct, 10);
    assert.equal(rev.trialConversionRatePct, 50);

    assert.equal(canTransitionSubscriptionStatus("PENDING_PAYMENT", "ACTIVE"), true);
    assert.equal(canTransitionSubscriptionStatus("EXPIRED", "TRIALING"), false);
  });

  it("fluxo completo: plano admin, trial anti-abuso, webhook autenticado/idempotente/fora-de-ordem, indicação, upgrade, cancelamento e limite sem perda de dados", async () => {
    process.env.ASAAS_WEBHOOK_TOKEN = `wh-secret-${tag}`;
    process.env.PAYMENT_GATEWAY = "SANDBOX_LOCAL";

    const admin = await db.user.create({
      data: {
        name: `Admin F4 ${tag}`,
        email: `admin-f4-${tag}@test.apexfit.local`,
        passwordHash: await hashPassword("Admin@123456"),
        role: "ADMIN",
      },
    });
    const referrer = await db.user.create({
      data: {
        name: `Referrer ${tag}`,
        email: `ref-${tag}@test.apexfit.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "TRAINER",
        trainerProfile: { create: { approvalStatus: "APPROVED", maxClients: 1 } },
      },
    });
    const buyer = await db.user.create({
      data: {
        name: `Buyer ${tag}`,
        email: `buyer-${tag}@test.apexfit.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "TRAINER",
        trainerProfile: { create: { approvalStatus: "APPROVED", maxClients: 1 } },
      },
    });
    createdUserIds.push(admin.id, referrer.id, buyer.id);

    const basicPlan = await upsertCommercialPlanAdmin(admin.id, {
      slug: `personal-basic-${tag}`,
      name: `Personal Basic ${tag}`,
      profileType: "TRAINER",
      monthlyPriceCents: 9900,
      yearlyPriceCents: 99000,
      maxActiveStudents: 1,
      trialDays: 0,
      isActive: true,
    });
    const proPlan = await upsertCommercialPlanAdmin(admin.id, {
      slug: `personal-pro-${tag}`,
      name: `Personal Pro ${tag}`,
      profileType: "TRAINER",
      monthlyPriceCents: 19900,
      yearlyPriceCents: 199000,
      maxActiveStudents: 25,
      trialDays: 14,
      isActive: true,
    });
    createdPlanIds.push(basicPlan.id, proPlan.id);

    const campaign = await upsertPlatformCampaignAdmin(admin.id, {
      code: `PROMO${tag.toUpperCase()}`,
      name: "Campanha Teste",
      discountPercent: 10,
      startsAt: new Date(Date.now() - 86400_000).toISOString(),
      endsAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
    });
    createdCampaignIds.push(campaign.id);

    // Indicação + bloqueio de autoindicação
    const refDash = await getOrCreateReferralDashboard(referrer.id);
    await assert.rejects(
      () => attributeReferralOnSignup({ referralCode: refDash.referralCode, referredUserId: referrer.id }),
      (e: unknown) => e instanceof HttpError && e.code === "SELF_REFERRAL_BLOCKED",
    );
    await attributeReferralOnSignup({ referralCode: refDash.referralCode, referredUserId: buyer.id });

    // Checkout servidor com cupom
    const checkout = await startSubscriptionCheckout({
      userId: buyer.id,
      planSlug: basicPlan.slug,
      billingCycle: "MONTHLY",
      paymentMethod: "PIX",
      campaignCode: campaign.code,
    });
    assert.ok(checkout.invoice);
    assert.equal(checkout.pricing.finalAmountCents, 8910); // 9900 - 10%

    // Webhook com token inválido -> 401
    await assert.rejects(
      () =>
        processPaymentWebhook({
          provider: "SANDBOX_LOCAL",
          headerToken: "wrong-token",
          payload: { id: `evt-bad-${tag}`, event: "PAYMENT_RECEIVED" },
        }),
      (e: unknown) => e instanceof HttpError && e.status === 401,
    );

    // Webhook válido -> confirma fatura, ativa assinatura e premia indicação
    const gwInvId = checkout.invoice!.gatewayInvoiceId!;
    const payRes1 = await processPaymentWebhook({
      provider: "SANDBOX_LOCAL",
      headerToken: process.env.ASAAS_WEBHOOK_TOKEN!,
      payload: {
        id: `evt-paid-${tag}`,
        event: "PAYMENT_RECEIVED",
        payment: { id: gwInvId, subscription: checkout.subscription.gatewaySubscriptionId },
      },
    });
    assert.equal(payRes1.duplicate, false);

    // Webhook duplicado -> idempotente
    const payRes2 = await processPaymentWebhook({
      provider: "SANDBOX_LOCAL",
      headerToken: process.env.ASAAS_WEBHOOK_TOKEN!,
      payload: {
        id: `evt-paid-${tag}`,
        event: "PAYMENT_RECEIVED",
        payment: { id: gwInvId, subscription: checkout.subscription.gatewaySubscriptionId },
      },
    });
    assert.equal(payRes2.duplicate, true);

    // Evento fora de ordem (OVERDUE e DELETED após PAID) -> fatura permanece PAID e assinatura ACTIVE!
    await processPaymentWebhook({
      provider: "SANDBOX_LOCAL",
      headerToken: process.env.ASAAS_WEBHOOK_TOKEN!,
      payload: {
        id: `evt-ooo-${tag}`,
        event: "PAYMENT_OVERDUE",
        payment: { id: gwInvId, subscription: checkout.subscription.gatewaySubscriptionId },
      },
    });
    await processPaymentWebhook({
      provider: "SANDBOX_LOCAL",
      headerToken: process.env.ASAAS_WEBHOOK_TOKEN!,
      payload: {
        id: `evt-del-ooo-${tag}`,
        event: "PAYMENT_DELETED",
        payment: { id: gwInvId, subscription: checkout.subscription.gatewaySubscriptionId },
      },
    });
    const invAfter = await db.subscriptionInvoice.findUniqueOrThrow({ where: { id: checkout.invoice!.id } });
    const subAfterOoo = await db.subscription.findUniqueOrThrow({ where: { id: checkout.subscription.id } });
    assert.equal(invAfter.status, "PAID");
    assert.equal(subAfterOoo.status, "ACTIVE");

    // Recompensa de indicação concedida
    const refAfter = await getOrCreateReferralDashboard(referrer.id);
    assert.equal(refAfter.summary.rewardedCount, 1);

    // Upgrade pago gera fatura proporcional e mantém plano atual até confirmação por webhook (H-03)
    const upgradeReq = await changeSubscriptionPlan({
      userId: buyer.id,
      subscriptionId: checkout.subscription.id,
      targetPlanSlug: proPlan.slug,
      billingCycle: "MONTHLY",
    });
    assert.equal(upgradeReq.requiresPayment, true);
    assert.ok(upgradeReq.upgradeInvoice?.gatewayInvoiceId);
    assert.equal(upgradeReq.subscription?.planId, basicPlan.id);

    await processPaymentWebhook({
      provider: "SANDBOX_LOCAL",
      headerToken: process.env.ASAAS_WEBHOOK_TOKEN!,
      payload: {
        id: `evt-upg-paid-${tag}`,
        event: "PAYMENT_RECEIVED",
        payment: {
          id: upgradeReq.upgradeInvoice!.gatewayInvoiceId!,
          subscription: checkout.subscription.gatewaySubscriptionId,
        },
      },
    });
    const upgradedSub = await db.subscription.findUniqueOrThrow({
      where: { id: checkout.subscription.id },
      include: { plan: true },
    });
    assert.equal(upgradedSub.plan.slug, proPlan.slug);

    // Webhook sem ASAAS_WEBHOOK_TOKEN falha fechado (H-01)
    const prevToken = process.env.ASAAS_WEBHOOK_TOKEN;
    delete process.env.ASAAS_WEBHOOK_TOKEN;
    await assert.rejects(
      () =>
        processPaymentWebhook({
          provider: "SANDBOX_LOCAL",
          headerToken: "sandbox-webhook-dev-token",
          payload: { id: `evt-nosecret-${tag}`, event: "PAYMENT_RECEIVED" },
        }),
      (e: unknown) => e instanceof HttpError && e.status === 401,
    );
    process.env.ASAAS_WEBHOOK_TOKEN = prevToken;

    // Cancelamento e reativação (com criação de nova fatura pendente)
    const cancelled = await cancelSubscription({
      userId: buyer.id,
      subscriptionId: checkout.subscription.id,
      reason: "Teste",
    });
    assert.equal(cancelled.status, "CANCELLED");
    const reactivated = await reactivateSubscription({
      userId: buyer.id,
      subscriptionId: checkout.subscription.id,
    });
    assert.equal(reactivated.status, "PENDING_PAYMENT");
    assert.ok(reactivated.invoice);

    // Limite comercial de alunos ativos bloqueia novo vínculo (402) sem apagar dados
    const buyerTrainer = await db.trainerProfile.findUniqueOrThrow({ where: { userId: buyer.id } });
    const stu = await db.user.create({
      data: {
        name: `Stu Limit ${tag}`,
        email: `stu-lim-${tag}@test.apexfit.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "STUDENT",
        studentProfile: { create: {} },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(stu.id);
    await db.trainerStudent.create({
      data: { trainerId: buyerTrainer.id, studentId: stu.studentProfile!.id, status: "ACTIVE" },
    });
    await assert.rejects(
      () => assertCanAddActiveStudent(buyerTrainer.id),
      (e: unknown) => e instanceof HttpError && e.status === 402,
    );

    // Dashboard financeiro admin retorna métricas reais
    const fin = await getAdminFinanceDashboard();
    assert.ok(fin.metrics.receivedCents >= 8910);

    // Estorno via webhook -> reverte recompensa de indicação!
    await processPaymentWebhook({
      provider: "SANDBOX_LOCAL",
      headerToken: process.env.ASAAS_WEBHOOK_TOKEN!,
      payload: {
        id: `evt-ref-${tag}`,
        event: "PAYMENT_REFUNDED",
        payment: { id: gwInvId, subscription: checkout.subscription.gatewaySubscriptionId },
      },
    });
    const refReversed = await getOrCreateReferralDashboard(referrer.id);
    assert.equal(refReversed.summary.rewardedCount, 0);
  });
});
