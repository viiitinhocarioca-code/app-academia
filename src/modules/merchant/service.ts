import type {
  CampaignStatus,
  ProductCategory,
  Prisma,
} from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { assertCanPublishProduct } from "@/modules/billing/entitlements";
import { createNotification } from "@/modules/notifications/service";
import { assertMerchantOwnsProduct, HttpError } from "@/modules/tenant/guard";

const PROHIBITED_TERMS = [
  "anabolizante",
  "esteroide proibido",
  "cura definitiva",
  "cura do diabetes",
  "cura o cancer",
  "cura do câncer",
  "emagrece garantido",
  "resultado milagroso",
  "hormonio ilegal",
  "hormônio ilegal",
  "sarms proibido",
];

function scanProductCompliance(name: string, description: string): string | null {
  const haystack = `${name} ${description}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  for (const term of PROHIBITED_TERMS) {
    const normalized = term
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    if (haystack.includes(normalized)) {
      return `Termo não autorizado pelas políticas comerciais: "${term}".`;
    }
  }
  return null;
}

function assertSafeHttpsUrl(rawUrl: string | null | undefined, fieldLabel: string) {
  if (!rawUrl) return;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") {
      throw new Error("invalid");
    }
  } catch {
    throw new HttpError(400, "INVALID_URL", `Use uma URL HTTPS válida para ${fieldLabel}.`);
  }
}

function assertSafeProductImageUrl(rawUrl: string | null | undefined, fieldLabel: string) {
  if (!rawUrl) return;
  const trimmed = rawUrl.trim();
  if (
    trimmed.startsWith("/uploads/products/") &&
    !trimmed.includes("..") &&
    !trimmed.includes("\\")
  ) {
    return;
  }
  assertSafeHttpsUrl(trimmed, fieldLabel);
}

function parseEndDate(raw: string): Date {
  // Evita que "YYYY-MM-DD" expire na véspera em fusos UTC-3
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return new Date(`${raw.trim()}T23:59:59.999-03:00`);
  }
  return new Date(raw);
}

export async function getMerchantDashboardData(merchantId: string) {
  const now = new Date();
  const [merchant, products, coupons, campaigns, events] = await Promise.all([
    db.merchantProfile.findUniqueOrThrow({ where: { id: merchantId } }),
    db.product.findMany({ where: { merchantId }, select: { id: true, moderationStatus: true } }),
    db.merchantCoupon.findMany({
      where: { merchantId },
      select: { id: true, isActive: true, endsAt: true },
    }),
    db.commercialCampaign.findMany({
      where: { merchantId },
      select: { id: true, status: true, sentCount: true, endsAt: true },
    }),
    db.commercialMetricEvent.groupBy({
      by: ["eventType"],
      where: { merchantId },
      _count: { id: true },
    }),
  ]);

  const counts: Record<string, number> = {};
  for (const e of events) counts[e.eventType] = e._count.id;

  const activeProducts = products.filter((p) => p.moderationStatus === "ACTIVE").length;
  const inactiveProducts = products.length - activeProducts;
  const activeCoupons = coupons.filter((c) => c.isActive && c.endsAt >= now).length;
  const activeCampaigns = campaigns.filter(
    (c) => c.status === "ACTIVE" && c.endsAt >= now,
  ).length;
  const notificationsSent = campaigns.reduce((acc, c) => acc + c.sentCount, 0);

  return {
    merchant: {
      id: merchant.id,
      businessName: merchant.businessName,
      approvalStatus: merchant.approvalStatus,
      city: merchant.city,
      state: merchant.state,
    },
    metrics: {
      activeProducts,
      inactiveProducts,
      activeCoupons,
      activeCampaigns,
      views: counts.VIEW ?? 0,
      clicks: counts.CLICK ?? 0,
      favorites: counts.FAVORITE ?? 0,
      couponCopies: counts.COUPON_COPY ?? 0,
      notificationsSent,
    },
    disclaimer:
      "Cliques em links externos representam intenção de acesso e não vendas confirmadas na loja.",
  };
}

export async function updateMerchantProfile(
  merchantId: string,
  actorUserId: string,
  input: {
    businessName?: string;
    legalName?: string | null;
    documentNumber?: string | null;
    logoUrl?: string | null;
    description?: string | null;
    category?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    openingHours?: string | null;
    whatsapp?: string | null;
    websiteUrl?: string | null;
    instagramUrl?: string | null;
  },
) {
  assertSafeHttpsUrl(input.websiteUrl, "site");
  assertSafeHttpsUrl(input.instagramUrl, "rede social");
  assertSafeProductImageUrl(input.logoUrl, "logotipo");
  const updated = await db.merchantProfile.update({
    where: { id: merchantId },
    data: {
      ...(input.businessName ? { businessName: input.businessName.trim().slice(0, 120) } : {}),
      ...(input.legalName !== undefined ? { legalName: input.legalName?.trim() || null } : {}),
      ...(input.documentNumber !== undefined
        ? { documentNumber: input.documentNumber?.trim() || null }
        : {}),
      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl?.trim() || null } : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.category !== undefined ? { category: input.category?.trim() || null } : {}),
      ...(input.address !== undefined ? { address: input.address?.trim() || null } : {}),
      ...(input.city !== undefined ? { city: input.city?.trim() || null } : {}),
      ...(input.state !== undefined ? { state: input.state?.trim() || null } : {}),
      ...(input.openingHours !== undefined
        ? { openingHours: input.openingHours?.trim() || null }
        : {}),
      ...(input.whatsapp !== undefined ? { whatsapp: input.whatsapp?.trim() || null } : {}),
      ...(input.websiteUrl !== undefined ? { websiteUrl: input.websiteUrl?.trim() || null } : {}),
      ...(input.instagramUrl !== undefined
        ? { instagramUrl: input.instagramUrl?.trim() || null }
        : {}),
    },
  });
  await recordAuditLog({
    actorUserId,
    action: "MERCHANT_PROFILE_UPDATED",
    entityType: "MerchantProfile",
    entityId: merchantId,
  });
  return updated;
}

export async function listMerchantProducts(merchantId: string) {
  return db.product.findMany({
    where: { merchantId },
    orderBy: { createdAt: "desc" },
  });
}

export async function createMerchantProduct(
  merchantId: string,
  actorUserId: string,
  input: {
    name: string;
    description: string;
    category: ProductCategory;
    brand?: string | null;
    imageUrls?: string[];
    originalPriceCents: number;
    promoPriceCents?: number | null;
    isAvailable?: boolean;
    offerValidUntil?: string | null;
    purchaseUrl: string;
    supportUrl?: string | null;
    additionalInfo?: string | null;
  },
) {
  assertSafeHttpsUrl(input.purchaseUrl, "link de compra");
  assertSafeHttpsUrl(input.supportUrl, "link de atendimento");
  for (const imgUrl of input.imageUrls ?? []) {
    assertSafeProductImageUrl(imgUrl, "imagem do produto");
  }

  const violation = scanProductCompliance(input.name, input.description);
  if (violation) {
    throw new HttpError(400, "POLICY_VIOLATION", violation);
  }

  // H-06: valida limite comercial de produtos ativos antes de publicar novo produto
  await assertCanPublishProduct(merchantId);

  const created = await db.product.create({
    data: {
      merchantId,
      name: input.name.trim().slice(0, 140),
      description: input.description.trim().slice(0, 2000),
      category: input.category,
      brand: input.brand?.trim() || null,
      imageUrls: input.imageUrls ?? [],
      originalPriceCents: Math.max(0, Math.round(input.originalPriceCents)),
      promoPriceCents:
        input.promoPriceCents !== undefined && input.promoPriceCents !== null
          ? Math.max(0, Math.round(input.promoPriceCents))
          : null,
      isAvailable: input.isAvailable ?? true,
      offerValidUntil: input.offerValidUntil ? new Date(input.offerValidUntil) : null,
      purchaseUrl: input.purchaseUrl.trim(),
      supportUrl: input.supportUrl?.trim() || null,
      additionalInfo: input.additionalInfo?.trim() || null,
      moderationStatus: "ACTIVE",
    },
  });

  await recordAuditLog({
    actorUserId,
    action: "MERCHANT_PRODUCT_CREATED",
    entityType: "Product",
    entityId: created.id,
    metadata: { merchantId, category: created.category },
  });
  return created;
}

export async function updateMerchantProduct(
  merchantId: string,
  productId: string,
  actorUserId: string,
  input: Partial<{
    name: string;
    description: string;
    category: ProductCategory;
    brand: string | null;
    imageUrls: string[];
    originalPriceCents: number;
    promoPriceCents: number | null;
    isAvailable: boolean;
    offerValidUntil: string | null;
    purchaseUrl: string;
    supportUrl: string | null;
    additionalInfo: string | null;
    moderationStatus: "ACTIVE" | "INACTIVE";
  }>,
) {
  const existing = await assertMerchantOwnsProduct(merchantId, productId, actorUserId);
  if (input.purchaseUrl) assertSafeHttpsUrl(input.purchaseUrl, "link de compra");
  if (input.supportUrl) assertSafeHttpsUrl(input.supportUrl, "link de atendimento");
  for (const imgUrl of input.imageUrls ?? []) {
    assertSafeProductImageUrl(imgUrl, "imagem do produto");
  }
  const violation = scanProductCompliance(
    input.name ?? existing.name,
    input.description ?? existing.description,
  );
  if (violation) {
    throw new HttpError(400, "POLICY_VIOLATION", violation);
  }

  return db.product.update({
    where: { id: productId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.brand !== undefined ? { brand: input.brand } : {}),
      ...(input.imageUrls !== undefined ? { imageUrls: input.imageUrls } : {}),
      ...(input.originalPriceCents !== undefined
        ? { originalPriceCents: Math.max(0, Math.round(input.originalPriceCents)) }
        : {}),
      ...(input.promoPriceCents !== undefined
        ? {
            promoPriceCents:
              input.promoPriceCents === null
                ? null
                : Math.max(0, Math.round(input.promoPriceCents)),
          }
        : {}),
      ...(input.isAvailable !== undefined ? { isAvailable: input.isAvailable } : {}),
      ...(input.offerValidUntil !== undefined
        ? { offerValidUntil: input.offerValidUntil ? new Date(input.offerValidUntil) : null }
        : {}),
      ...(input.purchaseUrl !== undefined ? { purchaseUrl: input.purchaseUrl.trim() } : {}),
      ...(input.supportUrl !== undefined ? { supportUrl: input.supportUrl } : {}),
      ...(input.additionalInfo !== undefined ? { additionalInfo: input.additionalInfo } : {}),
      // Lojista não pode reativar produto REMOVED/FLAGGED pela moderação
      ...(input.moderationStatus &&
      (existing.moderationStatus === "ACTIVE" || existing.moderationStatus === "INACTIVE")
        ? { moderationStatus: input.moderationStatus }
        : {}),
    },
  });
}

export async function deleteMerchantProduct(
  merchantId: string,
  productId: string,
  actorUserId: string,
) {
  await assertMerchantOwnsProduct(merchantId, productId, actorUserId);
  await db.product.delete({ where: { id: productId } });
  return { deletedId: productId };
}

export async function listMerchantCoupons(merchantId: string) {
  const now = new Date();
  await db.merchantCoupon.updateMany({
    where: { merchantId, isActive: true, endsAt: { lt: now } },
    data: { isActive: false },
  });
  return db.merchantCoupon.findMany({
    where: { merchantId },
    orderBy: { endsAt: "desc" },
  });
}

export async function createMerchantCoupon(
  merchantId: string,
  input: {
    campaignName: string;
    code: string;
    description?: string | null;
    discountLabel: string;
    rules?: string | null;
    productIds?: string[];
    targetUrl?: string | null;
    startsAt: string;
    endsAt: string;
  },
) {
  if (input.targetUrl) assertSafeHttpsUrl(input.targetUrl, "link do cupom");
  const starts = new Date(input.startsAt);
  const ends = parseEndDate(input.endsAt);
  if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime()) || ends <= starts) {
    throw new HttpError(400, "INVALID_DATES", "Data final deve ser posterior à data inicial.");
  }
  if (input.productIds && input.productIds.length > 0) {
    const ownedCount = await db.product.count({
      where: { id: { in: input.productIds }, merchantId },
    });
    if (ownedCount !== new Set(input.productIds).size) {
      throw new HttpError(
        403,
        "FORBIDDEN_MERCHANT_RESOURCE",
        "Um ou mais produtos vinculados ao cupom não pertencem à sua loja.",
      );
    }
  }

  return db.merchantCoupon.create({
    data: {
      merchantId,
      campaignName: input.campaignName.trim(),
      code: input.code.trim().toUpperCase(),
      description: input.description?.trim() || null,
      discountLabel: input.discountLabel.trim(),
      rules: input.rules?.trim() || null,
      productIds: input.productIds ?? [],
      targetUrl: input.targetUrl?.trim() || null,
      startsAt: starts,
      endsAt: ends,
      isActive: ends >= new Date(),
    },
  });
}

export async function listMerchantCampaigns(merchantId: string) {
  const now = new Date();
  await db.commercialCampaign.updateMany({
    where: { merchantId, status: "ACTIVE", endsAt: { lt: now } },
    data: { status: "EXPIRED" },
  });
  return db.commercialCampaign.findMany({
    where: { merchantId },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Cria e dispara campanhas comerciais EXCLUSIVAMENTE para usuários com
 * consentimento explícito (commercialOffersEnabled: true) e categorias compatíveis.
 * ZERO segmentação por saúde, peso, gordura, lesões ou restrições alimentares!
 */
export async function createAndDispatchCommercialCampaign(
  merchantId: string,
  actorUserId: string,
  input: {
    title: string;
    description: string;
    productId?: string | null;
    couponId?: string | null;
    imageUrl?: string | null;
    targetCategories?: ProductCategory[];
    startsAt: string;
    endsAt: string;
    dispatchNow?: boolean;
  },
) {
  const violation = scanProductCompliance(input.title, input.description);
  if (violation) {
    throw new HttpError(400, "POLICY_VIOLATION", violation);
  }
  assertSafeProductImageUrl(input.imageUrl, "imagem da campanha");
  if (!input.targetCategories || input.targetCategories.length === 0) {
    throw new HttpError(
      400,
      "CATEGORIES_REQUIRED",
      "Selecione ao menos uma categoria comercial para a campanha.",
    );
  }
  if (input.productId) {
    await assertMerchantOwnsProduct(merchantId, input.productId, actorUserId);
  }
  if (input.couponId) {
    const coupon = await db.merchantCoupon.findUnique({ where: { id: input.couponId } });
    if (!coupon || coupon.merchantId !== merchantId) {
      throw new HttpError(
        403,
        "FORBIDDEN_MERCHANT_RESOURCE",
        "O cupom vinculado não pertence à sua loja.",
      );
    }
  }

  const starts = new Date(input.startsAt);
  const ends = parseEndDate(input.endsAt);
  if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime()) || ends <= starts) {
    throw new HttpError(400, "INVALID_DATES", "Período da campanha inválido.");
  }

  const status: CampaignStatus = input.dispatchNow ? "ACTIVE" : "DRAFT";
  const campaign = await db.commercialCampaign.create({
    data: {
      merchantId,
      title: input.title.trim().slice(0, 120),
      description: input.description.trim().slice(0, 600),
      productId: input.productId || null,
      couponId: input.couponId || null,
      imageUrl: input.imageUrl || null,
      targetCategories: input.targetCategories ?? [],
      startsAt: starts,
      endsAt: ends,
      status,
      sendAt: input.dispatchNow ? new Date() : null,
    },
  });

  let sentCount = 0;
  if (input.dispatchNow) {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    // Consulta estritamente preferências de consentimento comercial (NUNCA dados de saúde!)
    const optedIn = await db.notificationPreference.findMany({
      where: {
        commercialOffersEnabled: true,
        inAppEnabled: true,
      },
      select: {
        userId: true,
        commercialCategories: true,
        commercialMaxPerWeek: true,
      },
    });

    for (const pref of optedIn) {
      if (
        campaign.targetCategories.length === 0 ||
        (pref.commercialCategories.length > 0 &&
          !campaign.targetCategories.some((c) => pref.commercialCategories.includes(c)))
      ) {
        continue;
      }

      const recentOffers = await db.notification.count({
        where: {
          userId: pref.userId,
          type: "COMMERCIAL_OFFER",
          createdAt: { gte: sevenDaysAgo },
        },
      });
      if (recentOffers >= Math.max(1, pref.commercialMaxPerWeek)) {
        continue;
      }

      const res = await createNotification({
        userId: pref.userId,
        type: "COMMERCIAL_OFFER",
        title: campaign.title,
        body: campaign.description,
        linkUrl: campaign.productId
          ? `/app/produtos/${campaign.productId}`
          : "/app/produtos",
        dedupeKey: `campaign:${campaign.id}:${pref.userId}`,
        respectPreferences: true,
      });
      if (res.created) sentCount += 1;
    }

    await db.commercialCampaign.update({
      where: { id: campaign.id },
      data: { sentCount },
    });
  }

  await recordAuditLog({
    actorUserId,
    action: "COMMERCIAL_CAMPAIGN_CREATED",
    entityType: "CommercialCampaign",
    entityId: campaign.id,
    metadata: { merchantId, sentCount, status },
  });

  return { campaign: { ...campaign, sentCount }, dispatchedCount: sentCount };
}

// ─── Vitrine Pública / Aluno ─────────────────────────────────────

export async function searchStorefrontProducts(params: {
  userId?: string | null;
  query?: string;
  category?: ProductCategory;
  brand?: string;
  city?: string;
  promoOnly?: boolean;
  maxPriceCents?: number;
  page?: number;
  pageSize?: number;
}) {
  const now = new Date();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, params.pageSize ?? 24));
  const q = params.query?.trim();

  const where: Prisma.ProductWhereInput = {
    moderationStatus: "ACTIVE",
    isAvailable: true,
    merchant: {
      approvalStatus: "APPROVED",
      ...(params.city ? { city: { contains: params.city.trim(), mode: "insensitive" } } : {}),
    },
    ...(params.category ? { category: params.category } : {}),
    ...(params.brand ? { brand: { contains: params.brand.trim(), mode: "insensitive" } } : {}),
    ...(params.promoOnly
      ? {
          promoPriceCents: { not: null },
          OR: [{ offerValidUntil: null }, { offerValidUntil: { gte: now } }],
        }
      : {}),
    ...(params.maxPriceCents !== undefined
      ? { originalPriceCents: { lte: params.maxPriceCents } }
      : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
            { brand: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, items, favs, activeCoupons] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: [{ promoPriceCents: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        merchant: {
          select: {
            id: true,
            businessName: true,
            city: true,
            state: true,
            whatsapp: true,
            websiteUrl: true,
          },
        },
      },
    }),
    params.userId
      ? db.productFavorite.findMany({
          where: { userId: params.userId },
          select: { productId: true },
        })
      : Promise.resolve([]),
    db.merchantCoupon.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
        merchant: { approvalStatus: "APPROVED" },
      },
      orderBy: { endsAt: "asc" },
      take: 20,
      include: { merchant: { select: { businessName: true } } },
    }),
  ]);

  const favSet = new Set(favs.map((f) => f.productId));

  return {
    items: items.map((p) => ({
      ...p,
      isFavorite: favSet.has(p.id),
      effectivePriceCents:
        p.promoPriceCents !== null && (!p.offerValidUntil || p.offerValidUntil >= now)
          ? p.promoPriceCents
          : p.originalPriceCents,
    })),
    activeCoupons: activeCoupons.map((c) => ({
      id: c.id,
      merchantId: c.merchantId,
      merchantName: c.merchant.businessName,
      campaignName: c.campaignName,
      code: c.code,
      discountLabel: c.discountLabel,
      description: c.description,
      endsAt: c.endsAt.toISOString(),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getStorefrontProductDetail(
  productId: string,
  userId?: string | null,
) {
  const now = new Date();
  const product = await db.product.findUnique({
    where: { id: productId },
    include: {
      merchant: {
        select: {
          id: true,
          businessName: true,
          description: true,
          city: true,
          state: true,
          address: true,
          openingHours: true,
          whatsapp: true,
          websiteUrl: true,
          instagramUrl: true,
          approvalStatus: true,
        },
      },
    },
  });

  if (
    !product ||
    product.moderationStatus !== "ACTIVE" ||
    product.merchant.approvalStatus !== "APPROVED"
  ) {
    throw new HttpError(404, "PRODUCT_NOT_FOUND", "Produto não encontrado ou indisponível.");
  }

  const [coupons, fav] = await Promise.all([
    db.merchantCoupon.findMany({
      where: {
        merchantId: product.merchantId,
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      orderBy: { endsAt: "asc" },
    }),
    userId
      ? db.productFavorite.findUnique({
          where: { userId_productId: { userId, productId } },
        })
      : Promise.resolve(null),
  ]);

  return {
    product: {
      ...product,
      isFavorite: Boolean(fav),
      effectivePriceCents:
        product.promoPriceCents !== null &&
        (!product.offerValidUntil || product.offerValidUntil >= now)
          ? product.promoPriceCents
          : product.originalPriceCents,
    },
    coupons: coupons.map((c) => ({
      id: c.id,
      code: c.code,
      campaignName: c.campaignName,
      discountLabel: c.discountLabel,
      rules: c.rules,
      endsAt: c.endsAt.toISOString(),
    })),
  };
}

export async function toggleProductFavorite(userId: string, productId: string) {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      merchantId: true,
      moderationStatus: true,
      merchant: { select: { approvalStatus: true } },
    },
  });
  if (
    !product ||
    product.moderationStatus !== "ACTIVE" ||
    product.merchant.approvalStatus !== "APPROVED"
  ) {
    throw new HttpError(404, "PRODUCT_NOT_FOUND", "Produto não encontrado ou indisponível.");
  }
  const existing = await db.productFavorite.findUnique({
    where: { userId_productId: { userId, productId } },
  });
  if (existing) {
    await db.productFavorite.delete({ where: { id: existing.id } });
    return { isFavorite: false };
  }
  await db.productFavorite.create({ data: { userId, productId } });
  await trackCommercialMetric({
    merchantId: product.merchantId,
    productId: product.id,
    eventType: "FAVORITE",
    actorId: userId,
  });
  return { isFavorite: true };
}

export async function trackCommercialMetric(params: {
  merchantId: string;
  productId?: string | null;
  couponId?: string | null;
  campaignId?: string | null;
  eventType: "VIEW" | "CLICK" | "COUPON_COPY" | "FAVORITE";
  actorId: string;
}) {
  const merchant = await db.merchantProfile.findUnique({
    where: { id: params.merchantId },
    select: { approvalStatus: true },
  });
  if (!merchant || merchant.approvalStatus !== "APPROVED") {
    throw new HttpError(404, "MERCHANT_NOT_FOUND", "Loja não encontrada ou indisponível.");
  }
  if (params.productId) {
    const product = await db.product.findUnique({
      where: { id: params.productId },
      select: { merchantId: true, moderationStatus: true },
    });
    if (!product || product.merchantId !== params.merchantId || product.moderationStatus !== "ACTIVE") {
      throw new HttpError(404, "PRODUCT_NOT_FOUND", "Produto inválido para esta loja.");
    }
  }
  if (params.couponId) {
    const coupon = await db.merchantCoupon.findUnique({
      where: { id: params.couponId },
      select: { merchantId: true },
    });
    if (!coupon || coupon.merchantId !== params.merchantId) {
      throw new HttpError(404, "COUPON_NOT_FOUND", "Cupom inválido para esta loja.");
    }
  }
  if (params.campaignId) {
    const campaign = await db.commercialCampaign.findUnique({
      where: { id: params.campaignId },
      select: { merchantId: true },
    });
    if (!campaign || campaign.merchantId !== params.merchantId) {
      throw new HttpError(404, "CAMPAIGN_NOT_FOUND", "Campanha inválida para esta loja.");
    }
  }

  const dayBucket = new Date().toISOString().slice(0, 10);
  const actorHash = sha256(params.actorId).slice(0, 16);
  const dedupeKey = `${params.eventType}:${params.merchantId}:${params.productId ?? ""}:${params.couponId ?? ""}:${actorHash}:${dayBucket}`;
  try {
    await db.commercialMetricEvent.create({
      data: {
        merchantId: params.merchantId,
        productId: params.productId ?? null,
        couponId: params.couponId ?? null,
        campaignId: params.campaignId ?? null,
        eventType: params.eventType,
        actorHash,
        dedupeKey,
      },
    });
    return { recorded: true };
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      return { recorded: false, duplicate: true };
    }
    throw err;
  }
}

export async function createProductReport(params: {
  productId: string;
  reporterId: string;
  reason: string;
  details?: string | null;
}) {
  const product = await db.product.findUnique({ where: { id: params.productId } });
  if (!product) {
    throw new HttpError(404, "PRODUCT_NOT_FOUND", "Produto não encontrado.");
  }
  return db.productReport.create({
    data: {
      productId: params.productId,
      reporterId: params.reporterId,
      reason: params.reason.trim().slice(0, 100),
      details: params.details?.trim().slice(0, 600) || null,
    },
  });
}
