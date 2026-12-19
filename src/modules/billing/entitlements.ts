import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";
import { isSubscriptionActiveAccess } from "./state-machine";

export interface CommercialUsageSummary {
  activeSubscription: {
    id: string;
    planName: string;
    planSlug: string;
    status: string;
    billingCycle: string;
    contractedModules: string[];
    features: string[];
  } | null;
  trainer: {
    registeredStudents: number;
    linkedStudents: number;
    activeStudents: number;
    archivedStudents: number;
    limit: number | null;
    available: number | null;
    utilizationPct: number;
  } | null;
  nutritionist: {
    registeredPatients: number;
    linkedPatients: number;
    activePatients: number;
    archivedPatients: number;
    limit: number | null;
    available: number | null;
    utilizationPct: number;
  } | null;
  merchant: {
    activeProducts: number;
    limit: number | null;
    available: number | null;
    utilizationPct: number;
    activeCampaigns: number;
    campaignsLimit: number | null;
  } | null;
}

function calcPct(used: number, limit: number | null): number {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

/**
 * Medição centralizada de utilização comercial por modalidade.
 * Evita cobrança duplicada do mesmo aluno na mesma modalidade e mantém
 * contadores independentes quando o profissional atua como Personal + Nutricionista.
 */
export async function getUserCommercialUsage(
  userId: string,
): Promise<CommercialUsageSummary> {
  const [subscriptions, trainer, nutritionist, merchant] = await Promise.all([
    db.subscription.findMany({
      where: { userId },
      include: { plan: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    db.trainerProfile.findUnique({ where: { userId } }),
    db.nutritionistProfile.findUnique({ where: { userId } }),
    db.merchantProfile.findUnique({ where: { userId } }),
  ]);

  const activeSub =
    subscriptions.find((s) => isSubscriptionActiveAccess(s.status)) ?? null;

  let trainerSummary: CommercialUsageSummary["trainer"] = null;
  if (trainer) {
    const links = await db.trainerStudent.findMany({
      where: { trainerId: trainer.id },
      select: { studentId: true, status: true },
    });
    const allIds = new Set(links.map((l) => l.studentId));
    const activeIds = new Set(
      links.filter((l) => l.status === "ACTIVE").map((l) => l.studentId),
    );
    const archivedIds = new Set(
      links.filter((l) => l.status === "ARCHIVED").map((l) => l.studentId),
    );
    const limit = activeSub?.plan.maxActiveStudents ?? trainer.maxClients ?? null;
    const activeCount = activeIds.size;
    trainerSummary = {
      registeredStudents: allIds.size,
      linkedStudents: links.filter((l) => l.status !== "ARCHIVED").length,
      activeStudents: activeCount,
      archivedStudents: archivedIds.size,
      limit,
      available: limit !== null ? Math.max(0, limit - activeCount) : null,
      utilizationPct: calcPct(activeCount, limit),
    };
  }

  let nutriSummary: CommercialUsageSummary["nutritionist"] = null;
  if (nutritionist) {
    const links = await db.nutritionistPatient.findMany({
      where: { nutritionistId: nutritionist.id },
      select: { studentId: true, status: true },
    });
    const allIds = new Set(links.map((l) => l.studentId));
    const activeIds = new Set(
      links.filter((l) => l.status === "ACTIVE").map((l) => l.studentId),
    );
    const archivedIds = new Set(
      links.filter((l) => l.status === "ARCHIVED").map((l) => l.studentId),
    );
    const limit =
      activeSub?.plan.maxActivePatients ?? nutritionist.maxPatients ?? null;
    const activeCount = activeIds.size;
    nutriSummary = {
      registeredPatients: allIds.size,
      linkedPatients: links.filter((l) => l.status !== "ARCHIVED").length,
      activePatients: activeCount,
      archivedPatients: archivedIds.size,
      limit,
      available: limit !== null ? Math.max(0, limit - activeCount) : null,
      utilizationPct: calcPct(activeCount, limit),
    };
  }

  let merchantSummary: CommercialUsageSummary["merchant"] = null;
  if (merchant) {
    const now = new Date();
    const [activeProducts, activeCampaigns] = await Promise.all([
      db.product.count({
        where: { merchantId: merchant.id, moderationStatus: "ACTIVE" },
      }),
      db.commercialCampaign.count({
        where: { merchantId: merchant.id, status: "ACTIVE", endsAt: { gte: now } },
      }),
    ]);
    const limit = activeSub?.plan.maxProducts ?? merchant.maxProducts ?? null;
    const campaignsLimit = activeSub?.plan.maxCampaigns ?? null;
    merchantSummary = {
      activeProducts,
      limit,
      available: limit !== null ? Math.max(0, limit - activeProducts) : null,
      utilizationPct: calcPct(activeProducts, limit),
      activeCampaigns,
      campaignsLimit,
    };
  }

  return {
    activeSubscription: activeSub
      ? {
          id: activeSub.id,
          planName: activeSub.plan.name,
          planSlug: activeSub.plan.slug,
          status: activeSub.status,
          billingCycle: activeSub.billingCycle,
          contractedModules: activeSub.contractedModules,
          features: Array.isArray(activeSub.plan.featuresJson)
            ? activeSub.plan.featuresJson.map(String)
            : [],
        }
      : null,
    trainer: trainerSummary,
    nutritionist: nutriSummary,
    merchant: merchantSummary,
  };
}

/**
 * Valida limite comercial de alunos ativos no backend antes de criar/reativar vínculo.
 * NUNCA exclui dados nem bloqueia histórico de alunos existentes.
 */
export async function assertCanAddActiveStudent(trainerId: string) {
  const trainer = await db.trainerProfile.findUnique({
    where: { id: trainerId },
    select: { userId: true, maxClients: true },
  });
  if (!trainer) return;
  const usage = await getUserCommercialUsage(trainer.userId);
  if (
    usage.trainer?.limit !== null &&
    usage.trainer?.limit !== undefined &&
    usage.trainer.activeStudents >= usage.trainer.limit
  ) {
    throw new HttpError(
      402,
      "PLAN_LIMIT_REACHED",
      `Limite de ${usage.trainer.limit} aluno(s) ativo(s) atingido. Gerencie vínculos ou faça upgrade do plano em /financeiro.`,
    );
  }
}

export async function assertCanAddActivePatient(nutritionistId: string) {
  const nutri = await db.nutritionistProfile.findUnique({
    where: { id: nutritionistId },
    select: { userId: true, maxPatients: true },
  });
  if (!nutri) return;
  const usage = await getUserCommercialUsage(nutri.userId);
  if (
    usage.nutritionist?.limit !== null &&
    usage.nutritionist?.limit !== undefined &&
    usage.nutritionist.activePatients >= usage.nutritionist.limit
  ) {
    throw new HttpError(
      402,
      "PLAN_LIMIT_REACHED",
      `Limite de ${usage.nutritionist.limit} paciente(s) ativo(s) atingido. Gerencie vínculos ou faça upgrade do plano em /financeiro.`,
    );
  }
}

export async function assertCanPublishProduct(merchantId: string) {
  const merchant = await db.merchantProfile.findUnique({
    where: { id: merchantId },
    select: { userId: true, maxProducts: true },
  });
  if (!merchant) return;
  const usage = await getUserCommercialUsage(merchant.userId);
  if (
    usage.merchant?.limit !== null &&
    usage.merchant?.limit !== undefined &&
    usage.merchant.activeProducts >= usage.merchant.limit
  ) {
    throw new HttpError(
      402,
      "PLAN_LIMIT_REACHED",
      `Limite de ${usage.merchant.limit} produto(s) ativo(s) atingido. Faça upgrade do plano em /financeiro.`,
    );
  }
}

export async function hasFeatureEntitlement(
  userId: string,
  featureKey: string,
): Promise<boolean> {
  const usage = await getUserCommercialUsage(userId);
  if (!usage.activeSubscription) return false;
  return (
    usage.activeSubscription.features.includes(featureKey) ||
    usage.activeSubscription.features.includes("*")
  );
}
