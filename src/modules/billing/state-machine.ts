import type { BillingCycle, SubscriptionStatus } from "@/generated/prisma/client";

/**
 * Transições válidas explícitas do ciclo de vida de assinatura SaaS.
 * Nenhum evento do frontend pode alterar o status diretamente.
 */
const ALLOWED_TRANSITIONS: Record<SubscriptionStatus, Set<SubscriptionStatus>> = {
  TRIALING: new Set([
    "TRIALING",
    "PENDING_PAYMENT",
    "ACTIVE",
    "CANCELLED",
    "EXPIRED",
  ]),
  PENDING_PAYMENT: new Set([
    "PENDING_PAYMENT",
    "ACTIVE",
    "PAST_DUE",
    "GRACE_PERIOD",
    "CANCELLED",
    "EXPIRED",
  ]),
  ACTIVE: new Set([
    "ACTIVE",
    "RENEWAL_UPCOMING",
    "PAST_DUE",
    "GRACE_PERIOD",
    "SUSPENDED",
    "CANCELLED",
    "EXPIRED",
  ]),
  RENEWAL_UPCOMING: new Set([
    "RENEWAL_UPCOMING",
    "ACTIVE",
    "PAST_DUE",
    "GRACE_PERIOD",
    "CANCELLED",
    "EXPIRED",
  ]),
  PAST_DUE: new Set([
    "PAST_DUE",
    "ACTIVE",
    "GRACE_PERIOD",
    "SUSPENDED",
    "CANCELLED",
    "EXPIRED",
  ]),
  GRACE_PERIOD: new Set([
    "GRACE_PERIOD",
    "ACTIVE",
    "SUSPENDED",
    "CANCELLED",
    "EXPIRED",
  ]),
  SUSPENDED: new Set([
    "SUSPENDED",
    "ACTIVE",
    "PENDING_PAYMENT",
    "CANCELLED",
    "EXPIRED",
  ]),
  CANCELLED: new Set(["CANCELLED", "PENDING_PAYMENT", "ACTIVE", "EXPIRED"]),
  EXPIRED: new Set(["EXPIRED", "PENDING_PAYMENT", "ACTIVE"]),
};

export function canTransitionSubscriptionStatus(
  from: SubscriptionStatus,
  to: SubscriptionStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from]?.has(to) ?? false;
}

export function isSubscriptionActiveAccess(status: SubscriptionStatus): boolean {
  return (
    status === "TRIALING" ||
    status === "ACTIVE" ||
    status === "RENEWAL_UPCOMING" ||
    status === "GRACE_PERIOD"
  );
}

export interface CheckoutPricingInput {
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  billingCycle: BillingCycle;
  planDiscountPercent?: number;
  multiModuleDiscountPct?: number;
  contractedModulesCount?: number;
  campaignDiscountPercent?: number | null;
  campaignDiscountAmountCents?: number | null;
  referralCreditCents?: number;
}

export interface CheckoutPricingBreakdown {
  basePriceCents: number;
  planDiscountCents: number;
  multiModuleDiscountCents: number;
  campaignDiscountCents: number;
  referralCreditAppliedCents: number;
  totalDiscountCents: number;
  finalAmountCents: number;
  recurringMonthlyEquivalentCents: number;
}

/**
 * Motor determinístico de precificação executado EXCLUSIVAMENTE no servidor.
 * Nunca confia em valores enviados pelo navegador.
 */
