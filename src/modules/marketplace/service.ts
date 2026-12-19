import type { LeadStatus, Prisma, VerificationStatus } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { createNotification } from "@/modules/notifications/service";
import { HttpError } from "@/modules/tenant/guard";

function sanitizeSlug(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function assertSafeUrl(rawUrl: string | null | undefined, label: string) {
  if (!rawUrl) return;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("/uploads/") && !trimmed.includes("..") && !trimmed.includes("\\")) {
    return;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:") throw new Error("invalid");
  } catch {
    throw new HttpError(400, "INVALID_URL", `Use uma URL HTTPS válida para ${label}.`);
  }
}

export async function upsertPublicProfessionalProfile(
  userId: string,
  input: {
    modality: "TRAINER" | "NUTRITIONIST";
    displayName: string;
    slug?: string;
    photoUrl?: string | null;
    bio?: string | null;
    specialties?: string[];
    goalsServed?: string[];
    education?: string | null;
    registrationCode?: string | null;
    verificationDocRef?: string | null;
    experienceYears?: number | null;
    city?: string | null;
    state?: string | null;
    region?: string | null;
    offersInPerson?: boolean;
    offersOnline?: boolean;
    socialLinksJson?: Record<string, string>;
    availabilityNote?: string | null;
    hourlyRateCents?: number | null;
    isPublished?: boolean;
  },
) {
  assertSafeUrl(input.photoUrl, "foto de perfil");
  if (input.socialLinksJson) {
    for (const [k, v] of Object.entries(input.socialLinksJson)) {
      if (v) assertSafeUrl(v, `link social (${k})`);
    }
  }

  // Exige perfil profissional aprovado antes de publicar no marketplace
  if (input.modality === "TRAINER") {
    const tp = await db.trainerProfile.findUnique({ where: { userId } });
    if (!tp || tp.approvalStatus !== "APPROVED") {
      throw new HttpError(403, "PROFILE_NOT_APPROVED", "Perfil de personal trainer precisa estar aprovado.");
    }
  } else {
    const np = await db.nutritionistProfile.findUnique({ where: { userId } });
    if (!np || np.approvalStatus !== "APPROVED") {
      throw new HttpError(403, "PROFILE_NOT_APPROVED", "Perfil de nutricionista precisa estar aprovado.");
    }
  }

  const existing = await db.publicProfessionalProfile.findUnique({
    where: { userId_modality: { userId, modality: input.modality } },
  });
  const baseSlug = sanitizeSlug(input.slug || `${input.displayName}-${input.modality.toLowerCase()}`);
  const finalSlug =
    existing?.slug ?? `${baseSlug || "profissional"}-${userId.slice(-4).toLowerCase()}`;

  const data = {
    displayName: input.displayName.trim().slice(0, 120),
    photoUrl: input.photoUrl?.trim() || null,
    bio: input.bio?.trim().slice(0, 1500) || null,
    specialties: (input.specialties ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 15),
    goalsServed: (input.goalsServed ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 15),
    education: input.education?.trim() || null,
    registrationCode: input.registrationCode?.trim() || null,
    verificationDocRef: input.verificationDocRef?.trim() || null,
    experienceYears:
      input.experienceYears !== undefined && input.experienceYears !== null
        ? Math.max(0, Math.min(80, Math.round(input.experienceYears)))
        : null,
    city: input.city?.trim() || null,
    state: input.state?.trim() || null,
    region: input.region?.trim() || null,
    offersInPerson: input.offersInPerson ?? false,
    offersOnline: input.offersOnline ?? true,
    socialLinksJson: (input.socialLinksJson ?? {}) as Prisma.InputJsonValue,
    availabilityNote: input.availabilityNote?.trim() || null,
    hourlyRateCents:
      input.hourlyRateCents !== undefined && input.hourlyRateCents !== null
        ? Math.max(0, Math.round(input.hourlyRateCents))
        : null,
    isPublished: Boolean(input.isPublished),
    // Envio de registro/documento coloca na fila administrativa — nunca auto-verifica!
    // M-06: alterar dados de identidade/credencial em perfil VERIFIED reabre revisão
    ...(existing?.verificationStatus === "VERIFIED" &&
    ((input.registrationCode?.trim() || null) !== existing.registrationCode ||
      (input.verificationDocRef?.trim() || null) !== existing.verificationDocRef ||
      input.displayName.trim() !== existing.displayName ||
      (input.education?.trim() || null) !== existing.education)
      ? { verificationStatus: "PENDING_REVIEW" as VerificationStatus, verifiedAt: null }
      : input.verificationDocRef && existing?.verificationStatus !== "VERIFIED"
        ? { verificationStatus: "PENDING_REVIEW" as VerificationStatus }
        : {}),
  };

  return db.publicProfessionalProfile.upsert({
    where: { userId_modality: { userId, modality: input.modality } },
    update: data,
    create: {
      userId,
      modality: input.modality,
      slug: finalSlug,
      ...data,
    },
  });
}

