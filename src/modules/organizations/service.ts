import {organizationCapacity,assertOrganizationCapacity} from "./capacity";
import type { OrgMemberRole } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function sanitizeSlug(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

function assertSafeBrandUrl(rawUrl: string | null | undefined, label: string) {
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

export async function assertOrgMemberAccess(
  userId: string,
  orgId: string,
  requireManager = false,
) {
  const member = await db.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: orgId, userId } },
  });
  if (!member) {
    throw new HttpError(403, "FORBIDDEN_ORGANIZATION", "Acesso negado a esta organização.");
  }
  if (requireManager && member.role !== "OWNER" && member.role !== "MANAGER") {
    throw new HttpError(403, "FORBIDDEN_ORG_ROLE", "Permissão de gestor/proprietário necessária.");
  }
  return member;
}

export async function createOrganization(
  ownerUserId: string,
  input: {
    name: string;
    slug?: string;
    description?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
    primaryColor?: string;
    secondaryColor?: string;
  },
) {
  const baseSlug = sanitizeSlug(input.slug || input.name) || "academia";
  const exists = await db.organization.findUnique({ where: { slug: baseSlug } });
  const finalSlug = exists ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;

  const primary =
    input.primaryColor && HEX_COLOR.test(input.primaryColor)
      ? input.primaryColor.toUpperCase()
      : "#CDFA48";
  const secondary =
    input.secondaryColor && HEX_COLOR.test(input.secondaryColor)
      ? input.secondaryColor.toUpperCase()
      : "#171717";

  const org = await db.$transaction(async (tx) => {
    const created = await tx.organization.create({
      data: {
        name: input.name.trim().slice(0, 120),
        slug: finalSlug,
        description: input.description?.trim() || null,
        contactEmail: input.contactEmail?.trim() || null,
        contactPhone: input.contactPhone?.trim() || null,
        primaryColor: primary,
        secondaryColor: secondary,
      },
    });
    await tx.organizationMember.create({
      data: {
        organizationId: created.id,
        userId: ownerUserId,
        role: "OWNER",
        // Gestor empresarial NÃO recebe acesso automático a prontuários clínicos
        canAccessClinicalNotes: false,
      },
    });
    return created;
  });

  await recordAuditLog({
    actorUserId: ownerUserId,
    action: "ORGANIZATION_CREATED",
    entityType: "Organization",
    entityId: org.id,
    metadata: { slug: org.slug },
  });
  return org;
}

export async function listUserOrganizations(userId: string) {
  const memberships = await db.organizationMember.findMany({
    where: { userId },
    include: {
      organization: {
        include: {
          _count: { select: { units: true, members: true, sportEvents: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return memberships.map((m) => ({
    role: m.role,
    canAccessClinicalNotes: m.canAccessClinicalNotes,
    organization: m.organization,
  }));
}

export async function getOrganizationDetail(userId: string, orgId: string) {
  const member = await assertOrgMemberAccess(userId, orgId, false);
  const org = await db.organization.findUniqueOrThrow({
    where: { id: orgId },
    include: {
      units: { orderBy: { createdAt: "asc" } },
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          unit: { select: { id: true, name: true } },
        },
      },
    },
  });

  return {
    capacity:["OWNER","MANAGER"].includes(member.role)?await organizationCapacity(orgId):undefined,
    myRole: member.role,
    myCanAccessClinicalNotes: member.canAccessClinicalNotes,
    organization: org,
    privacyNotice:
      "Gestores e proprietários visualizam apenas indicadores agregados. O acesso a registros clínicos exige autorização específica e perfil de saúde habilitado.",
  };
}

export async function createOrganizationUnit(
  actorUserId: string,
  orgId: string,
  input: {
    name: string;
    city?: string | null;
    state?: string | null;
    address?: string | null;
    phone?: string | null;
  },
) {
  await assertOrgMemberAccess(actorUserId, orgId, true);
  return db.$transaction(async tx=>{
  await assertOrganizationCapacity(tx,orgId,{resource:"units"});
  return tx.organizationUnit.create({
    data: {
      organizationId: orgId,
      name: input.name.trim().slice(0, 120),
      city: input.city?.trim() || null,
      state: input.state?.trim() || null,
      address: input.address?.trim() || null,
      phone: input.phone?.trim() || null,
    },
  });
  });
}

export async function addOrganizationMember(
  actorUserId: string,
  orgId: string,
  input: {
    email: string;
    role: OrgMemberRole;
    unitId?: string | null;
  },
) {
  const actorMember = await assertOrgMemberAccess(actorUserId, orgId, true);
  const targetUser = await db.user.findUnique({
    where: { email: input.email.trim().toLowerCase() },
  });
  if (!targetUser) {
    throw new HttpError(404, "USER_NOT_FOUND", "Usuário não encontrado para este e-mail.");
  }
  const existingTarget = await db.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: orgId, userId: targetUser.id } },
    select: { role: true },
  });
  // M-01: apenas OWNER pode conceder ou alterar papel de OWNER
  if (
    (input.role === "OWNER" || existingTarget?.role === "OWNER") &&
    actorMember.role !== "OWNER"
  ) {
    throw new HttpError(
      403,
      "OWNER_REQUIRED",
      "Apenas proprietários da organização podem conceder ou alterar o papel OWNER.",
    );
  }
  if (input.unitId) {
    const unit = await db.organizationUnit.findUnique({ where: { id: input.unitId } });
    if (!unit || unit.organizationId !== orgId) {
      throw new HttpError(400, "INVALID_UNIT", "Unidade não pertence a esta organização.");
    }
  }

  return db.$transaction(async tx=>{
  await assertOrganizationCapacity(tx,orgId,{resource:"professionals",userId:targetUser.id,role:input.role});
  return tx.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: orgId, userId: targetUser.id } },
    update: { role: input.role, unitId: input.unitId ?? null,...(existingTarget?.role!==input.role?{canAccessClinicalNotes:false}:{}) },
    create: {
      organizationId: orgId,
      userId: targetUser.id,
      role: input.role,
      unitId: input.unitId ?? null,
      // Nunca concede acesso clínico automaticamente ao adicionar gestor/membro
      canAccessClinicalNotes: false,
    },
  });
  });
}