export function calculateCheckoutPricing(
  input: CheckoutPricingInput,
): CheckoutPricingBreakdown {
  const basePriceCents = Math.max(
    0,
    Math.round(
      input.billingCycle === "YEARLY"
        ? input.yearlyPriceCents
        : input.monthlyPriceCents,
    ),
  );

  let running = basePriceCents;

  const planPct = Math.max(0, Math.min(100, input.planDiscountPercent ?? 0));
  const planDiscountCents = Math.round((running * planPct) / 100);
  running = Math.max(0, running - planDiscountCents);

  const mods = Math.max(1, input.contractedModulesCount ?? 1);
  const multiPct =
    mods > 1 ? Math.max(0, Math.min(50, input.multiModuleDiscountPct ?? 0)) : 0;
  const multiModuleDiscountCents = Math.round((running * multiPct) / 100);
  running = Math.max(0, running - multiModuleDiscountCents);

  let campaignDiscountCents = 0;
  if (input.campaignDiscountPercent && input.campaignDiscountPercent > 0) {
    const cPct = Math.max(0, Math.min(100, input.campaignDiscountPercent));
    campaignDiscountCents += Math.round((running * cPct) / 100);
  }
  if (input.campaignDiscountAmountCents && input.campaignDiscountAmountCents > 0) {
    campaignDiscountCents += Math.round(input.campaignDiscountAmountCents);
  }
  campaignDiscountCents = Math.min(running, campaignDiscountCents);
  running = Math.max(0, running - campaignDiscountCents);

  const referralCreditAppliedCents = Math.min(
    running,
    Math.max(0, Math.round(input.referralCreditCents ?? 0)),
  );
  running = Math.max(0, running - referralCreditAppliedCents);

  const totalDiscountCents = basePriceCents - running;
  const recurringMonthlyEquivalentCents =
    input.billingCycle === "YEARLY" ? Math.round(running / 12) : running;

  return {
    basePriceCents,
    planDiscountCents,
    multiModuleDiscountCents,
    campaignDiscountCents,
    referralCreditAppliedCents,
    totalDiscountCents,
    finalAmountCents: running,
    recurringMonthlyEquivalentCents,
  };
}

/**
 * Calcula valor proporcional aproximado de upgrade/downgrade no ciclo corrente.
 */
export function calculateProrationCents(params: {
  currentPriceCents: number;
  newPriceCents: number;
  periodStart: Date;
  periodEnd: Date;
  now?: Date;
}): { proratedDeltaCents: number; remainingDays: number; totalDays: number } {
  const now = params.now ?? new Date();
  const totalMs = Math.max(86400_000, params.periodEnd.getTime() - params.periodStart.getTime());
  const remainingMs = Math.max(0, Math.min(totalMs, params.periodEnd.getTime() - now.getTime()));
  const totalDays = Math.max(1, Math.round(totalMs / 86400_000));
  const remainingDays = Math.max(0, Math.ceil(remainingMs / 86400_000));
  const ratio = remainingMs / totalMs;
  const delta = Math.round((params.newPriceCents - params.currentPriceCents) * ratio);
  return { proratedDeltaCents: delta, remainingDays, totalDays };
}

/**
 * Calcula MRR e ARR estritamente de assinaturas recorrentes ativas (exclui cobranças avulsas).
 */
export function calculateSaaSRevenueMetrics(params: {
  activeSubscriptions: Array<{
    priceCentsSnapshot: number;
    billingCycle: BillingCycle;
  }>;
  cancelledInPeriod: number;
  activeAtStartOfPeriod: number;
  trialsStarted: number;
  trialsConverted: number;
}) {
  let mrrCents = 0;
  for (const sub of params.activeSubscriptions) {
    mrrCents +=
      sub.billingCycle === "YEARLY"
        ? Math.round(sub.priceCentsSnapshot / 12)
        : sub.priceCentsSnapshot;
  }
  const arrCents = mrrCents * 12;
  const activeCustomers = params.activeSubscriptions.length;
  const avgTicketCents =
    activeCustomers > 0 ? Math.round(mrrCents / activeCustomers) : 0;
  const churnRatePct =
    params.activeAtStartOfPeriod > 0
      ? Number(
          ((params.cancelledInPeriod / params.activeAtStartOfPeriod) * 100).toFixed(2),
        )
      : 0;
  const trialConversionRatePct =
    params.trialsStarted > 0
      ? Number(((params.trialsConverted / params.trialsStarted) * 100).toFixed(2))
      : 0;

  return {
    mrrCents,
    arrCents,
    activeCustomers,
    avgTicketCents,
    churnRatePct,
    trialConversionRatePct,
  };
}