export async function listVerificationQueueAdmin() {
  return db.publicProfessionalProfile.findMany({
    where: {
      OR: [
        { verificationStatus: { in: ["PENDING_REVIEW", "CORRECTION_REQUESTED"] } },
        { registrationCode: { not: null } },
      ],
    },
    include: { user: { select: { name: true, email: true } } },
    orderBy: { updatedAt: "desc" },
    take: 80,
  });
}

export async function reviewProfessionalVerificationByAdmin(params: {
  actorUserId: string;
  profileId: string;
  status: VerificationStatus;
  notes?: string | null;
}) {
  const updated = await db.publicProfessionalProfile.update({
    where: { id: params.profileId },
    data: {
      verificationStatus: params.status,
      verificationNotes: params.notes?.trim() || null,
      verifiedAt: params.status === "VERIFIED" ? new Date() : null,
      ...(params.status === "SUSPENDED" ? { isPublished: false } : {}),
    },
  });
  await recordAuditLog({
    actorUserId: params.actorUserId,
    action: "ADMIN_PROFESSIONAL_VERIFICATION_REVIEWED",
    entityType: "PublicProfessionalProfile",
    entityId: updated.id,
    metadata: { status: params.status, notes: params.notes ?? null },
  });
  return updated;
}

export async function searchMarketplaceProfessionals(params: {
  query?: string;
  modality?: "TRAINER" | "NUTRITIONIST";
  specialty?: string;
  city?: string;
  region?: string;
  onlineOnly?: boolean;
  inPersonOnly?: boolean;
  goal?: string;
}) {
  const q = params.query?.trim();
  const where: Prisma.PublicProfessionalProfileWhereInput = {
    isPublished: true,
    verificationStatus: { not: "SUSPENDED" },
    ...(params.modality ? { modality: params.modality } : {}),
    ...(params.city ? { city: { contains: params.city.trim(), mode: "insensitive" } } : {}),
    ...(params.region ? { region: { contains: params.region.trim(), mode: "insensitive" } } : {}),
    ...(params.onlineOnly ? { offersOnline: true } : {}),
    ...(params.inPersonOnly ? { offersInPerson: true } : {}),
    ...(params.specialty ? { specialties: { has: params.specialty.trim() } } : {}),
    ...(params.goal ? { goalsServed: { has: params.goal.trim() } } : {}),
    ...(q
      ? {
          OR: [
            { displayName: { contains: q, mode: "insensitive" } },
            { bio: { contains: q, mode: "insensitive" } },
            { city: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const rows = await db.publicProfessionalProfile.findMany({
    where,
    orderBy: [{ isSponsored: "desc" }, { verificationStatus: "desc" }, { updatedAt: "desc" }],
    take: 60,
    select: {
      id: true,
      slug: true,
      modality: true,
      displayName: true,
      photoUrl: true,
      bio: true,
      specialties: true,
      goalsServed: true,
      experienceYears: true,
      city: true,
      state: true,
      region: true,
      offersInPerson: true,
      offersOnline: true,
      hourlyRateCents: true,
      verificationStatus: true,
      isSponsored: true,
    },
  });

  return rows.map((r) => ({
    ...r,
    isVerified: r.verificationStatus === "VERIFIED",
  }));
}

export async function getPublicProfileBySlug(slug: string) {
  const profile = await db.publicProfessionalProfile.findUnique({
    where: { slug },
    select: {
      id: true,
      userId: true,
      slug: true,
      modality: true,
      displayName: true,
      photoUrl: true,
      bio: true,
      specialties: true,
      goalsServed: true,
      education: true,
      registrationCode: true,
      verificationStatus: true,
      verifiedAt: true,
      experienceYears: true,
      city: true,
      state: true,
      region: true,
      offersInPerson: true,
      offersOnline: true,
      socialLinksJson: true,
      availabilityNote: true,
      hourlyRateCents: true,
      isPublished: true,
      isSponsored: true,
    },
  });
  if (!profile || !profile.isPublished || profile.verificationStatus === "SUSPENDED") {
    throw new HttpError(404, "PROFILE_NOT_FOUND", "Perfil profissional não encontrado.");
  }
  return {
    id: profile.id,
    slug: profile.slug,
    modality: profile.modality,
    displayName: profile.displayName,
    photoUrl: profile.photoUrl,
    bio: profile.bio,
    specialties: profile.specialties,
    goalsServed: profile.goalsServed,
    education: profile.education,
    registrationCode: profile.registrationCode,
    isVerified: profile.verificationStatus === "VERIFIED",
    verificationStatus: profile.verificationStatus,
    experienceYears: profile.experienceYears,
    city: profile.city,
    state: profile.state,
    region: profile.region,
    offersInPerson: profile.offersInPerson,
    offersOnline: profile.offersOnline,
    socialLinksJson: profile.socialLinksJson,
    availabilityNote: profile.availabilityNote,
    hourlyRateCents: profile.hourlyRateCents,
    isSponsored: profile.isSponsored,
  };
}

export async function createProfessionalLead(input: {
  slug: string;
  visitorName: string;
  visitorEmail: string;
  visitorPhone?: string | null;
  goal?: string | null;
  message?: string | null;
}) {
  const profile = await db.publicProfessionalProfile.findUnique({
    where: { slug: input.slug },
    select: { userId: true, modality: true, isPublished: true, verificationStatus: true },
  });
  if (!profile || !profile.isPublished || profile.verificationStatus === "SUSPENDED") {
    throw new HttpError(404, "PROFILE_NOT_FOUND", "Perfil profissional não disponível.");
  }

  const lead = await db.professionalLead.create({
    data: {
      professionalUserId: profile.userId,
      modality: profile.modality,
      visitorName: input.visitorName.trim().slice(0, 120),
      visitorEmail: input.visitorEmail.trim().toLowerCase(),
      visitorPhone: input.visitorPhone?.trim() || null,
      goal: input.goal?.trim().slice(0, 200) || null,
      message: input.message?.trim().slice(0, 1000) || null,
      originSlug: input.slug,
      status: "NEW",
      historyJson: [
        { at: new Date().toISOString(), status: "NEW", note: "Interessado cadastrado via página pública." },
      ],
    },
  });

  await createNotification({
    userId: profile.userId,
    type: "NEW_LEAD_RECEIVED",
    title: "Novo interessado no Marketplace",
    body: `${lead.visitorName} solicitou informações sobre acompanhamento (${profile.modality}).`,
    linkUrl: profile.modality === "NUTRITIONIST" ? "/nutri/leads" : "/personal/leads",
    dedupeKey: `lead:${lead.id}`,
  }).catch(() => {});

  return lead;
}

export async function listProfessionalLeads(professionalUserId: string, modality?: string) {
  return db.professionalLead.findMany({
    where: {
      professionalUserId,
      ...(modality ? { modality } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

export async function updateLeadStatus(params: {
  professionalUserId: string;
  leadId: string;
  status: LeadStatus;
  notes?: string | null;
  followUpDate?: string | null;
}) {
  const existing = await db.professionalLead.findUnique({ where: { id: params.leadId } });
  if (!existing || existing.professionalUserId !== params.professionalUserId) {
    throw new HttpError(403, "FORBIDDEN_LEAD", "Interessado não encontrado.");
  }
  const history = Array.isArray(existing.historyJson) ? existing.historyJson : [];
  const updatedHistory = [
    ...history,
    {
      at: new Date().toISOString(),
      status: params.status,
      note: params.notes?.trim() || null,
    },
  ];
  return db.professionalLead.update({
    where: { id: existing.id },
    data: {
      status: params.status,
      ...(params.notes !== undefined ? { notes: params.notes?.trim() || null } : {}),
      ...(params.followUpDate !== undefined ? { followUpDate: params.followUpDate || null } : {}),
      historyJson: updatedHistory as Prisma.InputJsonValue,
    },
  });
}