export async function updateOrganizationBranding(
  actorUserId: string,
  orgId: string,
  input: {
    name?: string;
    logoUrl?: string | null;
    heroImageUrl?: string | null;
    primaryColor?: string;
    secondaryColor?: string;
    contactEmail?: string | null;
    contactPhone?: string | null;
    customDomain?: string | null;
  },
) {
  await assertOrgMemberAccess(actorUserId, orgId, true);
  assertSafeBrandUrl(input.logoUrl, "logotipo");
  assertSafeBrandUrl(input.heroImageUrl, "imagem de apresentação");
  if (input.primaryColor && !HEX_COLOR.test(input.primaryColor)) {
    throw new HttpError(400, "INVALID_COLOR", "Cor principal deve estar no formato hexadecimal (#RRGGBB).");
  }
  if (input.secondaryColor && !HEX_COLOR.test(input.secondaryColor)) {
    throw new HttpError(400, "INVALID_COLOR", "Cor secundária deve estar no formato hexadecimal (#RRGGBB).");
  }
  if (input.customDomain) {
    const cleanDomain = input.customDomain.trim().toLowerCase();
    const fqdnRegex = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
    if (
      !fqdnRegex.test(cleanDomain) ||
      cleanDomain.includes("apexfit.") ||
      cleanDomain === "localhost"
    ) {
      throw new HttpError(400, "INVALID_DOMAIN", "Domínio personalizado inválido.");
    }
  }

  const updated = await db.organization.update({
    where: { id: orgId },
    data: {
      ...(input.name ? { name: input.name.trim().slice(0, 120) } : {}),
      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl?.trim() || null } : {}),
      ...(input.heroImageUrl !== undefined
        ? { heroImageUrl: input.heroImageUrl?.trim() || null }
        : {}),
      ...(input.primaryColor ? { primaryColor: input.primaryColor.toUpperCase() } : {}),
      ...(input.secondaryColor ? { secondaryColor: input.secondaryColor.toUpperCase() } : {}),
      ...(input.contactEmail !== undefined
        ? { contactEmail: input.contactEmail?.trim() || null }
        : {}),
      ...(input.contactPhone !== undefined
        ? { contactPhone: input.contactPhone?.trim() || null }
        : {}),
      ...(input.customDomain !== undefined
        ? { customDomain: input.customDomain?.trim().toLowerCase() || null }
        : {}),
    },
  });

  await recordAuditLog({
    actorUserId,
    action: "ORGANIZATION_BRANDING_UPDATED",
    entityType: "Organization",
    entityId: orgId,
  });
  return updated;
}

export async function removeOrganizationMember(actorUserId:string,organizationId:string,userId:string){
  await assertOrgMemberAccess(actorUserId,organizationId,true);
  if(actorUserId===userId) throw new HttpError(403,"SELF_REMOVE","Não é possível desligar a si mesmo.");
  return db.$transaction(async tx=>{
    const removed=await tx.organizationMember.deleteMany({where:{organizationId,userId,role:{not:"OWNER"}}});
    if(!removed.count) throw new HttpError(403,"REMOVE_DENIED","Vínculo não encontrado ou protegido.");
    await tx.crossProfessionalShareGrant.updateMany({
      where:{organizationId,revokedAt:null,OR:[{granteeUserId:userId},{grantedByUserId:userId}]},
      data:{revokedAt:new Date()}
    });
    const notes=await tx.professionalNote.findMany({where:{organizationId,recipientUserIds:{has:userId}},select:{id:true,recipientUserIds:true}});
    for(const n of notes)await tx.professionalNote.update({where:{id:n.id},data:{recipientUserIds:n.recipientUserIds.filter(id=>id!==userId)}});
    await tx.auditLog.create({data:{action:"MEMBER_REMOVED",actorUserId,entityType:"Organization",entityId:organizationId,metadata:{userId}}});
  },{isolationLevel:"Serializable"});
}
